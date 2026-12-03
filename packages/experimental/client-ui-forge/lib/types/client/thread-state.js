/** Reads the review threads of the change request a changes view shows and places them in its files. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { placeThread } from "./review-threads.js";
/**
 * Read the threads at the head of each status while the view is visible. A read refused because the head moved
 * keeps the previous threads; the next status names the new head and reads again. The first read after a refresh
 * asks the host to skip the threads it keeps, which a resolved thread leaves unchanged.
 * @param input - the change request and the reader.
 * @returns the last threads and the latest failure.
 */
export function useThreadRead(input) {
    const { visible, url, head, updatedAt, statusAt, attempt, revision, read } = input;
    const [state, setState] = useState({ url: null, review: null, failure: null });
    const readAttempt = useRef(attempt);
    useEffect(() => {
        if (!visible || url === null || head === null)
            return;
        const fresh = readAttempt.current !== attempt;
        readAttempt.current = attempt;
        const controller = new AbortController();
        void read(url, head, fresh, controller.signal).then((result) => {
            if (controller.signal.aborted)
                return;
            if (result.ok) {
                setState({ url, review: result.value, failure: null });
                return;
            }
            const { code, message } = result.error;
            if (code === 'forgePanel/stale-head')
                return;
            setState(previous => ({ url, review: previous.url === url ? previous.review : null,
                failure: code === 'forgePanel/review-unsupported' ? null : message }));
        });
        return () => { controller.abort(); };
    }, [visible, url, head, updatedAt, statusAt, attempt, revision, read]);
    return state.url === url ? state : { review: null, failure: null };
}
const NONE = { entries: [], files: new Map(), unresolved: new Map() };
/**
 * Place the threads of a review in the shown changes.
 * @param review - threads read at the head of the latest status, or null.
 * @param view - the shown changes, or null before they load.
 * @returns places, per-file groups, and unresolved counts.
 */
export function usePlacedThreads(review, view) {
    const commits = view?.commits ?? null;
    const end = view?.end ?? null;
    return useMemo(() => {
        if (review === null || end === null)
            return NONE;
        const entries = [];
        const files = new Map();
        const unresolved = new Map();
        for (const thread of review.threads) {
            const place = placeThread(thread, { head: review.headSha, end, commits });
            entries.push({ thread, place });
            let group = files.get(thread.path);
            if (group === undefined) {
                group = { lines: [], file: [], outdated: [], unresolved: 0 };
                files.set(thread.path, group);
            }
            if (place.kind === 'line')
                group.lines.push({ thread, place });
            else if (place.kind === 'file')
                group.file.push(thread);
            else if (place.kind === 'outdated')
                group.outdated.push(thread);
            if (!thread.resolved) {
                group.unresolved += 1;
                unresolved.set(thread.path, group.unresolved);
            }
        }
        return { entries, files, unresolved };
    }, [review, end, commits]);
}
//# sourceMappingURL=thread-state.js.map