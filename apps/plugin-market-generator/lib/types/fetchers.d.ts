import { PackageFiles } from './files.ts';
import { type Manifest } from './packages.ts';
/** Public npm registry whose package identity permits npm download statistics. */
export declare const PUBLIC_NPM_REGISTRY = "https://registry.npmjs.org/";
/** Network limits for one source. */
export interface FetchLimits {
    readonly timeoutMs: number;
    /** Largest npm tarball accepted, in bytes, both compressed and unpacked. */
    readonly maxTarballBytes: number;
}
/** The registry document of one npm package; only the fields the generator reads are typed. */
export interface Packument {
    readonly 'dist-tags'?: {
        readonly latest?: unknown;
    };
    readonly time?: Readonly<Record<string, unknown>>;
    readonly versions?: Readonly<Record<string, Manifest & {
        readonly dist?: {
            readonly tarball?: unknown;
            readonly integrity?: unknown;
        };
    }>>;
}
/**
 * Hash a value into a short cache-path component.
 * @param value - the identity to hash.
 * @returns 24 hexadecimal characters.
 */
export declare function cacheKey(value: string): string;
/**
 * Read the registry document of an npm package.
 * @param registry - registry base URL ending in `/`.
 * @param name - package name.
 * @param limits - request deadline.
 * @returns the parsed document.
 */
export declare function npmPackument(registry: string, name: string, limits: FetchLimits): Promise<Packument>;
/**
 * Download, verify, and unpack an npm tarball in memory. Its `package.json` must name the requested package and version.
 * @param name - package name.
 * @param version - exact version.
 * @param dist - the version's registry `dist` fields.
 * @param limits - request deadline and size bound.
 * @returns the package files and its manifest.
 */
export declare function npmTarball(name: string, version: string, dist: {
    readonly tarball?: unknown;
    readonly integrity?: unknown;
} | undefined, limits: FetchLimits): Promise<{
    files: PackageFiles;
    manifest: Manifest;
}>;
/** Git transport names, such as `https`, `ssh`, or `file`. */
export type GitTransports = readonly string[];
/** The default branch commit and the tags of a remote repository. */
export interface RemoteRefs {
    readonly head: string;
    /** Commit of each tag by tag name; annotated tags are peeled. */
    readonly tags: ReadonlyMap<string, string>;
}
/**
 * List the default branch commit and the tags of a repository.
 * @param url - repository URL.
 * @param transports - allowed Git transports.
 * @param limits - command deadline.
 * @returns the refs.
 */
export declare function gitRefs(url: string, transports: GitTransports, limits: FetchLimits): Promise<RemoteRefs>;
/** Objects fetched from one repository into a private bare repository. */
export interface GitObjects {
    /**
     * Fetch commits with depth 1 in one request, skipping commits already fetched. When the server refuses a request by
     * commit, the refs that point to the commits are fetched by name instead.
     * @param commits - commits listed by {@link gitRefs}.
     */
    fetch(commits: readonly string[]): Promise<void>;
    /**
     * @param commit - a commit listed by {@link gitRefs}; it is fetched first when necessary.
     * @param path - the directory to list, `''` for the whole tree.
     * @returns the regular files below `path`, with paths relative to it, read on demand.
     */
    tree(commit: string, path: string): Promise<PackageFiles>;
    /**
     * @param commit - a fetched commit.
     * @returns its committer time in Unix seconds.
     */
    committed(commit: string): Promise<number>;
}
/**
 * Run `read` with a private temporary bare repository for `url`, then delete it.
 * @param url - repository URL.
 * @param refs - the repository's refs, which name the commits for a fetch by name.
 * @param transports - allowed Git transports.
 * @param limits - command deadline.
 * @param read - fetches and reads objects.
 * @returns what `read` returns.
 */
export declare function withGitObjects<T>(url: string, refs: RemoteRefs, transports: GitTransports, limits: FetchLimits, read: (objects: GitObjects) => Promise<T>): Promise<T>;
//# sourceMappingURL=fetchers.d.ts.map