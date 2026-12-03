/** Read package manifests and find the bundle packages of a repository tree without running any of their code. */
import { posix } from 'node:path';
import semver from 'semver';
import { parse as parseYaml } from 'yaml';
/** Depth limit of the fallback scan, counted in directories below the repository root. */
const SCAN_DEPTH = 3;
const SKIPPED_DIRECTORIES = new Set(['node_modules', 'test', 'tests', 'fixtures', 'examples', 'example']);
const DSH_PEER = /^@deepseek-ai\/dsh(?:-|$)/u;
/** Ranges that installation reads as the running DSH version. */
const CURRENT_DSH = new Set(['workspace:*', 'workspace:^', 'workspace:~']);
function isObject(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
/**
 * Read a `package.json`.
 * @param files - the tree to read.
 * @param dir - package directory in the tree.
 * @returns the parsed object, or undefined when the file is absent or is not a JSON object.
 */
export async function readManifest(files, dir) {
    const bytes = await files.read(posix.join(dir, 'package.json'));
    if (bytes === undefined)
        return undefined;
    let value;
    try {
        value = JSON.parse(Buffer.from(bytes).toString('utf8'));
    }
    catch (_malformed) {
        // A malformed manifest declares no package.
        return undefined;
    }
    return isObject(value) ? value : undefined;
}
/**
 * Whether a manifest declares a DSH bundle.
 * @param manifest - parsed manifest, or undefined for a directory without one.
 * @returns true when `dsh.bundle` is an object whose `patch` is a string or an array of strings.
 */
export function isBundle(manifest) {
    const bundle = manifest?.dsh?.bundle;
    if (!isObject(bundle))
        return false;
    return typeof bundle.patch === 'string' || (Array.isArray(bundle.patch) && bundle.patch.every(file => typeof file === 'string'));
}
/**
 * Whether a manifest sets `"private": true`, which keeps its package or version out of an index.
 * @param manifest - parsed manifest, or undefined for a directory without one.
 * @returns true only when `private` is the boolean `true`.
 */
export function isPrivate(manifest) {
    return manifest?.private === true;
}
/** Whether installation reads `range` as a SemVer range; an empty range and other `workspace:` ranges never match. */
const valid = (range) => range !== '' && !range.startsWith('workspace:') && semver.validRange(range) !== null;
const invalidRange = (range) => new Error(`DSH range ${JSON.stringify(range)} is not a valid SemVer range`);
/** Most `||` alternatives the conjunction of DSH peer ranges may produce; a version needing more is not listed. */
const MAX_RANGE_ALTERNATIVES = 256;
/**
 * The `engines.dsh` range an index lists for a manifest: its own `engines.dsh` string, otherwise the conjunction of
 * its `@deepseek-ai/dsh` and `@deepseek-ai/dsh-*` peer ranges. A peer of exactly `workspace:*`, `workspace:^`, or
 * `workspace:~` means the running DSH version, and a `*` range admits every version; both impose nothing. A single
 * remaining range is listed as written. Several ranges are combined: the conjunction combines one `||` alternative of
 * each range, keeps each comparator once, and drops combinations that no version satisfies, prereleases included.
 * @param manifest - the version's manifest.
 * @returns the range, undefined for any DSH version, or an error when installation finds the version incompatible
 *   with every DSH version: an empty, `workspace:`, or invalid range, or ranges that no version satisfies together.
 */
export function dshRange(manifest) {
    const declared = isObject(manifest.engines) ? manifest.engines.dsh : undefined;
    const ranges = typeof declared === 'string' ? [declared]
        : Object.entries(isObject(manifest.peerDependencies) ? manifest.peerDependencies : {})
            .flatMap(([name, range]) => DSH_PEER.test(name) && typeof range === 'string' && !CURRENT_DSH.has(range) ? [range] : []);
    const used = [...new Set(ranges.map(range => range.trim()))].filter(range => range !== '*');
    if (used.length === 0)
        return undefined;
    let combinations = [[]];
    for (const range of used) {
        if (!valid(range))
            return invalidRange(range);
        const alternatives = new semver.Range(range, { includePrerelease: true }).set
            .map(set => set.map(comparator => comparator.value).filter(Boolean));
        if (combinations.length * alternatives.length > MAX_RANGE_ALTERNATIVES) {
            return new Error(`DSH peer ranges combine into more than ${MAX_RANGE_ALTERNATIVES} alternatives`);
        }
        combinations = combinations.flatMap(prefix => alternatives.map(alternative => [...new Set([...prefix, ...alternative])]))
            .filter(combination => semver.minVersion(new semver.Range(combination.join(' ') || '*', { includePrerelease: true })) !== null);
    }
    if (combinations.length === 0)
        return new Error(`no DSH version satisfies ${used.length === 1 ? 'the DSH range' : 'every DSH peer range'}: ${used.join(', ')}`);
    const written = [...new Set(combinations.map(combination => combination.join(' ') || '*'))];
    if (written.includes('*'))
        return undefined;
    return used.length === 1 ? used[0] : written.join(' || ');
}
/** String members of a value that is an array, or none. */
function strings(value) {
    return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
}
/** Workspace globs from `package.json` `workspaces` or `pnpm-workspace.yaml` `packages`; negated globs are dropped. */
async function workspaceGlobs(files, manifest) {
    const declared = manifest?.workspaces;
    const fromManifest = Array.isArray(declared) ? strings(declared) : isObject(declared) ? strings(declared.packages) : [];
    const pnpmFile = await files.read('pnpm-workspace.yaml');
    let parsed;
    try {
        parsed = pnpmFile === undefined ? undefined : parseYaml(Buffer.from(pnpmFile).toString('utf8'));
    }
    catch (_malformed) {
        // A malformed workspace file declares no packages.
        parsed = undefined;
    }
    return [...fromManifest, ...isObject(parsed) ? strings(parsed.packages) : []].filter(glob => !glob.startsWith('!'));
}
function directories(files, dir) {
    return files.directories(dir).filter(name => !name.startsWith('.') && name !== 'node_modules');
}
/** Match one path segment against a glob segment in which `*` stands for any characters. */
function segmentMatches(pattern, name) {
    return new RegExp(`^${pattern.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/gu, '\\$&')).join('.*')}$`, 'u').test(name);
}
/**
 * Expand one workspace glob into existing directories. Each `/`-separated segment is a literal name, a name with `*`
 * wildcards, or `**` for zero or more directories up to the scan depth; parent-relative globs match nothing.
 */
function expandGlob(files, glob) {
    const segments = posix.normalize(glob.replace(/^\.\//u, '').replace(/\/+$/u, '')).split('/').filter(segment => segment !== '' && segment !== '.');
    if (segments.includes('..'))
        return [];
    const found = new Set();
    const walk = (relative, rest, depth) => {
        const [head, ...tail] = rest;
        if (head === undefined) {
            found.add(relative);
            return;
        }
        if (head === '**') {
            walk(relative, tail, depth);
            if (depth < SCAN_DEPTH)
                for (const name of directories(files, relative))
                    walk(posix.join(relative, name), rest, depth + 1);
            return;
        }
        for (const name of directories(files, relative)) {
            if (segmentMatches(head, name))
                walk(posix.join(relative, name), tail, depth + 1);
        }
    };
    walk('', segments, 0);
    return [...found];
}
/** Bundle package directories up to the scan depth, skipping test and example trees. */
async function scan(files) {
    const found = [];
    const walk = async (relative, depth) => {
        for (const name of directories(files, relative)) {
            if (SKIPPED_DIRECTORIES.has(name))
                continue;
            const child = posix.join(relative, name);
            if (isBundle(await readManifest(files, child)))
                found.push(child);
            else if (depth < SCAN_DEPTH)
                await walk(child, depth + 1);
        }
    };
    await walk('', 1);
    return found;
}
/**
 * Locate bundle packages in a repository tree, in this order of precedence:
 * 1. the root manifest declares a bundle: the root only;
 * 2. workspace globs match bundle packages: those packages;
 * 3. otherwise: every bundle package found within three directory levels, outside test and example trees.
 * @param files - repository tree.
 * @param warn - receives workspace globs that match no directory.
 * @returns repository-relative POSIX package directories, `''` for the root, sorted.
 */
export async function findBundlePackages(files, warn = () => { }) {
    const manifest = await readManifest(files, '');
    if (isBundle(manifest))
        return [''];
    const declared = new Set();
    for (const glob of await workspaceGlobs(files, manifest)) {
        const matches = expandGlob(files, glob);
        if (matches.length === 0)
            warn(`workspace glob ${JSON.stringify(glob)} matches no directory`);
        for (const dir of matches)
            if (isBundle(await readManifest(files, dir)))
                declared.add(dir);
    }
    return (declared.size > 0 ? [...declared] : await scan(files)).sort();
}
//# sourceMappingURL=packages.js.map