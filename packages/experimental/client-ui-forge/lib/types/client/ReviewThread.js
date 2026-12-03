import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Inline comment records and the editing of comment drafts kept in the browser at their captured code location. */
import { useCallback, useState, useSyncExternalStore } from 'react';
import { Button, Tag } from '@deepseek-ai/dsh-client-ui-primitives';
import { CardMenu, DeleteConfirm } from "./ReviewThreads.js";
import { EMPTY_FILE_REVIEW } from "./review-queue.js";
import { INPUT_QUOTE_COPY, reviewRange, settleQuote } from "./review.js";
import css from './ReviewThreads.module.css';
import composerCss from './ReviewComposer.module.css';
const noSubscription = () => () => { };
/**
 * Subscribe only to comments that belong to the displayed file and source.
 * @param actions - review actions and their browser store.
 * @param path - displayed file path.
 * @returns stable file-scoped comments and write availability.
 */
export function useFileReview(actions, path) {
    const read = useCallback(() => actions?.records?.fileComments(path, actions.source) ?? EMPTY_FILE_REVIEW, [actions?.records, actions?.source, path]);
    return useSyncExternalStore(actions?.records?.subscribe ?? noSubscription, read);
}
/**
 * Render a saved comment at its line: its lines and state, the menu of its less frequent actions, its text, and Add to
 * input. A reference or a publication receipt can be removed from the view, which leaves the main input and the code
 * host as they are. A comment draft kept in the browser can be edited, deleted after a confirmation, or moved into the
 * pending review on the code host.
 * @param props - record, edit availability, source actions, and localized copy.
 * @returns one compact inline comment card.
 */
export function ReviewThread({ thread, actions, locked, outdated, t }) {
    const [mode, setMode] = useState('view');
    const [body, setBody] = useState(thread.selection.comment.body);
    const [error, setError] = useState(null);
    const [moving, setMoving] = useState(false);
    const comment = thread.selection.comment;
    // A draft published while its form is open becomes a receipt, which has neither form.
    const editing = mode === 'edit' && thread.kind === 'pending';
    const confirming = mode === 'delete' && thread.kind === 'pending';
    const quoted = editing ? { ...thread.selection, comment: { ...comment, body } } : thread.selection;
    const range = reviewRange(comment);
    const copy = actions.quoteCopy ?? INPUT_QUOTE_COPY;
    const status = thread.kind === 'pending' ? 'review.browserDraft' : thread.kind === 'published' ? 'review.published' : copy.added;
    const save = () => actions.records?.editThread(thread.key, body) === true;
    const queue = actions.queue;
    const waiting = locked || moving;
    /** Add the draft to the pending review on the code host, then delete it from the browser. */
    const move = async (add) => {
        setMoving(true);
        setError(null);
        try {
            const failure = await add(thread.selection);
            if (failure !== undefined)
                setError(failure);
            else if (actions.records?.editThread(thread.key, null) !== true)
                setError(t('review.saveFailed'));
        }
        catch (_error) {
            setError(t('review.unknown'));
        }
        finally {
            setMoving(false);
        }
    };
    const select = (id) => {
        if (id === 'edit') {
            setBody(comment.body);
            setMode('edit');
        }
        else if (id === 'delete')
            setMode('delete');
        else {
            const removed = actions.records?.removeRecord(thread.key) ?? null;
            if (removed === null)
                setError(t('review.saveFailed'));
            else
                actions.onRemoved?.(removed);
        }
    };
    return _jsxs("section", { className: css.card, "data-forge-review-thread": thread.kind, "data-side": comment.side, "aria-label": t('review.range', { range }), children: [_jsxs("div", { className: css.recordHeader, children: [_jsxs("div", { className: css.recordInfo, children: [_jsx("span", { className: css.place, children: range }), _jsx(Tag, { tone: "neutral", children: t(status) }), outdated && _jsx(Tag, { tone: "neutral", children: t('review.outdated') })] }), !confirming && _jsx(CardMenu, { label: t('review.recordActions', { range }), disabled: thread.kind === 'pending' && waiting, select: select, items: thread.kind === 'pending'
                            // A draft being edited keeps Delete, the way out of a draft whose text the reader emptied.
                            ? [...editing ? [] : [{ id: 'edit', label: t('review.edit') }], { id: 'delete', label: t('review.remove') }]
                            : [{ id: 'remove', label: t('review.removeRecord') }] })] }), editing
                ? _jsx("textarea", { autoFocus: true, className: composerCss.input, rows: 3, value: body, disabled: locked, "aria-label": t('review.comment'), onChange: (event) => {
                        setBody(event.target.value);
                        if (actions.records?.editThread(thread.key, event.target.value) === true)
                            setError(null);
                        else
                            setError(t('review.saveFailed'));
                    } })
                : _jsx("div", { className: css.plain, children: comment.body }), confirming && _jsx(DeleteConfirm, { question: t('thread.deleteConfirm'), confirmLabel: t('review.remove'), disabled: waiting, error: error, cancel: () => { setError(null); setMode('view'); }, confirm: () => { if (actions.records?.editThread(thread.key, null) !== true)
                    setError(t('review.saveFailed')); }, t: t }), error !== null && !confirming && _jsx("div", { className: composerCss.error, role: "alert", children: error }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", disabled: quoted.comment.body.trim() === '', onClick: () => {
                            settleQuote(actions.addToInput(quoted), (accepted) => { if (!accepted)
                                setError(t(copy.failed)); });
                        }, children: t(copy.add) }), editing && _jsx(Button, { size: "sm", disabled: waiting || body.trim() === '', onClick: () => {
                            if (save()) {
                                setMode('view');
                                setError(null);
                            }
                            else
                                setError(t('review.saveFailed'));
                        }, children: t('review.done') }), thread.kind === 'pending' && queue !== undefined && mode === 'view' && !outdated && _jsx(Button, { size: "sm", disabled: waiting, onClick: () => { void move(queue); }, children: t(moving ? 'review.publishing' : actions.reviewStarted === true ? 'review.queue' : 'review.startReview') }), thread.kind === 'published' && actions.openLink !== undefined && _jsx(Button, { size: "sm", onClick: () => { actions.openLink?.(thread.url); }, children: t('review.recheck') })] })] });
}
//# sourceMappingURL=ReviewThread.js.map