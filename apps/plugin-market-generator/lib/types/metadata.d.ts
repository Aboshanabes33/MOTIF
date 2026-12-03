import type { LocalizedText } from '@deepseek-ai/dsh-package-manifest';
import type { MarketRepository } from '@deepseek-ai/dsh-plugin-market-index';
import { PackageFiles } from './files.ts';
import type { Manifest } from './packages.ts';
/** Name of an icon file the generator writes under `icons/`: a content hash and the image extension. */
export declare const GENERATED_ICON: RegExp;
/** Display fields of one plugin; `icon` is a data URL or a path relative to the index file. */
export interface Display {
    readonly title?: LocalizedText;
    readonly description?: LocalizedText;
    readonly icon?: string;
    readonly author?: string;
    /** The manifest `homepage`, copied as written. */
    readonly homepage?: string;
    /** The web URL of the manifest `repository`, with its `directory`. */
    readonly repository?: MarketRepository;
    /** Optional discovery metadata; keywords are copied from the manifest as written. */
    readonly metadata?: {
        readonly keywords: readonly string[];
    };
}
/** How icons are emitted and where diagnostics go. */
export interface DisplayOptions {
    /** Largest icon, in bytes, embedded as a data URL; larger icons are returned as files. */
    readonly inlineBytes: number;
    /** Receives diagnostics about invalid manifest fields, locale files, and icons that are not used. */
    readonly warn: (message: string) => void;
}
/** An icon too large to inline: the index refers to `path`, and the caller writes `bytes` there. */
export interface IconFile {
    readonly path: string;
    readonly bytes: Uint8Array;
}
/**
 * Read display metadata, author, homepage, repository, and icon of a package. `homepage` is copied from the manifest as
 * written; a value that is not an absolute http(s) URL is reported and omitted, and nothing else stands in for it.
 * `repository` becomes the repository's web URL and its directory; one that names no http(s) page is reported and
 * omitted.
 * Manifest `keywords` arrays containing only strings are copied unchanged into `metadata.keywords`; any other
 * present value is reported and omitted without dropping the package.
 * @param files - the package's files.
 * @param manifest - its parsed `package.json`.
 * @param options - icon inlining threshold and diagnostics.
 * @returns the display fields, and the icon file to write when the icon is too large to inline.
 */
export declare function readDisplayMetadata(files: PackageFiles, manifest: Manifest, options: DisplayOptions): Promise<{
    display: Display;
    iconFile?: IconFile;
}>;
//# sourceMappingURL=metadata.d.ts.map