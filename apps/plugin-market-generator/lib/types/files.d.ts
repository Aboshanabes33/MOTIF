/**
 * Write `contents` through a temporary sibling and a rename, leaving the file untouched when it already holds them.
 * A reader never sees a partially written file.
 * @param file - destination path.
 * @param contents - complete file contents.
 * @returns whether the file changed.
 */
export declare function writeIfChanged(file: string, contents: Uint8Array | string): boolean;
/**
 * Read a JSON file written by {@link writeIfChanged}.
 * @param file - path to read.
 * @returns the parsed value, or undefined when the file is absent or is not valid JSON.
 */
export declare function readJsonFile(file: string): unknown;
/** One regular file of a {@link PackageFiles} tree. */
export interface FileEntry {
    readonly size: number;
    readonly read: () => Promise<Uint8Array>;
}
/**
 * The regular files of an npm tarball or a Git tree, read without a file system. Paths are normalized POSIX paths
 * relative to the tree root `''`; symbolic links, submodules, and directories without files do not exist.
 */
/** Largest manifest, locale, or workspace file read, in bytes. */
export declare const MAX_TEXT_FILE_BYTES: number;
export declare class PackageFiles {
    #private;
    /** @param files - regular files by normalized relative path. */
    constructor(files: ReadonlyMap<string, FileEntry>);
    /**
     * Resolve a relative reference inside the tree.
     * @param base - directory the reference is relative to.
     * @param reference - relative path, possibly starting with `./`.
     * @returns the normalized path, or undefined when the reference is absolute or leaves the tree.
     */
    static resolve(base: string, reference: string): string | undefined;
    /**
     * @param path - normalized file path.
     * @returns the regular file with that path, or undefined.
     */
    file(path: string): FileEntry | undefined;
    /**
     * Read a text file such as a manifest or locale file.
     * @param path - normalized file path.
     * @returns the file contents, or undefined when no regular file has that path.
     * @throws when the file exceeds {@link MAX_TEXT_FILE_BYTES}.
     */
    read(path: string): Promise<Uint8Array | undefined>;
    /**
     * @param dir - normalized directory path.
     * @returns the names of the directories directly inside `dir`, sorted.
     */
    directories(dir: string): string[];
    /**
     * @param dir - normalized directory path.
     * @returns the names of the regular files directly inside `dir`, sorted.
     */
    fileNames(dir: string): string[];
    /**
     * @param dir - normalized directory path.
     * @returns the files below `dir`, with paths relative to it.
     */
    within(dir: string): PackageFiles;
}
//# sourceMappingURL=files.d.ts.map