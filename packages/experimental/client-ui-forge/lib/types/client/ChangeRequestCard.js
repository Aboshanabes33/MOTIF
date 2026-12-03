import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * One change request as a compact card of the Session panel: one line with
 * the state glyph, the title, the number, and the checks outcome, which opens
 * the changes view, and, while expanded, one row per fact (checks, review,
 * merge state, the changed lines, which open its changes too, and the linked
 * issues) above the merge action. Opening on the host, copying, viewing
 * changes, marking a draft ready, and removing live in the card's actions
 * menu, which shows on hover or focus as on the panel's other rows.
 */
import { useId, useState } from 'react';
import clsx from 'clsx';
import { Button, HoverCard, IconCheckCircleOutlineRegular, IconChevronDownOutlineRegular, IconCloseOutlineRegular, IconCopyOutlineRegular, IconEllipsisOutlineRegular, IconFilesDiffOutlineRegular, IconRightUpOutlineRegular, IconTriangleRightFillRegular, Menu, MenuItemButton, StateDot, Tooltip, } from '@deepseek-ai/dsh-client-ui-primitives';
import { ChecksRow, IssuesRow, MergeRow, ReviewRow, RowParts, ThreadGlyph } from "./ChangeRequestOverview.js";
import { formatAgo } from "./format.js";
import { ChangeRequestGlyph, CheckGlyph } from "./glyphs.js";
import { ciSummary, flagOf, numberOf, TONE_LABEL, toneOf } from "./status.js";
import css from './Forge.module.css';
const REVIEW = {
    'approved': 'change.review.approved',
    'changes-requested': 'change.review.changesRequested',
    'review-required': 'change.review.required',
    'none': 'change.review.none',
};
const FAILURE = {
    'not-found': 'change.failure.notFound',
    'unauthenticated': 'change.failure.unauthenticated',
    'rate-limited': 'change.failure.rateLimited',
    'too-large': 'change.failure.unavailable',
    'stale': 'change.failure.unavailable',
    'unsupported': 'change.failure.unavailable',
    'unavailable': 'change.failure.unavailable',
};
const ROLLUP = {
    none: 'neutral',
    pending: 'pending',
    success: 'success',
    failure: 'failure',
};
/** The unresolved thread count, with `+` when the provider counted only some threads. */
function threadCount(snapshot, locale) {
    const count = snapshot.unresolvedThreads.toLocaleString(locale);
    return snapshot.threadsTruncated ? `${count}+` : count;
}
function failureOf(entry) {
    return entry.update !== null && 'failure' in entry.update ? entry.update.failure : undefined;
}
function DiffSize({ snapshot, locale }) {
    return (_jsxs("span", { className: css.diff, children: [_jsx("span", { className: css.added, children: `+${snapshot.additions.toLocaleString(locale)}` }), _jsx("span", { className: css.deleted, children: `−${snapshot.deletions.toLocaleString(locale)}` })] }));
}
/**
 * Render the changed lines with the unresolved review thread count, as a row that opens the changes view when the
 * provider serves the change request.
 * @param props - the change request, its snapshot, how the row names it, the actions, the number locale, and copy.
 * @returns the row.
 */
export function ChangesRow({ entry, snapshot, name, actions, locale, t }) {
    const { viewChanges } = actions;
    const described = useId();
    const threads = snapshot.unresolvedThreads > 0 || snapshot.threadsTruncated ? threadCount(snapshot, locale) : undefined;
    const threadsText = threads === undefined ? undefined : t('change.threads', { count: threads });
    const trailing = threadsText === undefined ? undefined : (_jsx(Tooltip, { label: threadsText, side: "top", delayMs: 500, children: _jsxs("span", { className: css.threads, "data-forge-threads": threads, "aria-hidden": "true", children: [_jsx(ThreadGlyph, { size: 14 }), threads] }) }));
    const opens = viewChanges !== undefined && entry.ref !== null;
    // The count shows only a number, so the threads are named in full for assistive technology.
    const parts = (_jsxs(_Fragment, { children: [_jsx(RowParts, { label: t('change.row.changes'), icon: _jsx(IconFilesDiffOutlineRegular, { size: 16 }), value: _jsx(DiffSize, { snapshot: snapshot, locale: locale }), trailing: trailing, opens: opens }), threadsText !== undefined && _jsx("span", { id: described, className: css.visuallyHidden, children: threadsText })] }));
    if (!opens)
        return _jsx("div", { className: css.row, children: parts });
    return (_jsx("button", { type: "button", className: clsx(css.row, css.rowButton), "aria-label": t('change.viewChangesAria', {
            name,
            added: snapshot.additions.toLocaleString(locale),
            deleted: snapshot.deletions.toLocaleString(locale),
        }), "aria-describedby": threadsText === undefined ? undefined : described, onClick: () => { viewChanges(entry); }, children: parts }));
}
/** The merged or closed fact with its time, such as 已合并到 main · 2 小时前. */
function finished(snapshot, now, t) {
    const state = snapshot.state === 'merged' ? t('change.mergedTo', { base: snapshot.baseBranch }) : t('change.state.closed');
    const ago = snapshot.closedAt === null ? undefined : formatAgo(snapshot.closedAt, now, t);
    return ago === undefined ? state : t('time.finished', { state, time: ago });
}
/**
 * The checks outcome after the number: a spinner before the first read, the combined outcome of an open change
 * request that has checks, and nothing for a finished one, whose glyph already says how it ended.
 */
function Mark({ snapshot }) {
    if (snapshot === null)
        return _jsx(StateDot, { state: "ongoing", size: 12 });
    if (snapshot.state !== 'open')
        return null;
    const ci = ciSummary(snapshot);
    if (ci.kind === 'none')
        return null;
    return _jsx(CheckGlyph, { state: ci.kind === 'cancelled' ? 'cancelled' : ROLLUP[snapshot.checksRollup], size: 12 });
}
/**
 * The status in words: the checks and the most urgent flag of an open change request, or the merge or close time.
 * The card's line shows it as glyphs, so assistive technology and the hover card read it here.
 * @param snapshot - change request status.
 * @param now - current epoch milliseconds for the relative time.
 * @param t - copy.
 * @returns the status text.
 */
function statusText(snapshot, now, t) {
    if (snapshot.state !== 'open')
        return finished(snapshot, now, t);
    const ci = ciSummary(snapshot);
    const checks = ci.kind === 'failed'
        ? ci.count > 0 ? t('change.ci.failed', { count: ci.count }) : t('change.ci.failedUnlisted')
        : ci.kind === 'cancelled' ? t('change.ci.cancelled', { count: ci.count }) : t(`change.ci.${ci.kind}`);
    const flag = flagOf(snapshot);
    return flag === undefined ? checks : `${checks} · ${t(`change.flag.${flag}`)}`;
}
/** The state dot of the hover card: red for what needs the user, and a spinner while the checks run. */
function dotOf(tone, snapshot) {
    if (tone === 'blocked')
        return 'error';
    if (snapshot.state !== 'open')
        return snapshot.state === 'merged' ? 'done' : 'idle';
    return snapshot.checksRollup === 'pending' ? 'ongoing' : snapshot.checksRollup === 'success' ? 'done' : 'idle';
}
/** The hover card's line under the title: the number, draft state, and the head and base branches. */
function identity(number, snapshot, t) {
    const parts = [
        ...number === null ? [] : [t('change.number', { number })],
        ...snapshot?.state === 'open' && snapshot.draft ? [t('change.state.draft')] : [],
        ...snapshot === null ? [] : [`${snapshot.headBranch} → ${snapshot.baseBranch}`],
    ];
    return parts.length === 0 ? [] : [parts.join(' · ')];
}
/** The merge button and its menu: a title row, one row per method with the chosen one checked, and the confirmation. */
function MergeMenu({ snapshot, name, usual, busy, onMerge, t }) {
    const [open, setOpen] = useState(false);
    const [confirmedHead, setConfirmedHead] = useState(snapshot.headSha);
    const [chosen, setChosen] = useState(usual);
    const stale = confirmedHead !== snapshot.headSha;
    // The methods can change between polls; a choice the repository no longer allows falls back to the usual one.
    const method = snapshot.mergeMethods.find(entry => entry === chosen) ?? usual;
    const close = () => { setOpen(false); };
    const base = snapshot.baseBranch;
    const items = [
        { type: 'label', id: 'title', text: t('change.mergeTitle', { name, base }) },
        ...snapshot.mergeMethods.map(entry => ({
            id: entry,
            label: (_jsxs("span", { className: css.method, children: [_jsx("span", { children: t(`change.mergeMethod.${entry}`) }), _jsx("span", { className: css.methodNote, children: t(`change.mergeNote.${entry}`, { base }) })] })),
        })),
    ];
    return (_jsx(Menu, { open: open, onClose: close, portal: true, align: "end", anchor: (_jsxs(Button, { size: "sm", variant: "primary", className: clsx(css.primaryAction, css.mergeAction), "aria-haspopup": "menu", "aria-expanded": open, disabled: busy, onClick: () => {
                if (!open)
                    setConfirmedHead(snapshot.headSha);
                setOpen(!open);
            }, children: [t('change.merge'), _jsx(IconTriangleRightFillRegular, { size: 10, className: clsx(css.mergeCaret, open && css.mergeCaretOpen) })] })), items: items, selectedId: method, onSelect: setChosen, children: _jsx(MenuItemButton, { separatorBefore: true, disabled: stale, onSelect: () => {
                close();
                onMerge(method, confirmedHead);
            }, children: t(stale ? 'change.mergeChanged' : 'change.mergeConfirm') }) }));
}
/**
 * Render the merge action of an open change request the host would merge now.
 * @param props.entry - the change request.
 * @param props.snapshot - its latest snapshot.
 * @param props.name - how menus name it.
 * @param props.actions - the actions the surface offers.
 * @param props.className - class of the wrapper, the card footer's by default.
 * @param props.t - forge panel copy.
 * @returns the action, or null when the host would not merge now or the surface does not offer it.
 */
export function ChangeRequestPrimary({ entry, snapshot, name, actions, className = css.footer, t }) {
    // One request at a time: the action stays disabled until the previous one settles.
    const [busy, setBusy] = useState(false);
    const run = (action) => {
        setBusy(true);
        void action().finally(() => { setBusy(false); });
    };
    const { merge } = actions;
    if (snapshot.state !== 'open' || snapshot.draft)
        return null;
    const [usual] = snapshot.mergeMethods;
    if (!snapshot.mergeReady || usual === undefined || merge === undefined)
        return null;
    return (_jsx("div", { className: className, children: _jsx(MergeMenu, { snapshot: snapshot, name: name, usual: usual, busy: busy, onMerge: (method, headSha) => { run(() => merge(entry, { method, headSha })); }, t: t }) }));
}
/**
 * The card's actions menu: view the changes of a served change request, open
 * on the host, copy the link, mark an open draft ready, and remove the binding.
 */
function CardMenu({ entry, snapshot, name, url, actions, t }) {
    const [open, setOpen] = useState(false);
    // One ready request at a time: the item stays disabled until the previous one settles.
    const [busy, setBusy] = useState(false);
    const { remove, markReady, viewChanges } = actions;
    const ready = markReady !== undefined && snapshot?.state === 'open' && snapshot.draft
        ? () => {
            setBusy(true);
            void markReady(entry).finally(() => { setBusy(false); });
        }
        : undefined;
    // Each item carries the action it runs, so a selection never reaches another item's action.
    const choices = [
        ...viewChanges !== undefined && snapshot !== null && entry.ref !== null ? [{
                item: { id: 'changes', label: t('change.viewChanges'), icon: _jsx(IconFilesDiffOutlineRegular, { size: 14 }) },
                run: () => { viewChanges(entry); },
            }] : [],
        { item: { id: 'open', label: t('change.view'), icon: _jsx(IconRightUpOutlineRegular, { size: 14 }) }, run: () => { actions.openLink(url); } },
        { item: { id: 'copy', label: t('change.copy'), icon: _jsx(IconCopyOutlineRegular, { size: 14 }) }, run: () => { actions.copyLink(url); } },
        ...ready === undefined ? [] : [{
                item: { id: 'ready', label: t('change.markReady'), icon: _jsx(IconCheckCircleOutlineRegular, { size: 14 }), disabled: busy },
                run: ready,
            }],
        ...remove === undefined ? [] : [{
                item: { id: 'remove', label: t('change.remove'), icon: _jsx(IconCloseOutlineRegular, { size: 14 }), danger: true },
                run: () => { remove(entry); },
            }],
    ];
    // Removing sits apart from the other actions.
    const items = choices.flatMap(({ item }) => item.id === 'remove'
        ? [{ type: 'separator', id: 'remove-separator' }, item] : [item]);
    const select = (id) => {
        setOpen(false);
        for (const choice of choices)
            if (choice.item.id === id)
                choice.run();
    };
    return (_jsx(Menu, { open: open, onClose: () => { setOpen(false); }, portal: true, align: "end", anchor: (_jsx("button", { type: "button", "aria-label": t('change.actions', { name }), "aria-haspopup": "menu", "aria-expanded": open, onClick: () => { setOpen(!open); }, children: _jsx(IconEllipsisOutlineRegular, { size: 16 }) })), items: items, onSelect: select }));
}
/**
 * Render the merged or closed fact of a finished change request with its time.
 * @param props - the snapshot, current epoch milliseconds for the relative time, and copy.
 * @returns the row.
 */
export function FinishedRow({ snapshot, now, t }) {
    return (_jsx("div", { className: css.row, children: _jsx(RowParts, { label: undefined, icon: _jsx(ChangeRequestGlyph, { tone: snapshot.state, tinted: false, size: 16 }), value: finished(snapshot, now, t), tone: snapshot.state, opens: false }) }));
}
/**
 * The aggregate review outcome of an open change request in words, with its tone.
 * @param snapshot - the snapshot.
 * @param t - forge panel copy.
 * @returns the outcome and its tone.
 */
export function reviewOutcome(snapshot, t) {
    return {
        value: t(REVIEW[snapshot.reviewDecision]),
        tone: snapshot.reviewDecision === 'changes-requested' ? 'error' : snapshot.reviewDecision === 'approved' ? 'success' : undefined,
    };
}
/**
 * Render the merge state of an open change request: whether it conflicts with its base, and the branch update.
 * @param props - the change request, its snapshot, the update action, and copy.
 * @returns the row.
 */
export function MergeStateRow({ entry, snapshot, updateBranch, t }) {
    const merge = snapshot.mergeability === 'mergeable'
        ? t('change.merge.mergeable')
        : snapshot.mergeability === 'conflicting' ? t('change.merge.conflicting', { base: snapshot.baseBranch }) : t('change.merge.unknown');
    return (_jsx(MergeRow, { entry: entry, snapshot: snapshot, value: merge, updateBranch: updateBranch, icon: _jsx(ChangeRequestGlyph, { tone: "merged", tinted: false, size: 16 }), tone: snapshot.mergeability === 'conflicting' ? 'error' : undefined, t: t }));
}
/**
 * The facts of a change request one row each: the merged or closed state, or the checks, review, and merge state;
 * the changed lines; and the linked issues.
 */
function Details({ entry, snapshot, name, now, actions, locale, t }) {
    const changes = _jsx(ChangesRow, { entry: entry, snapshot: snapshot, name: name, actions: actions, locale: locale, t: t });
    if (snapshot.state !== 'open') {
        return (_jsxs("div", { className: css.rows, children: [_jsx(FinishedRow, { snapshot: snapshot, now: now, t: t }), changes] }));
    }
    const review = reviewOutcome(snapshot, t);
    return (_jsxs("div", { className: css.rows, children: [_jsx(ChecksRow, { entry: entry, snapshot: snapshot, openLink: actions.openLink, readChecks: actions.readChecks, rerunChecks: actions.rerunChecks, t: t }, snapshot.headSha), _jsx(ReviewRow, { entry: entry, snapshot: snapshot, tone: review.tone, openLink: actions.openLink, value: review.value, requestReviews: actions.requestReviews, reviewerCandidates: actions.reviewerCandidates, t: t }), _jsx(MergeStateRow, { entry: entry, snapshot: snapshot, updateBranch: actions.updateBranch, t: t }), changes, _jsx(IssuesRow, { snapshot: snapshot, openLink: actions.openLink, t: t })] }));
}
/**
 * Render one change request. A press on the card's line opens the changes view of a change request a provider serves
 * and has read; with the platform's modifier key or the middle button, and for any other change request, it opens
 * the host's page. The line shows its status as glyphs and, while collapsed, reads it in words to assistive
 * technology, which the expanded rows do otherwise; the hover card names the full title, the branches, and that status.
 * @param props - change request, expansion, current time, actions, and copy.
 * @returns the card.
 */
export function ChangeRequestCard({ entry, expanded, onToggle, now, actions, locale, t }) {
    const snapshot = entry.snapshot;
    const number = numberOf(entry);
    const url = snapshot?.url ?? entry.url;
    const failure = failureOf(entry);
    const notice = entry.ref === null ? 'change.unserved' : failure === undefined ? undefined : FAILURE[failure.code];
    const tone = toneOf(snapshot);
    const name = number === null ? snapshot?.title ?? url : t('change.number', { number });
    const title = snapshot?.title ?? url.replace(/^https?:\/\//i, '');
    // A notice replaces the status, so a failed read never reads its stale status beside it.
    const status = notice !== undefined
        ? { state: 'warning', label: t(notice) }
        : snapshot === null ? undefined : { state: dotOf(tone, snapshot), label: statusText(snapshot, now, t) };
    const viewChanges = snapshot !== null && entry.ref !== null ? actions.viewChanges : undefined;
    const open = (event) => {
        if (viewChanges === undefined || event.metaKey || event.ctrlKey)
            actions.openLink(url);
        else
            viewChanges(entry);
    };
    const head = (_jsxs("div", { className: css.changeHead, "data-session-panel-row": "", children: [_jsxs("button", { type: "button", "data-row-part": "body", "data-forge-opens": viewChanges === undefined ? 'link' : 'changes', onClick: open, onAuxClick: (event) => { if (event.button === 1)
                    actions.openLink(url); }, children: [_jsx("span", { "data-row-part": "icon", children: _jsx(ChangeRequestGlyph, { tone: tone, size: 16, label: t('change.stateAria', { state: t(TONE_LABEL[tone]) }) }) }), _jsx("span", { "data-row-part": "content", children: title })] }), _jsxs("span", { "data-row-part": "trailing", className: css.status, children: [number !== null && _jsx("span", { className: css.number, children: t('change.number', { number }) }), notice === undefined && _jsx(Mark, { snapshot: snapshot }), !expanded && notice === undefined && status !== undefined && _jsx("span", { className: css.visuallyHidden, children: status.label }), actions.renderActions?.({ url: entry.url, ref: entry.ref, headSha: snapshot?.headSha ?? null, state: snapshot?.state ?? null })] }), _jsx("span", { "data-row-part": "menu", children: _jsx(CardMenu, { entry: entry, snapshot: snapshot, name: name, url: url, actions: actions, t: t }) }), _jsx("span", { "data-row-part": "trailing", className: css.end, children: _jsx("button", { type: "button", className: css.expand, "aria-expanded": expanded, "aria-label": t(expanded ? 'change.collapse' : 'change.expand', { name }), onClick: onToggle, children: _jsx(IconChevronDownOutlineRegular, { size: 14, className: clsx(css.chevron, expanded && css.chevronOpen) }) }) })] }));
    const details = actions.renderDetails?.({
        title,
        lines: identity(number, snapshot, t),
        ...status === undefined ? {} : { status },
    });
    return (_jsxs("li", { className: css.change, "data-forge-change": entry.url, "data-expanded": expanded ? '' : undefined, children: [details === undefined ? head : _jsx(HoverCard, { grouped: true, anchor: head, content: details }), notice !== undefined && (_jsxs("div", { className: css.notice, children: [_jsx("span", { children: t(notice) }), entry.ref === null
                        ? _jsx(Button, { size: "sm", variant: "outline", onClick: () => { actions.openLink(url); }, children: t('change.view') })
                        : _jsx(Button, { size: "sm", variant: "outline", onClick: actions.retry, children: t('retry') })] })), expanded && snapshot !== null && (_jsx(Details, { entry: entry, snapshot: snapshot, name: name, now: now, actions: actions, locale: locale, t: t })), expanded && snapshot !== null && _jsx(ChangeRequestPrimary, { entry: entry, snapshot: snapshot, name: name, actions: actions, t: t })] }));
}
//# sourceMappingURL=ChangeRequestCard.js.map