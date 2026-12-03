import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * One file of the changes view: a sticky header with the path, badges, line
 * counts, and file actions, then its hunks unified or side by side with the
 * unchanged lines between them collapsed into rows that expand them. A section
 * draws and highlights its lines once it comes within reach of the scrollport;
 * it redraws only when its own props change.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { flushSync } from 'react-dom';
import { FileTypeIcon, IconChevronDownOutlineRegular, IconChevronsUpDownOutlineRegular, IconChevronUpOutlineRegular, IconEllipsisOutlineRegular, IconPlusOutlineRegular, Tag, Tooltip, languageForPath, Menu, MenuItemButton, useCodeHighlighter, } from '@deepseek-ai/dsh-client-ui-primitives';
import { drawnLines, EXPAND_STEP, hidesLine, segmentsOf, splitRows, } from "./diff-rows.js";
import { codeSideAt, readCodeSelection } from "./code-selection.js";
import { reviewMatches, selectReviewLines } from "./review.js";
import { ReviewThread, useFileReview } from "./ReviewThread.js";
import { OutdatedThreads, ThreadCard } from "./ReviewThreads.js";
import { ReviewComposer } from "./ReviewComposer.js";
import reviewCss from './ReviewComposer.module.css';
import { FileLabel } from "./FileLabel.js";
import { oldSideLines, runKey, sideRun, useContextHighlight } from "./highlight-context.js";
import css from './ChangesTab.module.css';
/**
 * Render added and deleted line counts, or the binary label for binary content.
 * @param props - the counts and copy.
 * @returns the counts.
 */
export function Counts({ file, t }) {
    if (file.binary)
        return _jsx("span", { children: t('diff.binaryLabel') });
    return (_jsxs("span", { className: css.counts, children: [_jsx("span", { className: css.added, children: `+${file.additions.toLocaleString('en-US')}` }), _jsx("span", { className: css.deleted, children: `−${file.deletions.toLocaleString('en-US')}` })] }));
}
const SIGN = { add: '+', del: '-', context: '' };
/**
 * Highlight one side of a run of rows as one fragment, so tokens spanning lines keep their state. The tokens are kept by
 * the change and the run's lines in `kept`, which the caller replaces with the file or the highlighter.
 */
function sideSpans(run, change, highlighter, kept) {
    if (run === undefined)
        return new Map();
    const key = runKey(change, run);
    const known = kept.get(key);
    if (known !== undefined)
        return known;
    const highlighted = highlighter(run.texts.join('\n'));
    if (highlighted === undefined)
        return undefined;
    // Shiki omits a final empty token row, so a final empty line gets no tokens.
    const spans = new Map(run.texts.map((_text, index) => [run.first + index, highlighted[index] ?? []]));
    kept.set(key, spans);
    return spans;
}
function Code({ text, spans, old, next }) {
    return (_jsx("span", { className: css.text, "data-review-code": "", "data-old-line": old ?? undefined, "data-new-line": next ?? undefined, "data-diff-code": spans === undefined ? undefined : '', children: spans === undefined ? text : spans.map((span, index) => _jsx("span", { style: span.style, children: span.text }, index)) }));
}
/** Whether a side-by-side row repeats an unchanged line or shows a change. */
/** Whether two comments cover the same lines of the same side. */
function sameRange(a, b) {
    return a.side === b.side && a.startLine === b.startLine && a.endLine === b.endLine;
}
/** Whether a selection covers one line of a side. */
function covers(item, side, line) {
    return item.comment.side === side && line >= item.comment.startLine && line <= item.comment.endLine;
}
/** The editor key of a range, such as `R3-4`. */
function rangeKey(item) {
    return `${item.comment.side}${item.comment.startLine}-${item.comment.endLine}`;
}
const NO_ANNOTATIONS = { lines: [], file: [], outdated: [], hidden: 0 };
/** Group the first `limit` annotations of a file by where they show; none show while the limit is unknown. */
function groupAnnotations(file, items, limit) {
    if (items === undefined || items.length === 0 || limit === undefined)
        return NO_ANNOTATIONS;
    const lines = [];
    const whole = [];
    const outdated = [];
    for (const item of items.slice(0, limit)) {
        const { place, digest } = item.annotation;
        if (digest !== undefined && digest !== file.digest)
            outdated.push(item);
        else if (place === 'file')
            whole.push(item);
        else
            lines.push(item);
    }
    return { lines, file: whole, outdated, hidden: Math.max(0, items.length - limit) };
}
/** Whether a line of one side falls in one of the hunks. */
function inHunks(file, hunks, side, line) {
    return hunks.some((index) => {
        const hunk = file.hunks[index];
        /* v8 ignore next -- folded indexes name hunks of the file */
        if (hunk === undefined)
            return false;
        const start = side === 'L' ? hunk.oldStart : hunk.newStart;
        return line >= start && line < start + (side === 'L' ? hunk.oldLines : hunk.newLines);
    });
}
/** One annotation's frame, which holds the content its source's slot entry draws. */
function Annotation({ path, item, handlers }) {
    return _jsx("div", { className: css.annotation, "data-forge-annotation": `${item.source}/${item.annotation.key}`, children: handlers.annotation(path, item) });
}
function pairKind(pair) {
    return pair.left !== null && pair.left.kind === 'context' ? 'context' : 'change';
}
/** The hunks of one file with their collapsed and expanded unchanged lines. */
function Lines({ file, text, open, handlers, split, wrap, review, visible, comments, threads, folded, annotations, t }) {
    const lines = typeof text === 'object' ? text : undefined;
    const columns = split && file.additions > 0 && file.deletions > 0;
    const singleSide = file.status === 'added' ? 'R' : file.status === 'deleted' ? 'L' : null;
    let maximum = Math.max(1, lines?.length ?? 0, (lines?.length ?? 0) + file.deletions - file.additions);
    for (const hunk of file.hunks)
        maximum = Math.max(maximum, hunk.oldStart + hunk.oldLines - 1, hunk.newStart + hunk.newLines - 1);
    const style = { '--forge-number-width': `calc(${Math.max(2, String(maximum).length)}ch + 12px)` };
    const highlighter = useCodeHighlighter(languageForPath(file.path));
    const foldLens = folded === undefined ? '' : folded.lens;
    const [selection, setSelection] = useState(null);
    // Mirrors `selection` for the release of a hover-plus drag, whose listener outlives the render that chose the range.
    const chosen = useRef(null);
    const select = (next) => {
        chosen.current = next;
        setSelection(next);
    };
    // Comments being written, in the order they opened; each keeps the range it opened with while new ranges are chosen.
    const [editors, setEditors] = useState([]);
    const root = useRef(null);
    const origin = useRef(null);
    // `add` is a gutter drag that began on a row's hover plus and opens the editor when the pointer is released.
    const dragging = useRef(null);
    const [selecting, setSelecting] = useState(false);
    const [nativeSide, setNativeSide] = useState(null);
    const nativeSelection = useCallback(() => {
        if (nativeSide === null || root.current === null || review === undefined)
            return;
        const selected = readCodeSelection(root.current, nativeSide);
        if (selected === undefined) {
            chosen.current = null;
            setSelection(null);
            setNativeSide(null);
            return;
        }
        const comment = selectReviewLines(file, selected.side, selected.from, selected.to);
        const previous = chosen.current;
        const next = comment === undefined ? null
            : previous !== null && sameRange(previous.comment, comment) ? previous : { source: review.source, comment };
        chosen.current = next;
        setSelection(next);
    }, [nativeSide, review, file]);
    useEffect(() => {
        if (nativeSide === null)
            return;
        const changed = () => { if (dragging.current === null)
            nativeSelection(); };
        document.addEventListener('selectionchange', changed);
        return () => { document.removeEventListener('selectionchange', changed); };
    }, [nativeSide, nativeSelection]);
    /** Open an editor for a range, or focus the one already open for it, and clear the selection for the next range. */
    const compose = (target) => {
        const open = root.current?.querySelector(`[data-forge-comment="${rangeKey(target)}"] textarea`) ?? null;
        if (open !== null)
            open.focus();
        else
            setEditors(list => [...list, target]);
        const native = window.getSelection();
        if (root.current?.contains(native?.anchorNode ?? null) === true)
            native?.removeAllRanges();
        select(null);
        setNativeSide(null);
        origin.current = null;
    };
    useEffect(() => {
        if (nativeSide === null)
            return;
        const copy = (event) => {
            if (root.current === null || event.clipboardData === null
                || (event.target instanceof Element && event.target.closest('input, textarea, [contenteditable="true"]') !== null))
                return;
            const selected = readCodeSelection(root.current, nativeSide);
            if (selected === undefined)
                return;
            event.preventDefault();
            event.clipboardData.setData('text/plain', selected.text);
        };
        document.addEventListener('copy', copy);
        return () => { document.removeEventListener('copy', copy); };
    }, [nativeSide]);
    useEffect(() => {
        if (!selecting)
            return;
        const finish = (event) => {
            if (dragging.current === 'text')
                nativeSelection();
            const release = dragging.current === 'add' && event.type === 'pointerup' ? chosen.current : null;
            dragging.current = null;
            setSelecting(false);
            if (release !== null)
                compose(release);
        };
        window.addEventListener('pointerup', finish);
        window.addEventListener('pointercancel', finish);
        return () => {
            window.removeEventListener('pointerup', finish);
            window.removeEventListener('pointercancel', finish);
        };
    }, [selecting, nativeSelection]);
    // A hunk that holds an open comment form or a comment saved in this browser stays drawn: folding it would move the form,
    // which loses its text, and show the saved comment as written on lines the diff no longer has.
    const foldHunks = useMemo(() => {
        if (folded === undefined)
            return undefined;
        const holds = (index) => editors.some(item => inHunks(file, [index], item.comment.side, item.comment.endLine))
            || (review !== undefined && comments.threads.some(thread => reviewMatches(thread.selection, review.source, file)
                && inHunks(file, [index], thread.selection.comment.side, thread.selection.comment.endLine)));
        return new Set([...folded.hunks].filter(index => !holds(index)));
    }, [folded, editors, review, comments.threads, file]);
    // Runs whose lines stay the same keep their tokens when the file's text arrives or another gap expands.
    const kept = useMemo(() => new Map(), [file, highlighter]);
    const prepared = useMemo(() => segmentsOf(file, lines, open, foldHunks).map((segment) => {
        if (segment.kind !== 'rows')
            return segment;
        const oldRun = sideRun(segment.rows, 'old');
        const newRun = sideRun(segment.rows, 'new');
        return {
            ...segment, oldRun, newRun,
            old: sideSpans(oldRun, file.digest, highlighter, kept), new: sideSpans(newRun, file.digest, highlighter, kept),
        };
    }), [file, lines, open, foldHunks, highlighter, kept]);
    // Rows drawn after collapsed lines take the colors of the lines before them once the whole file is known, after they draw.
    const runs = useMemo(() => prepared.flatMap(segment => segment.kind !== 'rows' ? []
        : [segment.oldRun, segment.newRun].filter((run) => run !== undefined)), [prepared]);
    const sides = useMemo(() => lines === undefined ? undefined
        : { new: lines, old: oldSideLines(lines, file.hunks) }, [lines, file.hunks]);
    const corrected = useContextHighlight(runs, sides, file.digest, highlighter, root, selecting);
    const spansOf = (spans, run) => run === undefined ? spans
        : corrected.get(runKey(file.digest, run)) ?? spans;
    const collapsed = prepared.some(segment => segment.kind === 'gap');
    const grammar = languageForPath(file.path) !== undefined;
    useEffect(() => {
        if (text === undefined && collapsed && grammar)
            handlers.readContext(file);
    }, [text, collapsed, grammar, file, handlers]);
    // Returns whether the range was accepted; a range across hunks or outside them keeps the previous selection.
    const choose = (side, line, extend) => {
        /* v8 ignore next -- the line buttons and hover pluses that choose a range draw only with review actions */
        if (review === undefined)
            return false;
        const from = extend && origin.current?.side === side ? origin.current.line : line;
        const comment = selectReviewLines(file, side, from, line);
        if (comment === undefined)
            return false;
        if (!extend || origin.current?.side !== side)
            origin.current = { side, line };
        select({ source: review.source, comment });
        return true;
    };
    // A drag that began on a hover plus extends through every row with a line on its starting side, wherever the pointer crosses that row.
    const extendAdd = (buttons, old, next) => {
        const from = origin.current;
        if (dragging.current !== 'add' || buttons !== 1 || from === null)
            return;
        const line = from.side === 'L' ? old : next;
        if (line !== null)
            choose(from.side, line, true);
    };
    const selected = (side, line) => line !== null && selection !== null && covers(selection, side, line);
    // The browser paints a native text range itself; a gutter range and every open editor's range take the highlight.
    const marked = (side, line) => line !== null
        && ((selected(side, line) && nativeSide === null) || editors.some(item => covers(item, side, line)));
    // `hover` adds the mouse shortcut: a plus shown while a hovering pointer is over this side of the row.
    const number = (side, line, hover) => {
        if (line === null || review === undefined || !file.hunks.some((hunk) => {
            const start = side === 'L' ? hunk.oldStart : hunk.newStart;
            return line >= start && line < start + (side === 'L' ? hunk.oldLines : hunk.newLines);
        })) {
            return _jsx("span", { className: css.number, children: line ?? '' });
        }
        const plus = !selecting && selection !== null && selection.comment.side === side && selection.comment.endLine === line
            ? selection : null;
        return _jsxs("span", { className: clsx(css.number, reviewCss.gutter), "data-review-side": side, onPointerEnter: (event) => { if (dragging.current === 'gutter' && origin.current?.side === side && event.buttons === 1)
                choose(side, line, true); }, children: [_jsx("button", { type: "button", className: reviewCss.line, "aria-label": t('review.selectLine', { line: `${side}${line}` }), "aria-pressed": selected(side, line), onPointerDown: (event) => {
                        if (event.button !== 0)
                            return;
                        event.preventDefault();
                        window.getSelection()?.removeAllRanges();
                        setNativeSide(null);
                        dragging.current = 'gutter';
                        setSelecting(true);
                        choose(side, line, event.shiftKey);
                    }, onClick: (event) => {
                        if (event.detail !== 0)
                            return;
                        window.getSelection()?.removeAllRanges();
                        setNativeSide(null);
                        choose(side, line, event.shiftKey);
                    }, children: line }), plus !== null && (_jsx(Tooltip, { label: t('review.addComment'), portal: true, delayMs: 500, children: _jsx("button", { type: "button", className: reviewCss.add, "aria-label": t('review.addComment'), onPointerDown: (event) => { event.preventDefault(); }, onClick: () => { compose(plus); }, children: _jsx(IconPlusOutlineRegular, { size: 14 }) }) })), hover && plus === null && (_jsx("span", { className: reviewCss.hoverAdd, "aria-hidden": "true", "data-review-add": `${side}${line}`, onPointerDown: (event) => {
                        if (event.button !== 0)
                            return;
                        event.preventDefault();
                        // A refused range keeps the previous selection, which the release must not open.
                        if (!choose(side, line, event.shiftKey))
                            return;
                        window.getSelection()?.removeAllRanges();
                        setNativeSide(null);
                        dragging.current = 'add';
                        setSelecting(true);
                    }, children: _jsx(IconPlusOutlineRegular, { size: 14 }) }))] });
    };
    const cell = (value, spans, side) => value === null
        ? _jsx("span", { className: clsx(css.cell, css.empty), "data-diff-side": side })
        : _jsxs("span", { className: clsx(css.cell, css[value.kind], marked(side, value.no) && reviewCss.selected), "data-diff-side": side, children: [number(side, value.no, true), _jsx(Code, { text: value.text, spans: spans?.get(value.no), old: side === 'L' ? value.no : null, next: side === 'R' ? value.no : null })] });
    const endsAt = (old, next) => selection !== null
        && (selection.comment.side === 'L' ? old : next) === selection.comment.endLine;
    const rows = [];
    const unplacedEditors = new Set(editors);
    const remaining = new Set(comments.threads);
    // A host thread follows the row of its last line, or the collapsed unchanged lines that hold it.
    const unplaced = new Set(threads === undefined ? [] : threads.lines.map(item => ({ ...item, actions: threads.actions })));
    const threadCard = (item) => _jsx(ThreadCard, { thread: item.thread, place: item.place, actions: item.actions, t: t }, `thread-${item.thread.id}`);
    // Plugin annotations follow the host threads on the row of their last line, or the collapsed or folded lines that hold it.
    const unplacedNotes = new Set(annotations);
    const annotationOf = (item) => _jsx(Annotation, { path: file.path, item: item, handlers: handlers }, `annotation-${item.source}-${item.annotation.key}`);
    const lastLine = (item) => {
        const place = item.annotation.place;
        /* v8 ignore next -- only line annotations reach the lines */
        if (place === 'file')
            return { side: 'R', line: 0 };
        return { side: place.side, line: place.endLine };
    };
    // The editors, the saved comments, then the host threads whose ranges end on this side's line.
    const commentsAt = (side, line) => {
        const nodes = [];
        if (line === null)
            return nodes;
        if (review !== undefined) {
            for (const item of unplacedEditors) {
                if (item.comment.side !== side || item.comment.endLine !== line)
                    continue;
                nodes.push(editorOf(item, review));
                unplacedEditors.delete(item);
            }
            for (const thread of remaining) {
                const comment = thread.selection.comment;
                if (comment.side !== side || comment.endLine !== line || !reviewMatches(thread.selection, review.source, file))
                    continue;
                nodes.push(_jsx(ReviewThread, { thread: thread, actions: review, locked: comments.locked, outdated: false, t: t }, `record-${thread.key}`));
                remaining.delete(thread);
            }
        }
        for (const item of unplaced) {
            if (item.place.side !== side || item.place.endLine !== line)
                continue;
            nodes.push(threadCard(item));
            unplaced.delete(item);
        }
        for (const item of unplacedNotes) {
            const at = lastLine(item);
            if (at.side !== side || at.line !== line)
                continue;
            nodes.push(annotationOf(item));
            unplacedNotes.delete(item);
        }
        return nodes;
    };
    const editorOf = (item, actions) => _jsx(ReviewComposer, { selection: item, visible: visible, actions: actions, close: () => { setEditors(list => list.filter(open => !sameRange(open.comment, item.comment))); }, t: t }, `comment-${rangeKey(item)}`);
    // Side by side, a row's comments sit in a row of two cells under its columns, each continuing its line's background.
    const notes = (key, pair) => {
        const left = commentsAt('L', pair.left?.no ?? null);
        const right = commentsAt('R', pair.right?.no ?? null);
        if (left.length === 0 && right.length === 0)
            return;
        const side = (value, nodes) => (_jsxs("div", { className: clsx(css.noteCell, css[value?.kind ?? 'empty']), children: [_jsx("span", { className: css.number }), _jsx("div", { className: css.noteStack, "data-forge-comments": "", children: nodes })] }));
        rows.push(_jsxs("div", { className: css.notes, "data-forge-notes": "", children: [side(pair.left, left), side(pair.right, right)] }, key));
    };
    // A gap of at most one step shows wholly on one click; a longer one shows a step down from the hunk above it or up
    // from the hunk below it. The unknown lines after the last hunk show their first step once read.
    const gapRow = (segment) => {
        const loading = text === 'loading';
        const label = segment.count === null ? t('diff.unchangedRest') : t('diff.unchanged', { count: segment.count.toLocaleString('en-US') });
        if (segment.count === null || segment.count <= EXPAND_STEP) {
            return _jsxs("button", { type: "button", className: css.gap, disabled: loading, "data-forge-diff-gap": segment.index, onClick: () => { handlers.expand(file, segment.index, segment.count === null ? 'down' : 'all'); }, children: [_jsx(IconChevronsUpDownOutlineRegular, { size: 12 }), label] }, `gap-${segment.index}`);
        }
        const step = (expansion) => {
            const name = t(expansion === 'down' ? 'diff.expandDown' : 'diff.expandUp', { count: String(EXPAND_STEP) });
            return _jsx(Tooltip, { label: name, side: "bottom", children: _jsx("button", { type: "button", className: css.gapStep, "aria-label": name, disabled: loading, "data-forge-gap-step": expansion, onClick: () => { handlers.expand(file, segment.index, expansion); }, children: expansion === 'down' ? _jsx(IconChevronDownOutlineRegular, { size: 12 }) : _jsx(IconChevronUpOutlineRegular, { size: 12 }) }) }, expansion);
        };
        return _jsxs("div", { className: css.gapSteps, role: "group", "aria-label": label, "data-forge-diff-gap": segment.index, children: [segment.edge !== 'leading' && step('down'), segment.edge !== 'trailing' && step('up'), _jsx("span", { children: label })] }, `gap-${segment.index}`);
    };
    for (const [at, segment] of prepared.entries()) {
        const oldSpans = segment.kind === 'rows' ? spansOf(segment.old, segment.oldRun) : undefined;
        const newSpans = segment.kind === 'rows' ? spansOf(segment.new, segment.newRun) : undefined;
        if (segment.kind === 'gap') {
            rows.push(gapRow(segment));
            for (const item of unplaced) {
                if (!hidesLine(segment, item.place.side, item.place.endLine))
                    continue;
                rows.push(threadCard(item));
                unplaced.delete(item);
            }
            for (const item of unplacedNotes) {
                const at = lastLine(item);
                if (!hidesLine(segment, at.side, at.line))
                    continue;
                rows.push(annotationOf(item));
                unplacedNotes.delete(item);
            }
        }
        else if (segment.kind === 'folded') {
            rows.push(_jsxs("button", { type: "button", className: clsx(css.gap, css.lensFold), "data-forge-lens-fold": segment.hunks.join(','), onClick: () => { handlers.unfold(file.path); }, children: [_jsx(IconChevronsUpDownOutlineRegular, { size: 12 }), _jsx("span", { className: css.lensFoldText, children: t('filterLens.folded', { count: String(segment.hunks.length), lens: foldLens }) }), _jsx("span", { className: css.lensFoldAction, children: t('filterLens.unfold') })] }, `folded-${segment.hunks.join(',')}`));
            for (const item of unplaced) {
                if (!inHunks(file, segment.hunks, item.place.side, item.place.endLine))
                    continue;
                rows.push(threadCard(item));
                unplaced.delete(item);
            }
            for (const item of unplacedNotes) {
                const place = lastLine(item);
                if (!inHunks(file, segment.hunks, place.side, place.line))
                    continue;
                rows.push(annotationOf(item));
                unplacedNotes.delete(item);
            }
        }
        else if (columns) {
            for (const [index, pair] of splitRows(segment.rows).entries()) {
                rows.push(_jsxs("div", { className: css.pair, "data-diff-pair": pairKind(pair), onPointerEnter: (event) => { extendAdd(event.buttons, pair.left?.no ?? null, pair.right?.no ?? null); }, children: [cell(pair.left, oldSpans, 'L'), cell(pair.right, newSpans, 'R')] }, `${at}-${index}`));
                notes(`notes-${at}-${index}`, pair);
            }
        }
        else {
            for (const [index, row] of segment.rows.entries()) {
                // Both numbers place their plus in the sign column, so a row showing the labeled plus offers no hover plus.
                const labeled = !selecting && endsAt(row.old, row.new);
                rows.push(_jsxs("div", { className: clsx(css.line, css[row.kind], (marked('L', row.old) || marked('R', row.new)) && reviewCss.selected), "data-diff-line": row.kind, onPointerEnter: (event) => { extendAdd(event.buttons, row.old, row.new); }, children: [singleSide !== 'R' && number('L', row.old, row.kind === 'del' && !labeled), singleSide !== 'L' && number('R', row.new, row.kind !== 'del' && !labeled), _jsx("span", { className: css.sign, children: SIGN[row.kind] }), _jsx(Code, { text: row.text, old: row.old, next: row.new, spans: row.kind === 'del' ? oldSpans?.get(row.old) : newSpans?.get(row.new) })] }, `${at}-${index}`));
                rows.push(...commentsAt('L', row.old), ...commentsAt('R', row.new));
            }
        }
    }
    if (review !== undefined) {
        // An editor whose last line no longer draws, after a refresh or a narrower choice of commits, follows the lines.
        for (const item of unplacedEditors)
            rows.push(editorOf(item, review));
        for (const thread of remaining) {
            rows.push(_jsx(ReviewThread, { thread: thread, actions: review, locked: comments.locked, outdated: true, t: t }, `record-${thread.key}`));
        }
    }
    for (const item of unplaced)
        rows.push(threadCard(item));
    for (const item of unplacedNotes)
        rows.push(annotationOf(item));
    return _jsx("div", { ref: root, className: css.code, style: style, "data-single-side": singleSide ?? undefined, "data-split": columns ? '' : undefined, "data-wrap": wrap ? '' : undefined, "data-review": review === undefined ? undefined : '', "data-native-side": nativeSide ?? undefined, onPointerDownCapture: (event) => {
            if (event.button !== 0 || !(event.target instanceof Node))
                return;
            const side = codeSideAt(event.currentTarget, event.target);
            if (side === undefined)
                return;
            if (!event.shiftKey || nativeSide !== side)
                window.getSelection()?.removeAllRanges();
            dragging.current = 'text';
            // The chosen column must allow selection before the browser starts its native text range.
            flushSync(() => {
                setNativeSide(side);
                select(null);
                setSelecting(true);
            });
        }, children: rows });
}
/** Whether a file's body draws its hunks line by line rather than a note or a collapsed strip. */
function drawsLines(file, large, revealed) {
    return !file.binary && !file.oversized && file.hunks.length > 0 && (!large || revealed);
}
/** The file's lines or the note that replaces them, with its saved comments; host threads on lines follow when no lines show. */
function Content(props) {
    const { file, large, revealed, handlers, review, threads, notes, t } = props;
    const comments = useFileReview(review, file.path);
    const records = review === undefined ? null : comments.threads.map(thread => _jsx(ReviewThread, { thread: thread, actions: review, locked: comments.locked, outdated: !reviewMatches(thread.selection, review.source, file), t: t }, thread.key));
    const lineThreads = _jsxs(_Fragment, { children: [threads?.lines.map(item => _jsx(ThreadCard, { thread: item.thread, place: item.place, actions: threads.actions, t: t }, item.thread.id)), notes.lines.map(item => _jsx(Annotation, { path: file.path, item: item, handlers: handlers }, `${item.source}-${item.annotation.key}`))] });
    if (file.binary)
        return _jsxs(_Fragment, { children: [_jsx("p", { className: css.fileNote, children: t('diff.binary') }), records, lineThreads] });
    if (file.oversized)
        return _jsxs(_Fragment, { children: [_jsx("p", { className: css.fileNote, children: t('diff.fileTooLarge') }), records, lineThreads] });
    if (file.hunks.length === 0)
        return _jsxs(_Fragment, { children: [records, lineThreads] });
    if (large && !revealed) {
        // A large file starts as one collapsed strip, drawn and opened like the collapsed unchanged lines.
        return (_jsxs(_Fragment, { children: [_jsxs("button", { type: "button", className: css.gap, onClick: () => { handlers.reveal(file.path); }, children: [_jsx(IconChevronsUpDownOutlineRegular, { size: 12 }), t('diff.largeCollapsed', { count: (file.additions + file.deletions).toLocaleString('en-US') })] }), records, lineThreads] }));
    }
    return _jsx(Lines, { ...props, comments: comments, annotations: notes.lines });
}
/** Host threads on the whole file, the lines, then the host threads that later commits made outdated. */
function Body(props) {
    const { file, threads, handlers, t } = props;
    const notes = groupAnnotations(file, props.annotations, props.annotationLimit);
    const frame = (item) => _jsx(Annotation, { path: file.path, item: item, handlers: handlers }, `${item.source}-${item.annotation.key}`);
    return _jsxs(_Fragment, { children: [threads?.file.map(thread => _jsx(ThreadCard, { thread: thread, place: { kind: 'file' }, actions: threads.actions, t: t }, thread.id)), notes.file.map(frame), _jsx(Content, { ...props, notes: notes }), threads !== undefined && _jsx(OutdatedThreads, { threads: threads.outdated, actions: threads.actions, t: t }), notes.outdated.length > 0 && (_jsxs("div", { className: css.outdatedAnnotations, "data-forge-outdated-annotations": "", children: [_jsx("div", { className: css.outdatedAnnotationsTitle, children: t('annotation.outdated', { count: String(notes.outdated.length) }) }), notes.outdated.map(frame)] })), notes.hidden > 0 && _jsx("p", { className: css.fileNote, "data-forge-hidden-annotations": "", children: t('annotation.hidden', { count: String(notes.hidden) }) })] });
}
/** File actions live only while their owning tab is visible. */
function FileMenu({ name, file, handlers, t }) {
    const [menuOpen, setMenuOpen] = useState(false);
    return (_jsxs(Menu, { open: menuOpen, portal: true, align: "end", dense: true, autoFocus: true, onClose: () => { setMenuOpen(false); }, anchor: (_jsx("button", { type: "button", className: css.tool, "aria-haspopup": "menu", "aria-expanded": menuOpen, "aria-label": t('diff.moreActions', { name }), onClick: () => { setMenuOpen(value => !value); }, children: _jsx(IconEllipsisOutlineRegular, {}) })), children: [handlers.actions(file).map(action => (_jsx(MenuItemButton, { onSelect: () => {
                    setMenuOpen(false);
                    action.run();
                }, children: t(action.label) }, action.label))), menuOpen && _jsx("div", { className: css.menuPlugins, children: handlers.fileMenu(file, () => { setMenuOpen(false); }) })] }));
}
/**
 * Render one file of a diff. Until the section first comes within reach of the scrollport or a thread jump targets it,
 * an expanded file that draws lines shows a box of about their height instead.
 * @param props - the file, its section and gap state, layout choices, shared actions, and copy.
 * @returns the file section.
 */
function DiffFileSection(props) {
    const { file, expanded, large, revealed, badge, tooltip, viewed, viewedNote, viewedDisabled, threads, handlers, t } = props;
    const name = file.path.slice(file.path.lastIndexOf('/') + 1);
    const element = useRef(null);
    const [reached, setReached] = useState(false);
    // A thread jump draws the section for good, so it does not fall back to the box once the jump ends.
    if (props.drawNow === true && !reached)
        setReached(true);
    const waiting = expanded && !reached && props.drawNow !== true && drawsLines(file, large, revealed);
    useEffect(() => {
        /* v8 ignore next -- React attaches the section before it runs effects */
        if (!waiting || element.current === null)
            return;
        return handlers.reach.observe(element.current, () => { setReached(true); });
    }, [waiting, handlers.reach]);
    const sectionRef = useCallback((node) => {
        element.current = node;
        handlers.section(file.path, node);
    }, [handlers, file.path]);
    const placeholder = { '--forge-rows': drawnLines(file) };
    return (_jsxs("section", { ref: sectionRef, className: css.file, "data-forge-diff-file": file.path, "data-expanded": expanded ? '' : undefined, "data-viewed": viewed, children: [_jsxs("div", { className: css.fileHeader, children: [_jsx("button", { type: "button", className: css.fileToggle, "aria-expanded": expanded, "aria-label": t(expanded ? 'change.collapse' : 'change.expand', { name }), onClick: () => { handlers.toggle(file); }, children: _jsx(IconChevronDownOutlineRegular, { size: 14, className: css.chevron }) }), _jsxs("span", { className: css.fileTitle, children: [_jsx(FileTypeIcon, { path: file.path, size: 16, className: css.fileIcon }), _jsx("span", { className: css.filePath, children: _jsx(FileLabel, { path: file.path, tooltip: tooltip }) }), viewed === 'changed' && (_jsx(Tag, { tone: "warning", className: css.changedTag, children: _jsx("span", { className: css.changedText, children: t('viewed.changed') }) })), threads !== undefined && threads.unresolved > 0 && (_jsx(Tooltip, { label: t('thread.next'), side: "bottom", delayMs: 500, children: _jsxs("button", { type: "button", className: css.threadCount, "aria-label": t('thread.unresolvedAria', { name, count: threads.unresolved }), onClick: () => { handlers.nextThread(file.path); }, children: [_jsx("span", { className: css.threadCountText, children: t('thread.unresolvedCount', { count: threads.unresolved }) }), _jsx("span", { className: css.threadCountNumber, children: threads.unresolved })] }) })), _jsx("span", { className: css.fileSpacer, "data-forge-path-spacer": "" }), badge !== '' && _jsx("span", { className: css.badge, children: badge })] }), !file.binary && _jsx(Counts, { file: file, t: t }), _jsx(Tooltip, { label: viewedNote, side: "bottom", align: "end", portal: true, delayMs: 500, children: _jsxs("label", { className: css.viewed, "data-disabled": viewedDisabled ? '' : undefined, children: [_jsx("input", { type: "checkbox", checked: viewed === 'viewed', "aria-label": t('viewed.aria', { name }), disabled: viewedDisabled, onChange: (event) => { handlers.view(file, event.target.checked); } }), _jsx("span", { className: css.viewedLabel, "aria-hidden": "true", children: t('viewed.label') })] }) }), props.visible && _jsx(FileMenu, { name: name, file: file, handlers: handlers, t: t })] }), expanded && (waiting ? _jsx("div", { className: css.unreached, style: placeholder, "data-forge-diff-unreached": "" }) : _jsx(Body, { ...props }))] }));
}
/** One file of a diff, redrawn only when its props change. */
export const DiffFile = memo(DiffFileSection);
//# sourceMappingURL=DiffFile.js.map