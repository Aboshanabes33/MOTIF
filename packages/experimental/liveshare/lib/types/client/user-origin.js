import { jsx as _jsx } from "react/jsx-runtime";
import { useOwnerDisplay } from "./owner-display.js";
import css from './user-origin.module.css';
/**
 * The Relay-asserted author behind a durable message source.
 *
 * Session data is persisted, so every field the attribution relies on is
 * checked; an owner, legacy, or malformed source names no author.
 * @param source - Recorded `user/message` source.
 * @returns The share-viewer author, or undefined for every other author.
 */
export function shareViewerAuthor(source) {
    if (typeof source !== 'object' || source === null)
        return undefined;
    const input = source;
    if (input.kind !== 'user')
        return undefined;
    if (typeof input.principal !== 'object' || input.principal === null)
        return undefined;
    const principal = input.principal;
    if (principal.kind !== 'share-viewer')
        return undefined;
    if (typeof principal.shareId !== 'string' || principal.shareId.trim() === '')
        return undefined;
    if (typeof principal.actor !== 'object' || principal.actor === null)
        return undefined;
    const actor = principal.actor;
    const subjectId = actor.subjectId;
    if (typeof subjectId !== 'string' || subjectId.trim() === '')
        return undefined;
    const displayName = actor.displayName;
    return {
        subjectId,
        ...(typeof displayName === 'string' && displayName.trim() !== '' ? { displayName } : {}),
    };
}
/**
 * The Relay-asserted subject behind a durable message source.
 * @param source - Recorded `user/message` source.
 * @returns The share-viewer subject, or undefined for every other author.
 */
export function shareViewerSubject(source) {
    return shareViewerAuthor(source)?.subjectId;
}
/**
 * Render the reader attribution elected for a durable share-viewer message.
 * @param props - Chat's elected chain match and this package's translator.
 * @returns The subject line.
 */
export function SharedSessionOrigin({ matched: author, t }) {
    const owner = useOwnerDisplay();
    // A recorded display name travels with the message; older sources fall back to the current
    // reader's name for its own subject, and then to the durable id.
    const shown = author.displayName
        ?? (owner.subjectId === author.subjectId ? owner.displayName : undefined)
        ?? author.subjectId;
    const label = t('inputOrigin.sharedSession', { subjectId: shown });
    return _jsx("span", { className: css.origin, "data-liveshare-origin": author.subjectId, title: label, children: label });
}
//# sourceMappingURL=user-origin.js.map