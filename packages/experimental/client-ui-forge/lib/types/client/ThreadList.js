import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * The thread list of a change request beside its changes: every thread grouped by file in file tree order, narrowed
 * by whether it is resolved, each opening the place it shows at. A wide changes view docks the list beside the files;
 * a narrower one floats it over them, and the narrowest gives it their whole width.
 */
import { useLayoutEffect, useMemo, useRef } from 'react';
import { IconChevronLeftOutlineRegular, IconCloseOutlineRegular, IconRightUpOutlineRegular, Tag, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives';
import { FileLabel } from "./FileLabel.js";
import { SegmentedChoice } from "./ReviewControls.js";
import { Avatar } from "./ReviewThreads.js";
import { anchorRange, inFileOrder, passesFilter, THREAD_FILTERS } from "./review-threads.js";
import css from './ThreadList.module.css';
function meta(thread, place, t) {
    const replies = thread.comments.length - 1;
    const parts = [];
    if (thread.subject === 'file')
        parts.push(t('thread.fileLevel'));
    else if (place.kind === 'line')
        parts.push(anchorRange(place.side, place));
    else if (thread.original !== null) {
        parts.push(t('thread.originally', { range: anchorRange(thread.side, thread.original) }), t('thread.onCommit', { commit: thread.original.commit.slice(0, 7) }));
    }
    if (replies > 0)
        parts.push(t('thread.replies', { count: replies }));
    return parts.join(' · ');
}
/** Whether the list floats over the files or takes their width, which its narrow-view styles decide. */
function covers(pane) {
    return pane !== null && getComputedStyle(pane).position === 'absolute';
}
/**
 * The first comment as one line of plain text: without raw HTML, strong, strikethrough, and code marks, quote or
 * heading marks, and link targets.
 */
function plainExcerpt(body) {
    return body.replace(/<[^>]*>/g, ' ').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^\s*(?:#{1,6}|>)\s*/gm, '')
        .replace(/\*\*|__|~~|`/g, '').replace(/\s+/g, ' ').trim();
}
function Item({ entry, open, t }) {
    const { thread, place } = entry;
    const first = thread.comments[0];
    return _jsxs("button", { type: "button", className: css.item, "data-forge-thread-item": thread.id, onClick: () => { open(entry); }, children: [_jsx(Avatar, { author: first?.author ?? null, size: 22 }), _jsxs("span", { className: css.itemMain, children: [_jsx("span", { className: css.meta, children: meta(thread, place, t) }), _jsx("span", { className: css.excerpt, children: plainExcerpt(first?.body ?? '') }), _jsxs("span", { className: css.tags, children: [place.kind === 'outdated' && _jsx(Tag, { tone: "warning", children: t('thread.outdatedTag') }), place.kind === 'elsewhere' && _jsx(Tag, { tone: "neutral", children: t('thread.elsewhereTag') }), thread.resolved && _jsx(Tag, { tone: "success", children: t('thread.filter.resolved') }), first?.author?.bot === true && _jsx(Tag, { tone: "outline", children: t('thread.bot') })] })] })] });
}
/**
 * Render the thread list.
 * @param props - threads, their places, the file order, the filter, and the list's actions.
 * @returns the list pane and the scrim behind it where it floats over the files.
 */
export function ThreadList(props) {
    const { entries, files, filter, t } = props;
    const threads = useMemo(() => entries.map(entry => entry.thread), [entries]);
    const counts = useMemo(() => Object.fromEntries(THREAD_FILTERS.map(item => [item,
        threads.filter(thread => passesFilter(thread, item)).length])), [threads]);
    const groups = useMemo(() => {
        const known = new Map(files.map((file, index) => [file.path, { file, index }]));
        const byPath = new Map();
        for (const entry of entries) {
            if (!passesFilter(entry.thread, filter))
                continue;
            const list = byPath.get(entry.thread.path);
            if (list === undefined)
                byPath.set(entry.thread.path, [entry]);
            else
                list.push(entry);
        }
        const position = (path) => known.get(path)?.index ?? files.length;
        return [...byPath].sort(([a], [b]) => position(a) - position(b) || a.localeCompare(b))
            .map(([path, list]) => [path, inFileOrder(list, known.get(path)?.file)]);
    }, [entries, files, filter]);
    const pane = useRef(null);
    useLayoutEffect(() => {
        if (!props.claim)
            return;
        props.claimed();
        if (covers(pane.current))
            pane.current.focus({ preventScroll: true });
    }, [props.claim]);
    const escape = (event) => {
        if (event.key !== 'Escape')
            return;
        event.preventDefault();
        event.stopPropagation();
        props.close();
    };
    const open = (entry) => { props.open(entry, covers(pane.current)); };
    return _jsxs(_Fragment, { children: [_jsx("div", { className: css.scrim, "aria-hidden": "true", onClick: props.close }), _jsxs("aside", { ref: pane, className: css.pane, tabIndex: -1, "aria-label": t('thread.listAria', { count: threads.length }), "data-forge-thread-list": "", onKeyDown: escape, children: [_jsxs("div", { className: css.header, children: [_jsxs("button", { type: "button", className: css.back, onClick: props.close, children: [_jsx(IconChevronLeftOutlineRegular, { size: 14 }), t('thread.back')] }), _jsx("span", { className: css.title, children: t('thread.list') }), _jsx("span", { className: css.total, children: threads.length }), _jsx("span", { className: css.spacer }), _jsx(Tooltip, { label: t('thread.close'), side: "bottom", delayMs: 500, children: _jsx("button", { type: "button", className: css.close, "aria-label": t('thread.close'), onClick: props.close, children: _jsx(IconCloseOutlineRegular, { size: 14 }) }) })] }), _jsx("div", { className: css.filters, children: _jsx(SegmentedChoice, { label: t('thread.filterAria'), value: filter, choose: props.choose, segments: THREAD_FILTERS.map(item => ({ value: item, label: t(`thread.filter.${item}`), count: counts[item], disabledTip: null })) }) }), _jsx("div", { className: css.rows, children: threads.length === 0 ? _jsx("div", { className: css.note, children: t('thread.empty') })
                            : groups.length === 0 ? _jsx("div", { className: css.note, children: t('thread.none') })
                                : groups.map(([path, list]) => _jsxs("section", { className: css.group, "data-forge-thread-group": path, children: [_jsx("h3", { className: css.path, children: _jsx(FileLabel, { path: path }) }), list.map(entry => _jsx(Item, { entry: entry, open: open, t: t }, entry.thread.id))] }, path)) }), _jsxs("div", { className: css.footer, children: [props.truncated && _jsxs(_Fragment, { children: [t('thread.truncated', { count: threads.length }), ' · '] }), _jsxs("button", { type: "button", className: css.link, onClick: () => { props.openLink(props.url); }, children: [_jsx(IconRightUpOutlineRegular, { size: 14 }), t('thread.openAll')] })] })] })] });
}
//# sourceMappingURL=ThreadList.js.map