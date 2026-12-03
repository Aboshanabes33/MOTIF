/**
 * In-memory view of one DeepSeek chat export ZIP archive. Opening reads the
 * central directory; a streaming pass inflates only the entries it is asked
 * for, and a by-name read serves a targeted fetch of one entry.
 */
import { setImmediate as nextTurn } from 'node:timers/promises';
import { Unzip, UnzipInflate, unzip } from 'fflate';
/** The upload cannot be imported as a whole; `reason` selects the user-facing explanation. */
export class ExportSourceError extends Error {
    reason;
    name = 'ExportSourceError';
    /**
     * @param reason - failure category shown to the user.
     * @param message - English diagnostic.
     * @param options - underlying cause.
     */
    constructor(reason, message, options) {
        super(message, options);
        this.reason = reason;
    }
}
/** One entry cannot be read: it exceeds the per-entry byte limit, or its data is damaged. */
export class ExportEntryError extends Error {
    oversized;
    name = 'ExportEntryError';
    /**
     * @param message - English diagnostic naming the entry.
     * @param oversized - true when the entry declares or stores more bytes than the per-entry limit, false when it is damaged.
     * @param options - underlying cause.
     */
    constructor(message, oversized, options) {
        super(message, options);
        this.oversized = oversized;
    }
}
/** Bytes consumed from the archive before the pass yields to the event loop. */
const SLICE_BYTES = 64 * 1024;
/**
 * Open an export archive held in memory. Opening reads only the ZIP central
 * directory; entries are inflated when a pass or a read asks for them.
 * @param archive - complete ZIP bytes.
 * @param maxEntryBytes - largest declared uncompressed size of one entry.
 * @param signal - cancellation.
 * @returns a reader over the archive.
 * @throws {ExportSourceError} `unreadable-archive` when the bytes are not a readable ZIP archive
 * or carry more than one entry with the same name.
 */
export async function openExportArchive(archive, maxEntryBytes, signal) {
    const names = [];
    const directory = new Map();
    try {
        await unzipAsync(archive, (file) => {
            names.push(file.name);
            directory.set(file.name, { name: file.name, size: file.size, originalSize: file.originalSize, compression: file.compression });
            return false;
        }, signal);
    }
    catch (error) {
        signal.throwIfAborted();
        throw new ExportSourceError('unreadable-archive', 'the uploaded file is not a readable ZIP archive', { cause: error });
    }
    // `read` selects by name, so duplicate names would inflate every match and
    // bypass the per-entry limit; the streaming pass relies on unique names too.
    const unique = new Set();
    for (const name of names) {
        if (unique.has(name))
            throw new ExportSourceError('unreadable-archive', `the archive has more than one entry named ${name}`);
        unique.add(name);
    }
    return {
        stream: (handler, streamSignal) => streamEntries(archive, directory, maxEntryBytes, handler, streamSignal),
        read: async (entry, readSignal) => {
            let rejected;
            let files;
            try {
                files = await unzipAsync(archive, (file) => {
                    if (file.name !== entry)
                        return false;
                    rejected = entrySizeError(file, maxEntryBytes);
                    return rejected === undefined;
                }, readSignal);
            }
            catch (error) {
                readSignal.throwIfAborted();
                throw new ExportEntryError(`${entry} cannot be decompressed`, false, { cause: error });
            }
            if (rejected !== undefined)
                throw rejected;
            return files[entry];
        },
    };
}
/**
 * One streaming pass over the archive bytes, in entry order. The central
 * directory supplies each entry's declared sizes before its data is inflated;
 * an accepted entry's chunks are accumulated and delivered whole.
 */
async function streamEntries(archive, directory, maxEntryBytes, handler, signal) {
    const finished = [];
    const finish = (entry) => {
        const failure = entry.error ?? sizeFailure(entry, maxEntryBytes);
        finished.push(failure === undefined
            ? { info: entry.info, data: concat(entry.chunks, entry.received) }
            : { info: entry.info, error: failure });
    };
    const inflate = (file, info) => {
        const entry = { info, chunks: [], received: 0, error: undefined };
        file.ondata = (dataError, chunk, final) => {
            if (dataError !== null) {
                entry.error ??= new ExportEntryError(`${info.name} cannot be decompressed`, false, { cause: dataError });
            }
            else if (chunk.length > 0) {
                entry.received += chunk.length;
                // Bytes past the limit are counted but not kept; the entry is reported
                // as oversized instead of being delivered.
                if (entry.received <= maxEntryBytes)
                    entry.chunks.push(chunk);
            }
            if (final)
                finish(entry);
        };
        file.start();
    };
    const reader = new Unzip((file) => {
        const info = directory.get(file.name);
        if (info === undefined) {
            throw new ExportSourceError('unreadable-archive', `the archive contains ${file.name}, which its directory does not list`);
        }
        const error = entrySizeError(info, maxEntryBytes);
        if (error !== undefined) {
            handler.reject(info, error);
            return;
        }
        if (handler.select(info))
            inflate(file, info);
    });
    reader.register(UnzipInflate);
    const deliver = async () => {
        for (const item of finished.splice(0)) {
            if ('error' in item)
                handler.reject(item.info, item.error);
            else
                await handler.entry(item.info, item.data);
        }
    };
    signal.throwIfAborted();
    for (let offset = 0; offset < archive.length; offset += SLICE_BYTES) {
        const end = Math.min(archive.length, offset + SLICE_BYTES);
        try {
            reader.push(archive.subarray(offset, end), end === archive.length);
        }
        catch (error) {
            signal.throwIfAborted();
            if (error instanceof ExportSourceError)
                throw error;
            throw new ExportSourceError('unreadable-archive', 'the uploaded file is not a readable ZIP archive', { cause: error });
        }
        await deliver();
        signal.throwIfAborted();
        await nextTurn();
    }
    await deliver();
}
/** Join accumulated chunks into one buffer of `size` bytes. */
function concat(chunks, size) {
    const data = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
        data.set(chunk, offset);
        offset += chunk.length;
    }
    return data;
}
/**
 * Why an inflated entry exceeds the per-entry limit or the size it declared;
 * undefined when the entry yielded exactly what it promised.
 */
function sizeFailure(entry, maxEntryBytes) {
    if (entry.received > maxEntryBytes) {
        return new ExportEntryError(`${entry.info.name} yields more than the ${maxEntryBytes}-byte entry limit`, true);
    }
    if (entry.received > entry.info.originalSize) {
        return new ExportEntryError(`${entry.info.name} yields more bytes than the ${entry.info.originalSize} bytes it declares`, false);
    }
    return undefined;
}
/**
 * Why one entry exceeds the per-entry limit or disagrees with its declared
 * size; undefined when the entry is acceptable.
 */
function entrySizeError(entry, maxEntryBytes) {
    if (entry.originalSize > maxEntryBytes) {
        return new ExportEntryError(`${entry.name} declares ${entry.originalSize} uncompressed bytes, more than the ${maxEntryBytes}-byte entry limit`, true);
    }
    if (entry.size > maxEntryBytes) {
        return new ExportEntryError(`${entry.name} stores ${entry.size} bytes, more than the ${maxEntryBytes}-byte entry limit`, true);
    }
    // A ZIP_STORED entry is copied by its compressed size, which fflate takes
    // as-is; the declared and stored sizes must therefore agree.
    if (entry.compression === 0 && entry.size !== entry.originalSize) {
        return new ExportEntryError(`${entry.name} declares ${entry.originalSize} uncompressed bytes but stores ${entry.size} bytes`, false);
    }
    return undefined;
}
/**
 * Promise form of fflate's asynchronous `unzip`. The filter sees each central
 * directory record, including its declared `originalSize`, before anything is
 * inflated.
 */
function unzipAsync(archive, filter, signal) {
    return new Promise((resolve, reject) => {
        signal.throwIfAborted();
        const onAbort = () => {
            terminate();
            // oxlint-disable-next-line typescript/prefer-promise-reject-errors -- Cancellation preserves the exact caller-provided reason.
            reject(signal.reason);
        };
        const terminate = unzip(archive, { filter }, (error, files) => {
            signal.removeEventListener('abort', onAbort);
            if (error === null)
                resolve(files);
            else
                reject(error);
        });
        signal.addEventListener('abort', onAbort, { once: true });
    });
}
//# sourceMappingURL=archive.js.map