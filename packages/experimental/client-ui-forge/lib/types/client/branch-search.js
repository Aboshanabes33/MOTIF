import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The search shared by the branch pickers: the query, the listing it read, the search field's focus, and the status a
 * menu shows instead of rows.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, StateDot } from '@deepseek-ai/dsh-client-ui-primitives';
/** Milliseconds between the last keystroke of a search and the listing it reads. */
const SEARCH_DELAY_MS = 150;
/**
 * Read the branches of a picker while its menu is shown: at once on opening and on a retry, and after a pause while
 * the search text changes. Each new read cancels the one before; the last listing stays until the next arrives.
 * @param shown - whether the menu is shown.
 * @param list - reads the branches whose names contain the query; the signal aborts the read.
 * @returns the search state.
 */
export function useBranchSearch(shown, list) {
    const [query, setQuery] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [listing, setListing] = useState(null);
    const field = useRef(null);
    useEffect(() => {
        if (!shown)
            return;
        const controller = new AbortController();
        const timer = setTimeout(() => {
            void list(query, controller.signal).then((result) => { if (!controller.signal.aborted)
                setListing(result); });
        }, query === '' ? 0 : SEARCH_DELAY_MS);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [shown, query, attempt, list]);
    // The portalled menu measures itself hidden before its first frame, and a hidden field cannot take the keyboard.
    // A touch screen keeps its on-screen keyboard closed until the field is tapped.
    useEffect(() => {
        if (!shown || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches))
            return;
        const frame = requestAnimationFrame(() => { field.current?.focus(); });
        return () => { cancelAnimationFrame(frame); };
    }, [shown]);
    const retry = useCallback(() => { setAttempt(count => count + 1); }, []);
    const reset = useCallback(() => { setQuery(''); }, []);
    return { query, setQuery, listing, retry, reset, field };
}
/**
 * The status a branch menu shows instead of its rows: reading, a failed read with a retry, or no matching branch.
 * @param props - the listing, whether no row matches, the retry, the status row's class, and copy.
 * @returns the status row, or null while the menu shows rows.
 */
export function branchSearchStatus({ listing, empty, retry, className, t }) {
    if (listing === null)
        return _jsxs("div", { className: className, role: "status", children: [_jsx(StateDot, { state: "ongoing" }), t('diff.base.loading')] });
    if (!listing.ok) {
        return (_jsxs("div", { className: className, role: "status", children: [_jsx("span", { children: t('toast.branchesFailed') }), _jsx(Button, { size: "sm", variant: "outline", onClick: retry, children: t('retry') })] }));
    }
    return empty ? _jsx("div", { className: className, children: t('diff.base.empty') }) : null;
}
//# sourceMappingURL=branch-search.js.map