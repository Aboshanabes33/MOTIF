/**
 * Viewed marks a code host keeps for a whole change request. The changes view reads them with the diff and shows each
 * mark the reader sets at once, while the host saves it; a mark the host refuses returns to what the host keeps, and a
 * mark the host may have saved stays.
 */
import { useMemo, useRef, useState } from 'react';
const NO_CHOICES = new Map();
const NO_MARKS = new Map();
/** Digest a dismissed mark records: no file change digests to it, so the file reads as changed since it was viewed. */
const DISMISSED = '';
/** Identity of the marks a read holds: one change request at one head commit. */
function keyOf(owner) {
    return `${owner.url}\n${owner.headSha}`;
}
/**
 * Convert the host's marks of a diff to digests, with the reader's choices taking the place of the host's.
 * @param files - files of the diff with the digest of each change.
 * @param host - the host's state of each file the host listed.
 * @param chosen - the reader's marks that apply to the diff, by path.
 * @returns the digest of each file marked viewed or dismissed.
 */
export function hostMarksOf(files, host, chosen) {
    const marks = new Map();
    for (const file of files) {
        const choice = chosen.get(file.path);
        // Only the host's own entries count, so a path such as `constructor` never reads an inherited property.
        const state = choice === undefined ? Object.hasOwn(host, file.path) ? host[file.path] : undefined
            : choice ? 'viewed' : 'unviewed';
        if (state === 'viewed')
            marks.set(file.path, file.digest);
        else if (state === 'dismissed')
            marks.set(file.path, DISMISSED);
    }
    return marks;
}
/**
 * Convert a read of the host's marks to the state the view keeps for a diff read at `headSha`.
 * @param result - the read, or null when the diff shows chosen commits, which the host keeps no marks for.
 * @param headSha - head commit the diff was read at.
 * @returns the marks, why they could not be read, or null when the browser keeps the marks instead.
 */
export function hostViewedOf(result, headSha) {
    if (result === null)
        return null;
    if (!result.ok)
        return { kind: 'failed', message: result.error.message };
    if (result.value === null)
        return null;
    return result.value.headSha === headSha ? { kind: 'read', files: result.value.files }
        // The diff and the marks were read at two heads, so neither matches the other.
        : { kind: 'failed', message: `viewed marks were read at ${result.value.headSha}, the diff at ${headSha}` };
}
/**
 * Keep the reader's marks of a change request at one head over the host's, saving each on the host. A read at the same
 * head keeps the marks whose writes are in flight and their locks; a mark whose write settled stays until the next read,
 * which then holds what the host saved. A read at another head or of another change request starts without choices.
 * @param owner - the shown diff when the host keeps its marks, else null.
 * @param save - saves one mark on the host.
 * @param failed - reports a mark the host did not save after it returned to its previous state, or a mark the host may
 * not have saved.
 * @returns the marks and the write action, or null when the browser keeps the marks.
 */
export function useHostViewed(owner, save, failed) {
    const [choices, setChoices] = useState({ key: null, files: new Map() });
    // The read a write that settles later finds shown; assigned in render so a settlement after this render sees it.
    const shown = useRef(owner);
    shown.current = owner;
    const key = owner === null ? null : keyOf(owner);
    const applying = useMemo(() => {
        if (owner === null || choices.key !== key)
            return new Map();
        return new Map([...choices.files].filter(([, choice]) => choice.saving || choice.read === owner));
    }, [owner, key, choices]);
    const marks = useMemo(() => {
        if (owner?.viewed.kind !== 'read')
            return NO_MARKS;
        const chosen = applying.size === 0 ? NO_CHOICES : new Map([...applying].map(([path, choice]) => [path, choice.viewed]));
        return hostMarksOf(owner.files, owner.viewed.files, chosen);
    }, [owner, applying]);
    if (owner === null || key === null)
        return null;
    const { viewed } = owner;
    const saving = (path) => applying.get(path)?.saving === true;
    /** Settle the write of `path` at this key: keep `next` for the read shown now, or drop the choice. */
    const settle = (path, next) => {
        setChoices((current) => {
            if (current.key !== key)
                return current;
            const files = new Map(current.files);
            // A read at another key never takes these choices, so only a view without the host's marks keeps the original read.
            const read = shown.current ?? owner;
            if (next === undefined)
                files.delete(path);
            else
                files.set(path, { viewed: next, read, saving: false });
            return { key, files };
        });
    };
    return {
        marks,
        unavailable: viewed.kind === 'failed',
        saving,
        mark: (path, value) => {
            if (viewed.kind === 'failed' || saving(path))
                return false;
            const previous = applying.get(path)?.viewed;
            setChoices((current) => {
                const files = new Map(current.key === key ? current.files : []);
                return { key, files: files.set(path, { viewed: value, read: owner, saving: true }) };
            });
            void save(owner.url, { path, viewed: value, headSha: owner.headSha }).then((result) => {
                if (result.ok) {
                    settle(path, value);
                    return;
                }
                const { code, message } = result.error;
                // The host may have saved a mark it did not confirm, so the mark stays and the reader is told to check.
                if (code === 'forgePanel/action-unknown') {
                    settle(path, value);
                    failed({ kind: 'unknown', message });
                    return;
                }
                settle(path, previous);
                failed(code === 'forgePanel/stale-head' ? { kind: 'stale' } : { kind: 'failed', message });
            });
            return true;
        },
    };
}
//# sourceMappingURL=host-viewed.js.map