/**
 * Brand folders on disk: the one durable record the relay reads and the shell
 * edits. A Brand is a folder with `brand.json` (the shell's copy),
 * `brand.md` (the agent-facing definition), `assets/`, and `timeline/`.
 *
 * @module @deepseek-ai/dsh-motif-core/brand-store
 */
import type { MotifBrand, MotifBrandCreateRequest, MotifBrandIdentity, MotifBrandProblem, MotifTimelineEntry } from './types.ts';
/** Raised when a Brand form or folder cannot be accepted. */
export declare class MotifBrandError extends Error {
    name: string;
}
/** Raised when a Brand folder's stored metadata cannot be understood. */
export declare class MotifBrandCorruptError extends MotifBrandError {
    name: string;
    /** Machine-readable reason, safe for the UI to branch on. */
    readonly code: "BRAND_CORRUPT";
    /** Brand folder whose `brand.json` failed to parse or validate. */
    readonly brandPath: string;
    constructor(brandPath: string, reason: string);
}
/** Full result of listing: the Brands that read plus the folders that did not. */
export interface MotifBrandList {
    readonly brands: MotifBrand[];
    readonly problems: MotifBrandProblem[];
}
/**
 * Turn a display name into a folder slug.
 *
 * Unicode letters and numbers are preserved, so Arabic (and any other
 * non-ASCII) names keep their identity instead of collapsing into one shared
 * fallback: two distinct Arabic names produce two distinct folders. The name
 * is NFKC-normalized first, which folds compatibility spellings (and NFC/NFD
 * variants of the same text) into one slug; every run of anything that is
 * not a letter or number - punctuation, symbols, emoji, path separators, and
 * control characters - becomes a single dash, so a slug can never escape its
 * directory or carry invisible characters.
 * @param name - user-facing name.
 * @returns lowercase slug of at most 48 code points, never empty.
 */
export declare function slugify(name: string): string;
/**
 * Render the agent-facing definition. This is the file the relay reads.
 * @param name - Brand name.
 * @param identity - saved identity.
 * @returns Markdown with one fact per line.
 */
export declare function brandMarkdown(name: string, identity: MotifBrandIdentity): string;
/**
 * Normalize an identity from a form, rejecting unusable colours and blank fonts.
 * @param identity - submitted identity.
 * @returns the normalized identity.
 * @throws {MotifBrandError} when a required value is missing or malformed.
 */
export declare function normalizeIdentity(identity: MotifBrandIdentity): MotifBrandIdentity;
/**
 * Create a Brand folder and its definition.
 *
 * The folder is claimed with one exclusive `mkdir`: two concurrent requests
 * for the same name resolve deterministically — the first succeeds, every
 * other fails with EEXIST and overwrites nothing. Files appear through
 * temporary writes renamed into place, and any failure removes only what this
 * operation created.
 * @param root - directory holding every Brand folder.
 * @param request - validated form payload.
 * @returns the stored Brand view.
 * @throws {MotifBrandError} on an empty name, an existing folder, or a bad logo.
 */
export declare function createBrand(root: string, request: MotifBrandCreateRequest): Promise<MotifBrand>;
/**
 * Remove a Brand folder only while it still holds exactly the Brand this
 * operation wrote: the stored metadata must parse and match the name and
 * creation instant of the folder the caller just created. Any mismatch -
 * foreign, replaced, or unreadable content - keeps the folder, so a rollback
 * can never delete pre-existing user data.
 * @param brand - the Brand view returned by {@link createBrand}.
 * @returns whether the folder was removed.
 */
export declare function removeCreatedBrand(brand: MotifBrand): Promise<boolean>;
/**
 * True when a file name is a video asset Motif can work with.
 * Captions (.srt/.vtt), images, Markdown, and JSON are not videos.
 * @param name - bare file name.
 */
export declare function isVideoAsset(name: string): boolean;
/**
 * Read one existing Brand folder.
 * @param path - absolute folder.
 * @param workspaceId - Workspace registered over the same folder, when known.
 * @returns the Brand view, or undefined when the folder has no `brand.json`.
 */
export declare function readBrand(path: string, workspaceId?: string): Promise<MotifBrand | undefined>;
/**
 * List every Brand folder under one root, keeping the failures visible.
 * A missing root is an empty list; an unreadable root throws. A folder whose
 * `brand.json` is corrupt or unreadable lands in `problems` so the caller can
 * say so instead of silently showing nothing.
 * @param root - directory holding Brand folders.
 * @param workspaceIdOf - maps a folder path to its registered Workspace id.
 * @returns Brands, most recently edited first, plus per-folder problems.
 */
export declare function listBrandsDetailed(root: string, workspaceIdOf: (path: string) => string | undefined): Promise<MotifBrandList>;
/**
 * List every readable Brand folder under one root.
 * @param root - directory holding Brand folders.
 * @param workspaceIdOf - maps a folder path to its registered Workspace id.
 * @returns Brands, most recently edited first.
 */
export declare function listBrands(root: string, workspaceIdOf: (path: string) => string | undefined): Promise<MotifBrand[]>;
/**
 * List one Brand's timeline files, most recently modified first.
 * @param root - directory holding every Brand folder.
 * @param brandId - Brand folder slug; anything outside the slug alphabet is rejected.
 * @returns the timeline entries, empty when the Brand has no timeline folder yet.
 * @throws {MotifBrandError} when the id is not a folder slug.
 */
export declare function listTimeline(root: string, brandId: string): Promise<MotifTimelineEntry[]>;
//# sourceMappingURL=brand-store.d.ts.map