/**
 * The one mode one share's owner explicitly grants this viewer page.
 *
 * Admission (anyone in the organization with the link, or an approved request) never implies a mode:
 * the page starts at `view`, an older share that never granted anything stays there, and an answer
 * the page cannot read — or one naming a mode this build does not know — leaves it there rather than
 * assuming more.
 *
 * @module @deepseek-ai/dsh-experimental-liveshare/src/client/viewer-capabilities
 */
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store';
/** The one capability set the page holds; the mode starts at the narrowest one. */
export const viewerCapabilities = createSnapshotStore({ mode: 'view' });
/**
 * Return the capability store to the state a page that read nothing holds.
 *
 * The viewer session plugin owns the store's lifetime and calls this when its page starts and ends, so
 * a remount or HMR replacement cannot inherit the tier another page's share granted.
 */
export function resetViewerCapabilities() {
    viewerCapabilities.set({ mode: 'view' });
}
/**
 * Refusal codes that settle the page itself: the share is gone, expired, or this reader lost it.
 *
 * Nothing this page does can change that verdict, so every Session it holds states the reason instead
 * of the read-only fact it states while the share is merely read-only.
 */
export const PAGE_WIDE_REFUSALS = new Set([
    'share-stopped',
    'share-expired',
    'viewer-not-authorized',
]);
/** Every tier an owner may set, narrowest first. An answer naming anything else stays `view`. */
export const SESSION_MODES = ['view', 'write'];
/** Tiers this build knows. */
const KNOWN_MODES = new Set(SESSION_MODES);
/**
 * Read one tier a Host reported.
 *
 * The withdrawn `fork-readonly` tier reads as `view`: it granted forking, which the share's own fork
 * switch carries now, so a link created under it keeps its width without naming a tier this build no
 * longer offers.
 * @param value - Value a Host reported, of any type.
 * @returns The tier, or undefined when this build does not know it.
 */
export function readSessionMode(value) {
    if (value === 'fork-readonly')
        return 'view';
    return typeof value === 'string' && KNOWN_MODES.has(value)
        ? value
        : undefined;
}
/**
 * Read one non-empty string field from a decoded JSON object.
 * @param source - Decoded object, absent when its endpoint could not be read.
 * @param key - Field to read.
 * @returns The value, or undefined when the field is absent, empty, or not a string.
 */
function readText(source, key) {
    const value = source?.[key];
    return typeof value === 'string' && value !== '' ? value : undefined;
}
/**
 * Read the mode out of one decoded capabilities object.
 *
 * An absent mode is an older Host whose only statement about reach is the branching grant it still
 * reports; that grant is forking, which is no tier of its own, so the page holds `view`. A mode this
 * build does not know is the other direction: the answer names a mode this build is too old to
 * understand, so it holds `view` rather than guessing from a field that Host may no longer honour.
 * Neither direction reaches `write`.
 * @param capabilities - The answer's `capabilities` object, when it carried one.
 * @returns The tier and the code behind it, or the closed default.
 */
function readMode(capabilities) {
    const fork = capabilities?.['fork'];
    const forkRecord = typeof fork === 'object' && fork !== null ? fork : undefined;
    // The code travels with whichever field carried it: this build's own, or the older branching grant
    // the same answer still reports while a Host migrates.
    const reason = readText(capabilities, 'sessionModeReason')
        ?? readText(forkRecord, 'reason');
    const reported = capabilities?.['sessionMode'];
    const named = readSessionMode(reported);
    if (named !== undefined) {
        return { mode: named, ...(reason === undefined ? {} : { reason }) };
    }
    // A field this build cannot read is a Host newer than this build: the page holds the narrowest mode
    // rather than guessing from a legacy grant that Host may no longer honour.
    if (reported !== undefined)
        return { mode: 'view', ...(reason === undefined ? {} : { reason }) };
    // No mode field at all is an older Host, and a branching grant is a fork switch rather than a tier;
    // nothing that Host said about reach becomes write.
    return { mode: 'view', ...(reason === undefined ? {} : { reason }) };
}
/**
 * Read what one `/__liveshare/context` answer grants this page.
 * @param context - Decoded context body, or undefined when unreadable.
 * @returns The mode this page holds after that answer.
 */
export function readViewerCapabilities(context) {
    // An unreadable answer — a refusal, a body this build cannot parse, or no answer in time — leaves
    // the page unable to confirm anything about the share, which it says rather than assuming the
    // read-only fact an answer that arrived would have stated.
    if (typeof context !== 'object' || context === null)
        return { mode: 'view', unconfirmed: true };
    const capabilities = context['capabilities'];
    if (typeof capabilities !== 'object' || capabilities === null)
        return { mode: 'view', unconfirmed: true };
    return readMode(capabilities);
}
/**
 * Publish what one context answer grants this page.
 * @param context - Decoded context body, or undefined when unreadable.
 */
export function publishViewerCapabilities(context) {
    viewerCapabilities.set(readViewerCapabilities(context));
}
//# sourceMappingURL=viewer-capabilities.js.map