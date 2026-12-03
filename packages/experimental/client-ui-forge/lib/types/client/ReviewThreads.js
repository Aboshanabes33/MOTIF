import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Review threads of a change request inside the changes view: a thread card at its lines or at the top of its file, a
 * resolved thread folded into one row, and the outdated threads of a file in a section after its lines. A card offers
 * the writes the signed-in user may make: a reply, published at once or added to the pending review, resolving or
 * unresolving the thread, and editing or deleting the user's own comments.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Button, IconCheckOutlineRegular, IconChevronDownOutlineRegular, IconEllipsisOutlineRegular, IconRightUpOutlineRegular, MarkdownText, Menu, Tag, Tooltip, } from '@deepseek-ai/dsh-client-ui-primitives';
import { formatAgo } from "./format.js";
import { anchorRange, hunkExcerpt } from "./review-threads.js";
import { SplitAction } from "./ReviewComposer.js";
import { INPUT_QUOTE_COPY, settleQuote } from "./review.js";
import css from './ReviewThreads.module.css';
import composerCss from './ReviewComposer.module.css';
/** The commit a thread was written on, abbreviated, or null for a file thread. */
function writtenOn(thread) {
    return thread.original === null ? null : thread.original.commit.slice(0, 7);
}
/**
 * Build the Markdown chrome copy of comment bodies.
 * @param t - forge panel copy.
 * @returns labels for code fences and footnotes.
 */
export function useMarkdownLabels(t) {
    return useMemo(() => ({
        code: { copyLabel: t('thread.copy'), copiedLabel: t('thread.copied'),
            toolbarLabels: { codeLabel: t('thread.codeBlock'), wrapLabel: t('thread.wrap'), unwrapLabel: t('thread.unwrap') } },
        footnotes: t('thread.footnotes'),
    }), [t]);
}
/**
 * Render an author's avatar, or the first letter of the login when the image is missing or fails.
 * @param props - the comment's author and the avatar size.
 * @returns the round avatar.
 */
export function Avatar({ author, size = 20 }) {
    const [failed, setFailed] = useState(false);
    const login = author?.login ?? '?';
    return _jsx("span", { className: css.avatar, style: { width: size, height: size, fontSize: Math.round(size * 0.45) }, "aria-hidden": "true", children: author?.avatarUrl != null && !failed
            ? _jsx("img", { src: author.avatarUrl, alt: "", width: size, height: size, referrerPolicy: "no-referrer", onError: () => { setFailed(true); } })
            : login.slice(0, 1).toUpperCase() });
}
/** Run one write at a time for a card section, keeping its error until the next attempt. */
function useWriting(t) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const running = useRef(false);
    const run = async (send) => {
        if (running.current)
            return false;
        running.current = true;
        setBusy(true);
        setError(null);
        try {
            const failure = await send();
            setError(failure ?? null);
            return failure === undefined;
        }
        catch (_error) {
            setError(t('thread.writeUnknown'));
            return false;
        }
        finally {
            running.current = false;
            setBusy(false);
        }
    };
    return { busy, error, run };
}
/** A plain-text field with Cancel and the actions that send it, for a reply or a comment edit. */
function TextForm({ label, initial, busy, error, cancel, children }) {
    const [text, setText] = useState(initial);
    return _jsxs("div", { className: css.form, children: [_jsx("textarea", { autoFocus: true, className: composerCss.input, rows: 3, value: text, disabled: busy, "aria-label": label, placeholder: label, onChange: (event) => { setText(event.target.value); } }), error !== null && _jsx("div", { className: composerCss.error, role: "alert", children: error }), _jsxs("div", { className: css.formActions, children: [_jsx(Button, { size: "sm", className: clsx(composerCss.cancel), disabled: busy, onClick: cancel.run, children: cancel.label }), children(text, text.trim() === '')] })] });
}
/**
 * Render the button that ends a card's header row and the menu of the card's less frequent actions.
 * @param props - the menu's accessible name, its items, the handler of a chosen item, and availability.
 * @returns the button and, while open, its menu.
 */
export function CardMenu({ label, items, select, disabled = false }) {
    const [open, setOpen] = useState(false);
    return _jsx(Menu, { open: open && !disabled, portal: true, dense: true, align: "end", autoFocus: true, onClose: () => { setOpen(false); }, items: items, onSelect: (id) => { setOpen(false); select(id); }, anchor: _jsx("span", { className: css.menuAnchor, children: _jsx(Tooltip, { label: label, side: "bottom", delayMs: 500, children: _jsx("button", { type: "button", className: css.icon, disabled: disabled, "aria-label": label, "aria-haspopup": "menu", "aria-expanded": open && !disabled, onClick: () => { setOpen(value => !value); }, children: _jsx(IconEllipsisOutlineRegular, { size: 14 }) }) }) }) });
}
/**
 * Ask before a deletion under the content it deletes, which stays readable above the question.
 * @param props - the question, the deleting answer's label, whether both answers wait, the failure, the answers, and copy.
 * @returns the question with Cancel and the deleting answer.
 */
export function DeleteConfirm({ question, confirmLabel, disabled, error, cancel, confirm, t }) {
    return _jsxs("div", { className: css.confirm, role: "group", "aria-label": question, children: [_jsx("span", { className: css.confirmText, children: question }), _jsx(Button, { size: "sm", disabled: disabled, onClick: cancel, children: t('review.cancel') }), _jsx(Button, { size: "sm", variant: "primary", disabled: disabled, onClick: confirm, children: confirmLabel }), error !== null && _jsx("div", { className: clsx(composerCss.error, css.confirmError), role: "alert", children: error })] });
}
function Comment({ comment, last, actions, labels, now, drafting, t }) {
    const [mode, setMode] = useState('view');
    useEffect(() => {
        drafting(comment.id, mode === 'edit');
        return () => { drafting(comment.id, false); };
    }, [drafting, comment.id, mode]);
    const writing = useWriting(t);
    const writes = actions.writes;
    const login = comment.author?.login ?? null;
    const editable = writes !== null && comment.viewerCanEdit;
    const deletable = writes !== null && comment.viewerCanDelete;
    const menuLabel = t('thread.commentActions', { author: login ?? t('thread.deletedAuthor') });
    const send = async (write) => {
        if (writes !== null && await writing.run(() => writes.write(write)))
            setMode('view');
    };
    return _jsxs("div", { className: css.comment, "data-forge-thread-comment": comment.id, children: [_jsx(Avatar, { author: comment.author }), _jsxs("div", { className: css.commentMain, children: [_jsxs("div", { className: css.commentHeader, children: [_jsx("span", { className: css.login, children: login ?? t('thread.deletedAuthor') }), _jsx(Tooltip, { label: comment.createdAt, side: "bottom", portal: true, delayMs: 500, children: _jsx("span", { className: css.time, children: formatAgo(comment.createdAt, now, t) ?? comment.createdAt }) }), login !== null && login === actions.author && _jsx(Tag, { tone: "outline", children: t('thread.author') }), comment.author?.bot === true && _jsx(Tag, { tone: "outline", children: t('thread.bot') }), comment.pending && _jsx(Tag, { tone: "warning", children: t('review.pending') }), (editable || deletable) && mode === 'view' && _jsxs(_Fragment, { children: [_jsx("span", { className: css.spacer }), _jsx(CardMenu, { label: menuLabel, select: (id) => { setMode(id === 'edit' ? 'edit' : 'delete'); }, items: [...editable ? [{ id: 'edit', label: t('review.edit') }] : [], ...deletable ? [{ id: 'delete', label: t('review.remove') }] : []] })] })] }), mode === 'edit'
                        ? _jsx(TextForm, { label: t('thread.editAria'), initial: comment.body, busy: writing.busy, error: writing.error, cancel: { label: t('review.cancel'), run: () => { setMode('view'); } }, children: (text, blank) => _jsx(Button, { size: "sm", variant: "primary", disabled: writing.busy || blank || text === comment.body, onClick: () => { void send({ kind: 'edit-comment', comment: comment.id, body: text }); }, children: t(writing.busy ? 'thread.saving' : 'thread.save') }) })
                        // Raw HTML renders nothing, as GitHub hides comments and unknown tags, and never enters the DOM.
                        : _jsx("div", { className: css.body, children: _jsx(MarkdownText, { text: comment.body, labels: labels, variant: "body", omitHtml: true }) }), mode === 'delete' && _jsx(DeleteConfirm, { question: t(last ? 'thread.deleteLast' : 'thread.deleteConfirm'), confirmLabel: t(writing.busy ? 'thread.deleting' : 'review.remove'), disabled: writing.busy, error: writing.error, cancel: () => { setMode('view'); }, confirm: () => { void send({ kind: 'delete-comment', comment: comment.id }); }, t: t })] })] });
}
/**
 * The reply field of a thread. Without a pending review it replies at once, and its menu starts one with the reply; with
 * one, it adds the reply to it, since GitHub adds every reply of the user to the pending review.
 */
function Reply({ thread, writes, drafting, t }) {
    const [open, setOpen] = useState(false);
    useEffect(() => {
        drafting('reply', open);
        return () => { drafting('reply', false); };
    }, [drafting, open]);
    const writing = useWriting(t);
    if (!open) {
        return _jsx("button", { type: "button", className: css.replyPrompt, onClick: () => { setOpen(true); }, children: t('thread.replyPlaceholder') });
    }
    const send = async (text, pending) => {
        if (await writing.run(() => writes.write({ kind: 'reply', thread: thread.id, body: text, pending })))
            setOpen(false);
    };
    return _jsx(TextForm, { label: t('thread.replyPlaceholder'), initial: "", busy: writing.busy, error: writing.error, cancel: { label: t('review.cancel'), run: () => { setOpen(false); } }, children: (text, blank) => writes.reviewStarted
            ? _jsx(Button, { size: "sm", variant: "primary", disabled: writing.busy || blank, onClick: () => { void send(text, true); }, children: t(writing.busy ? 'review.publishing' : 'review.queue') })
            : _jsx(SplitAction, { disabled: writing.busy || blank, label: t(writing.busy ? 'review.publishing' : 'thread.reply'), run: () => { void send(text, false); }, menuLabel: t('thread.replyActions'), other: writes.canReview ? t('review.startReview') : undefined, menu: () => { void send(text, true); } }) });
}
/** Resolve or unresolve a thread. */
function Resolution({ thread, writes, t }) {
    const writing = useWriting(t);
    return _jsxs(_Fragment, { children: [_jsx(Button, { size: "sm", disabled: writing.busy, onClick: () => { void writing.run(() => writes.write({ kind: 'resolve', thread: thread.id, resolved: !thread.resolved })); }, children: t(thread.resolved ? 'thread.unresolve' : 'thread.resolve') }), writing.error !== null && _jsx("div", { className: clsx(composerCss.error, css.actionError), role: "alert", children: writing.error })] });
}
/**
 * Render one thread: its place, every comment, its reply field, and its actions. A resolved thread folds into one row
 * until the reader unfolds it or jumps to it.
 * @param props - the thread, where it shows, the shared actions, and copy.
 * @returns the thread card or its folded row.
 */
export function ThreadCard({ thread, place, actions, t }) {
    const [open, setOpen] = useState(false);
    // The jump the reader folded the thread after, which no longer unfolds it.
    const [foldedAt, setFoldedAt] = useState(null);
    const labels = useMarkdownLabels(t);
    const now = Date.now();
    const focused = actions.focused?.id === thread.id && actions.focused.revision !== foldedAt;
    // A thread resolved elsewhere while the reader writes a reply or an edit stays open, so the text is not lost.
    const [drafts, setDrafts] = useState(() => new Set());
    const drafting = useCallback((form, active) => {
        setDrafts((value) => {
            if (value.has(form) === active)
                return value;
            const next = new Set(value);
            if (active)
                next.add(form);
            else
                next.delete(form);
            return next;
        });
    }, []);
    const unfolded = open || !thread.resolved || focused || drafts.size > 0;
    const side = place.kind === 'line' ? place.side : thread.side;
    const original = place.kind === 'outdated' && thread.original !== null ? thread.original : null;
    // The composer names an outdated thread by the lines it was written on, as its label does.
    const range = place.kind === 'line' ? anchorRange(place.side, place) : original !== null ? anchorRange(thread.side, original) : null;
    const commit = writtenOn(thread);
    const first = thread.comments[0];
    const url = first?.url ?? null;
    const writes = actions.writes;
    if (!unfolded) {
        return _jsxs("div", { className: css.folded, "data-forge-thread": thread.id, "data-side": side, children: [_jsx(IconCheckOutlineRegular, { size: 14 }), _jsx("span", { className: css.foldedText, children: t('thread.resolvedRow', { author: first?.author?.login ?? t('thread.deletedAuthor') }) }), _jsx("button", { type: "button", className: css.link, "aria-expanded": false, onClick: () => { setOpen(true); }, children: t('thread.expand') })] });
    }
    const label = original !== null ? t('thread.originally', { range: anchorRange(thread.side, original) }) : range ?? t('thread.fileLevel');
    return _jsxs("section", { className: css.card, "data-forge-thread": thread.id, "data-side": side, "data-resolved": thread.resolved ? '' : undefined, "aria-label": label, tabIndex: -1, children: [_jsxs("div", { className: css.header, children: [_jsxs("span", { className: css.place, children: [label, commit !== null && _jsxs(_Fragment, { children: [" \u00B7 ", t('thread.onCommit', { commit })] })] }), place.kind === 'outdated' && _jsx(Tag, { tone: "warning", children: t('thread.outdatedTag') }), thread.resolved && _jsx(Tag, { tone: "success", children: t('thread.filter.resolved') }), _jsx("span", { className: css.spacer }), thread.resolved && _jsx("button", { type: "button", className: css.link, "aria-expanded": true, onClick: () => {
                            setOpen(false);
                            setFoldedAt(actions.focused?.revision ?? null);
                        }, children: t('thread.collapse') }), original !== null && thread.side === 'R' && _jsx(OriginalFile, { thread: thread, commit: original.commit, actions: actions, t: t })] }), place.kind === 'outdated' && thread.diffHunk !== null && original !== null
                && _jsx(Excerpt, { hunk: thread.diffHunk, side: thread.side, lines: original.endLine - original.startLine + 1 }), _jsx("div", { className: css.comments, children: thread.comments.map(comment => _jsx(Comment, { comment: comment, last: thread.comments.length === 1, actions: actions, labels: labels, now: now, drafting: drafting, t: t }, comment.id)) }), writes !== null && thread.viewerCanReply && _jsx(Reply, { thread: thread, writes: writes, drafting: drafting, t: t }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", onClick: () => { settleQuote(actions.addToInput(thread, range), (accepted) => { if (!accepted)
                            actions.inputFailed(); }); }, children: t((actions.quoteCopy ?? INPUT_QUOTE_COPY).add) }), url !== null && _jsxs(Button, { size: "sm", onClick: () => { actions.openLink(url); }, children: [_jsx(IconRightUpOutlineRegular, { size: 14 }), t('thread.openOnHost')] }), writes !== null && thread.viewerCanResolve && _jsx(Resolution, { thread: thread, writes: writes, t: t })] })] });
}
/** The end of a recorded diff hunk: the lines a thread was written on and a few before them. */
function Excerpt({ hunk, side, lines }) {
    const excerpt = hunkExcerpt(hunk, side, lines);
    return _jsxs("div", { className: css.excerpt, children: [excerpt.header !== null && _jsx("div", { className: clsx(css.excerptLine, css.excerptHeader), children: excerpt.header }), excerpt.lines.map((line, index) => _jsx("div", { className: clsx(css.excerptLine, line.startsWith('+') && css.added, line.startsWith('-') && css.deleted), children: line }, index))] });
}
/**
 * Show the whole file at the commit a thread was written on, with the thread's lines marked, under the thread header.
 * Only a new-side thread offers it: its lines number that commit's file.
 */
function OriginalFile({ thread, commit, actions, t }) {
    const [state, setState] = useState('closed');
    const marked = useRef(null);
    useEffect(() => { marked.current?.scrollIntoView({ block: 'center' }); }, [state]);
    const toggle = () => {
        if (state !== 'closed' && state !== 'loading') {
            setState('closed');
            return;
        }
        setState('loading');
        void actions.readText(commit, thread.path).then((result) => {
            setState(result.ok ? { lines: result.value.split('\n') } : { failed: result.error.message });
        });
    };
    const open = state !== 'closed';
    const range = thread.original;
    return _jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: css.link, "aria-expanded": open, disabled: state === 'loading', onClick: toggle, children: t(open ? 'thread.hideOriginal' : 'thread.viewOriginal') }), open && _jsx("div", { className: css.original, role: "region", "aria-label": t('thread.viewOriginal'), children: state === 'loading' ? _jsx("div", { className: css.originalNote, children: t('thread.originalLoading') })
                    : 'failed' in state ? _jsx("div", { className: css.originalNote, role: "alert", children: t('thread.originalFailed', { message: state.failed }) })
                        : state.lines.map((line, index) => {
                            const number = index + 1;
                            const inside = range !== null && number >= range.startLine && number <= range.endLine;
                            return _jsxs("div", { ref: inside && number === range.startLine ? marked : undefined, className: clsx(css.originalLine, inside && css.marked), children: [_jsx("span", { className: css.originalNumber, children: number }), _jsx("span", { children: line })] }, index);
                        }) })] });
}
/**
 * Render the outdated threads of a file after its lines, as one section the reader can fold.
 * @param props - the threads, the shared actions, and copy.
 * @returns the section, or nothing without outdated threads.
 */
export function OutdatedThreads({ threads, actions, t }) {
    // The section is folded after the jump with this revision, or -1 before any jump, or null while unfolded.
    const [folded, setFolded] = useState(null);
    if (threads.length === 0)
        return null;
    const jump = actions.focused;
    const open = folded === null || (jump !== null && jump.revision !== folded && threads.some(thread => thread.id === jump.id));
    return _jsxs("section", { className: css.outdated, "data-forge-outdated-threads": "", children: [_jsxs("div", { className: css.outdatedHeader, children: [_jsx("span", { children: t('thread.outdatedSection', { count: threads.length }) }), _jsx("span", { className: css.spacer }), _jsxs("button", { type: "button", className: css.link, "aria-expanded": open, onClick: () => { setFolded(open ? jump?.revision ?? -1 : null); }, children: [t(open ? 'thread.collapse' : 'thread.expand'), _jsx(IconChevronDownOutlineRegular, { size: 12, className: clsx(!open && css.turned) })] })] }), open && threads.map(thread => _jsx(ThreadCard, { thread: thread, place: { kind: 'outdated' }, actions: actions, t: t }, thread.id))] });
}
//# sourceMappingURL=ReviewThreads.js.map