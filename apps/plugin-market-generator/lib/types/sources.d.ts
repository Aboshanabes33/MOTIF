/** One line of the source list. */
export type Source = {
    readonly kind: 'npm';
    readonly line: string;
    readonly name: string;
} | {
    readonly kind: 'git';
    readonly line: string;
    readonly url: string;
};
/**
 * Parse a source list. Blank lines and lines starting with `#` are ignored; a trailing `/` or `.git` on a repository
 * URL is dropped, so `https://github.com/o/r/` and `https://github.com/o/r.git` name the same repository. Every line
 * must be a package name or a Git URL the index format accepts.
 * @param text - the list file contents.
 * @returns the sources in file order, without repeats.
 * @throws when a line is neither an npm package name nor an https repository URL.
 */
export declare function parseSources(text: string): Source[];
//# sourceMappingURL=sources.d.ts.map