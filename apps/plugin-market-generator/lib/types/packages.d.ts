import type { PackageFiles } from './files.ts';
/** A package manifest as read from a file; only the fields the generator reads are typed. */
export interface Manifest {
    readonly name?: unknown;
    readonly version?: unknown;
    readonly description?: unknown;
    readonly icon?: unknown;
    readonly author?: unknown;
    readonly homepage?: unknown;
    readonly repository?: unknown;
    readonly keywords?: unknown;
    readonly deprecated?: unknown;
    readonly private?: unknown;
    readonly workspaces?: unknown;
    readonly exports?: unknown;
    readonly engines?: unknown;
    readonly peerDependencies?: unknown;
    readonly dsh?: {
        readonly bundle?: unknown;
    };
}
/**
 * Read a `package.json`.
 * @param files - the tree to read.
 * @param dir - package directory in the tree.
 * @returns the parsed object, or undefined when the file is absent or is not a JSON object.
 */
export declare function readManifest(files: PackageFiles, dir: string): Promise<Manifest | undefined>;
/**
 * Whether a manifest declares a DSH bundle.
 * @param manifest - parsed manifest, or undefined for a directory without one.
 * @returns true when `dsh.bundle` is an object whose `patch` is a string or an array of strings.
 */
export declare function isBundle(manifest: Manifest | undefined): boolean;
/**
 * Whether a manifest sets `"private": true`, which keeps its package or version out of an index.
 * @param manifest - parsed manifest, or undefined for a directory without one.
 * @returns true only when `private` is the boolean `true`.
 */
export declare function isPrivate(manifest: Manifest | undefined): boolean;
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
export declare function dshRange(manifest: Manifest): string | undefined | Error;
/**
 * Locate bundle packages in a repository tree, in this order of precedence:
 * 1. the root manifest declares a bundle: the root only;
 * 2. workspace globs match bundle packages: those packages;
 * 3. otherwise: every bundle package found within three directory levels, outside test and example trees.
 * @param files - repository tree.
 * @param warn - receives workspace globs that match no directory.
 * @returns repository-relative POSIX package directories, `''` for the root, sorted.
 */
export declare function findBundlePackages(files: PackageFiles, warn?: (message: string) => void): Promise<string[]>;
//# sourceMappingURL=packages.d.ts.map