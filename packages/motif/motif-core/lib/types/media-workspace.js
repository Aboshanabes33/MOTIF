/** Owner-runtime media imports and reviewed revisions. No account tenancy claim. */
import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { mkdir, open, realpath, rename, rm, readdir, lstat } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';
import { validateEditPlan } from "./media-pipeline.js";
/** Imports are immutable random-name snapshots; wire callers never select an output path. */
export class MediaWorkspace {
    maxSourceBytes;
    maxRuntimeBytes;
    sources = new Map();
    revisions = new Map();
    importing = false;
    constructor(maxSourceBytes = 1024 ** 3, maxRuntimeBytes = 6 * 1024 ** 3) {
        this.maxSourceBytes = maxSourceBytes;
        this.maxRuntimeBytes = maxRuntimeBytes;
    }
    /** Recount retained imports/jobs from disk, including previous Host lifetimes. Fail closed on unsafe entries. */
    async ensureBudget(runtimeRoot, reservation) {
        let total = 0, entries = 0;
        const visit = async (path) => {
            if (++entries > 10000)
                throw new Error('Media storage requires maintenance');
            const info = await lstat(path);
            if (info.isSymbolicLink())
                throw new Error('Media storage must not contain symlinks');
            if (info.isDirectory()) {
                for (const item of await readdir(path))
                    await visit(join(path, item));
            }
            else if (info.isFile())
                total += info.size;
            else
                throw new Error('Unsupported media storage entry');
            if (total + reservation > this.maxRuntimeBytes)
                throw new Error('Media runtime quota reached');
        };
        const base = await realpath(runtimeRoot);
        for (const brand of await readdir(base, { withFileTypes: true })) {
            if (!brand.isDirectory())
                continue;
            for (const folder of ['assets', 'timeline']) {
                const path = join(base, brand.name, folder);
                let children;
                try {
                    children = await readdir(path, { withFileTypes: true });
                }
                catch (error) {
                    if (error.code === 'ENOENT')
                        continue;
                    throw error;
                }
                if ((await lstat(path)).isSymbolicLink())
                    throw new Error('Media storage must not be symlinked');
                for (const child of children) {
                    if (child.name.startsWith('media-'))
                        await visit(join(path, child.name));
                }
            }
        }
        if (total + reservation > this.maxRuntimeBytes)
            throw new Error('Media runtime quota reached');
    }
    /** Resolve the actual Brand directory and reject sibling/escaping links. */
    async brandRoot(root, brandId) {
        if (!/^[\p{L}\p{N}][\p{L}\p{N}-]{0,47}$/u.test(brandId))
            throw new Error('Unknown Brand');
        const base = await realpath(root), target = await realpath(join(base, brandId));
        const rel = relative(base, target);
        if (!rel || rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel) || rel !== brandId)
            throw new Error('Brand must stay inside its root');
        const metadata = await open(join(target, 'brand.json'), constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
        try {
            if (!(await metadata.stat()).isFile())
                throw new Error('Unknown Brand');
        }
        finally {
            await metadata.close();
        }
        return target;
    }
    /** One bounded upload at a time, no overwrite, no filename-derived disk paths. */
    async import(root, filename, content, signal) {
        if (this.importing)
            throw new Error('A media import is already running');
        const extension = /\.(mp4|mov|webm|mkv|m4v)$/i.exec(filename)?.[1]?.toLowerCase();
        if (!extension || filename.length > 255 || /[/\\\x00-\x1f]/.test(filename))
            throw new Error('Unsupported source name');
        signal.throwIfAborted();
        this.importing = true;
        const id = randomUUID(), source = `assets/media-${id}.${extension}`;
        let bytes = 0, complete = false;
        const path = join(root, source), partial = path + '.partial';
        try {
            await this.ensureBudget(join(root, '..'), this.maxSourceBytes);
            await mkdir(join(root, 'assets'), { recursive: true });
            if (await realpath(join(root, 'assets')) !== join(await realpath(root), 'assets'))
                throw new Error('Assets must not be symlinked');
            const file = await open(partial, 'wx', 0o600);
            const hash = createHash('sha256');
            try {
                for await (const chunk of content) {
                    signal.throwIfAborted();
                    bytes += chunk.byteLength;
                    if (bytes > this.maxSourceBytes)
                        throw new Error('Source exceeds import limit');
                    hash.update(chunk);
                    let offset = 0;
                    while (offset < chunk.length)
                        offset += (await file.write(chunk, offset, chunk.length - offset)).bytesWritten;
                }
                if (bytes === 0)
                    throw new Error('Source is empty');
                signal.throwIfAborted();
                await file.sync();
            }
            finally {
                await file.close();
            }
            await rename(partial, path);
            this.sources.set(id, { id, root, source, bytes, hash: hash.digest('hex') });
            complete = true;
            return { id, source, bytes };
        }
        finally {
            this.importing = false;
            if (!complete)
                await rm(partial, { force: true }).catch(() => { });
        }
    }
    /** The source belongs to the selected Brand, not a path supplied by the renderer. */
    source(root, id) {
        const source = this.sources.get(id);
        if (!source || source.root !== root)
            throw new Error('Source not found');
        return { ...source };
    }
    /** Review returns a server revision; submission later uses only this id. */
    review(root, sourceId, clips) {
        const source = this.source(root, sourceId);
        const plan = { version: 1, source: source.source, clips: clips.map(clip => ({ ...clip })) };
        validateEditPlan(plan);
        if (this.revisions.size >= 100)
            throw new Error('Reviewed plan limit reached');
        const revision = { id: randomUUID(), sourceId, hash: source.hash, plan };
        this.revisions.set(revision.id, revision);
        return structuredClone(revision);
    }
    /** Consume once, fail closed across Host restart, verify immutable imported bytes again. */
    async consume(root, id, signal) {
        const revision = this.revisions.get(id);
        if (!revision)
            throw new Error('Review this plan again');
        const source = this.source(root, revision.sourceId);
        this.revisions.delete(id);
        const file = await open(join(root, source.source), constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
        try {
            const info = await file.stat();
            if (!info.isFile() || info.size !== source.bytes)
                throw new Error('Source changed; import and review again');
            const hash = createHash('sha256'), buffer = Buffer.alloc(1024 * 1024);
            let offset = 0;
            while (offset < info.size) {
                signal.throwIfAborted();
                const { bytesRead } = await file.read(buffer, 0, Math.min(buffer.length, info.size - offset), offset);
                if (!bytesRead)
                    throw new Error('Source changed');
                hash.update(buffer.subarray(0, bytesRead));
                offset += bytesRead;
            }
            if (hash.digest('hex') !== revision.hash)
                throw new Error('Source changed; import and review again');
            return { plan: structuredClone(revision.plan), sourceHash: revision.hash };
        }
        finally {
            await file.close();
        }
    }
}
//# sourceMappingURL=media-workspace.js.map