/**
 * The changes view's tab type: the right-Sidebar view of one Session's local
 * changes or of one change request bound to it. Its addresses name the Session
 * and the source, `dsh-resource://forge-changes/<session>/local` or
 * `dsh-resource://forge-changes/<session>/change/<url>`, each part
 * percent-encoded; the source names the tab.
 */
import { numberOf } from "./status.js";
/** Kind of the changes tab. */
export const CHANGES_KIND = 'forge-changes';
/** Registry id of the changes tab type, also the key its body and title register under. */
export const CHANGES_ID = '@deepseek-ai/dsh-experimental-client-ui-forge/changes';
const PREFIX = 'dsh-resource://forge-changes/';
/**
 * Mint the address of a changes view.
 * @param target - Session and source.
 * @returns the `dsh-resource://forge-changes/…` address.
 */
export function changesAddress(target) {
    const session = `${PREFIX}${encodeURIComponent(target.sessionId)}/`;
    return target.source.kind === 'local' ? `${session}local` : `${session}change/${encodeURIComponent(target.source.url)}`;
}
/**
 * Read the Session and source back out of a changes address.
 * @param address - a resource address.
 * @returns the target, or undefined for an address this package did not mint.
 */
export function parseChangesAddress(address) {
    if (!address.startsWith(PREFIX))
        return undefined;
    const [session = '', kind, url, ...rest] = address.slice(PREFIX.length).split('/');
    if (session === '' || rest.length > 0)
        return undefined;
    try {
        const sessionId = decodeURIComponent(session);
        if (kind === 'local' && url === undefined)
            return { sessionId, source: { kind: 'local' } };
        if (kind === 'change' && url !== undefined && url !== '')
            return { sessionId, source: { kind: 'change', url: decodeURIComponent(url) } };
        return undefined;
    }
    catch (error) {
        void error; // A malformed percent sequence is not an address this package minted.
        return undefined;
    }
}
/**
 * Name a changes view: 本地变更 for the local changes, #N 的变更 for a change request with a number.
 * @param source - what the view shows.
 * @param t - forge panel copy.
 * @returns the title in the current language.
 */
export function changesTitle(source, t) {
    if (source.kind === 'local')
        return t('changes.local.title');
    const number = numberOf({ ref: null, url: source.url });
    return number === null ? t('diff.tab') : t('diff.tabNumbered', { number });
}
/**
 * The changes type's registry definition.
 * @param t - forge panel copy, read on every title call.
 * @returns the definition to register.
 */
export function changesDefinition(t) {
    return {
        id: CHANGES_ID,
        kind: CHANGES_KIND,
        keepMounted: true,
        patterns: [`${PREFIX}**`],
        canOpen: address => parseChangesAddress(address) !== undefined,
        title: (address) => {
            const target = parseChangesAddress(address);
            return target === undefined ? address : changesTitle(target.source, t);
        },
    };
}
//# sourceMappingURL=changes-address.js.map