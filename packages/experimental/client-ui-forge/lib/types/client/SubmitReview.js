import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Centered review submission with a summary, decision, and pending-comment count, and the discarding of a pending review. */
import { useId, useState, useSyncExternalStore } from 'react';
import clsx from 'clsx';
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './SubmitReview.module.css';
import reviewCss from './ReviewComposer.module.css';
/**
 * Submit a review independently of the diff scroll position; comments remain at their code locations. With a pending
 * review on the code host, the review holds its comments, and comment drafts kept in the browser must leave first.
 * @param props - durable queue, current head, the pending review, submission outcome, and modal actions.
 * @returns a portalled modal with keyboard focus ownership.
 */
export function SubmitReview({ queue, url, headSha, pending, events, busy, error, submit, discard, close, check, reconcile, t, }) {
    const state = useSyncExternalStore(queue.subscribe, queue.getSnapshot);
    const [confirming, setConfirming] = useState(false);
    const name = useId();
    const summaryHint = `${name}-summary-hint`;
    const requiresSummary = state.event === 'request-changes';
    const locked = busy || state.uncertain !== null;
    const allowed = (event) => events === null || events.includes(event);
    // A decision kept from another change request stays chosen until the reader picks an allowed one.
    const refused = !allowed(state.event);
    // The host allows only comments, as GitHub does for the author of a pull request.
    const commentOnly = events !== null && events.length === 1 && events[0] === 'comment';
    const count = pending?.comments ?? state.comments.length;
    // Drafts kept in the browser join only a review published without a pending one on the code host.
    const blocked = pending !== null && state.comments.length > 0;
    const stale = pending === null
        && state.comments.some(item => item.source.kind !== 'change' || item.source.url !== url || item.source.headSha !== headSha);
    const empty = (pending === null && state.comments.some(item => item.comment.body.trim() === ''))
        || (requiresSummary && state.body.trim() === '')
        || (state.event === 'comment' && state.body.trim() === '' && count === 0);
    const notice = state.error !== null ? t(state.error === 'load' ? 'review.loadFailed' : 'review.saveFailed')
        : blocked ? t('review.browserDrafts', { count: state.comments.length }) : stale ? t('review.stale') : error;
    return _jsx(Modal, { open: true, onClose: close, title: t('review.submit'), closeLabel: t('review.close'), className: clsx(css.modal), contentClassName: clsx(css.content), footer: _jsxs(_Fragment, { children: [discard !== undefined && _jsx(Button, { variant: "outline", className: clsx(css.discard), disabled: locked || confirming, onClick: () => { setConfirming(true); }, children: t('review.discard') }), _jsx(Button, { variant: "outline", onClick: close, children: t('review.cancel') }), _jsx(Button, { variant: "primary", disabled: locked || confirming || blocked || stale || empty || refused || state.error !== null, onClick: submit, children: t(busy && !confirming ? 'review.submitting' : 'review.submit') })] }), children: _jsxs("div", { className: css.form, children: [_jsx("div", { className: css.count, children: t('review.drafts', { count }) }), discard !== undefined && confirming && _jsxs("div", { className: css.confirm, role: "group", "aria-label": t('review.discard'), children: [_jsx("span", { className: css.confirmText, children: t('review.discardConfirm', { count }) }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => { setConfirming(false); }, children: t('review.cancel') }), _jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: discard, children: t(busy ? 'review.discarding' : 'review.discard') })] }), _jsxs("div", { className: css.summary, children: [_jsx("textarea", { "data-modal-autofocus": true, className: clsx(reviewCss.input, css.input), rows: 4, disabled: locked, value: state.body, "aria-label": t('review.summary'), placeholder: t('review.summary'), required: requiresSummary, "aria-describedby": requiresSummary ? summaryHint : undefined, onChange: (event) => { queue.summarize(event.target.value, state.event); } }), _jsx("div", { id: summaryHint, className: css.hint, role: "status", children: requiresSummary ? t('review.summaryRequired') : '' })] }), _jsx("div", { className: css.decisions, children: ['comment', 'approve', 'request-changes'].map(value => _jsxs("label", { children: [_jsx("input", { type: "radio", name: name, value: value, checked: state.event === value, disabled: locked || !allowed(value), onChange: () => { queue.summarize(state.body, value); } }), t(value === 'comment' ? 'review.commentOnly' : value === 'approve' ? 'review.approve' : 'review.requestChanges')] }, value)) }), commentOnly && _jsx("div", { className: css.hint, children: t('review.decisionsLimited') }), notice !== null && _jsx("div", { className: css.error, role: "alert", children: notice }), state.uncertain !== null && !busy && _jsxs("div", { className: css.reconcile, children: [_jsx(Button, { size: "sm", variant: "outline", onClick: check, children: t('review.recheck') }), _jsx(Button, { size: "sm", variant: "outline", onClick: reconcile, children: t('review.confirmRetry') })] })] }) });
}
//# sourceMappingURL=SubmitReview.js.map