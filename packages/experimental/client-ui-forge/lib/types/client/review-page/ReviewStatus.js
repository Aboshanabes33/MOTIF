import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * The status column of the review page's summary: the merge state, the checks that need attention, each reviewer with
 * their outcome, and the changed lines with the linked issues, each in a block of its own. A finished change request
 * shows how it ended, its changed lines, and its reviewers. The blocks read the facts and run the actions of the
 * Session panel's change request card.
 */
import { useState } from 'react';
import clsx from 'clsx';
import { IconChevronDownOutlineRegular, IconChevronUpOutlineRegular, IconPlusOutlineRegular, IconRefreshOutlineRegular, Menu, } from '@deepseek-ai/dsh-client-ui-primitives';
import { ChangesRow, FinishedRow, MergeStateRow, reviewOutcome, } from "../ChangeRequestCard.js";
import { checkGroups, ChecksReadStatus, checksValue, checkTime, IssuesRow, rerunOf, ReviewerLine, ReviewerSearch, reviewersToAskAgain, ReviewRequestItems, useBusy, useCompleteChecks, } from "../ChangeRequestOverview.js";
import { CheckGlyph } from "../glyphs.js";
import { checkCounts } from "../status.js";
import overview from '../ChangeRequestOverview.module.css';
import forge from '../Forge.module.css';
import css from './ReviewPage.module.css';
/** Checks or reviewers a block lists before it folds the rest. */
const LISTED = 5;
/**
 * The control that lists everything a block holds, or folds it again. Its chevron points down to list and up to fold,
 * as the Session panel's fold does.
 */
function Fold({ expanded, total, onToggle, t }) {
    return (_jsxs("button", { type: "button", className: clsx(css.statusLine, css.statusLineButton, css.statusFold), "aria-expanded": expanded, onClick: onToggle, children: [_jsx("span", { className: css.statusIcon, "data-forge-review-fold": expanded ? 'less' : 'more', children: expanded ? _jsx(IconChevronUpOutlineRegular, { size: 12 }) : _jsx(IconChevronDownOutlineRegular, { size: 12 }) }), expanded ? t('fold.less') : t('reviewPage.showAll', { count: total })] }));
}
/** One check: its outcome glyph, its name, and how long it took; a check with a page opens it. */
function CheckLine({ check, openLink, t }) {
    const parts = (_jsxs(_Fragment, { children: [_jsx("span", { className: css.statusIcon, children: _jsx(CheckGlyph, { state: check.state, size: 14 }) }), _jsx("span", { className: forge.ellipsis, children: check.name }), _jsx("span", { className: overview.checkTime, children: checkTime(check, t) })] }));
    const link = check.url;
    if (link === null)
        return _jsx("div", { className: css.statusLine, "data-forge-check-item": check.state, children: parts });
    return (_jsx("button", { type: "button", className: clsx(css.statusLine, css.statusLineButton), "data-forge-check-item": check.state, onClick: () => { openLink(link); }, children: parts }));
}
/**
 * The checks block: the outcome in its heading, then the failed, running, and cancelled checks. Listing everything
 * groups the checks by outcome and adds the passed and skipped ones. A list the poll read only in part is completed
 * while the block shows.
 */
function Checks({ frame, snapshot, actions, t }) {
    const [all, setAll] = useState(false);
    const [busy, run] = useBusy();
    const { displayed, read, retry } = useCompleteChecks(snapshot, true, actions.readChecks);
    const label = t('change.row.checks');
    const none = displayed.checks.length === 0 && !displayed.checksTruncated;
    const attention = checkGroups(displayed.checks, 'attention');
    const listed = attention.flatMap(group => group.checks).slice(0, LISTED);
    const rerun = rerunOf(displayed, actions.rerunChecks);
    const failed = !displayed.checksTruncated && checkCounts(displayed.checks).failed > 0;
    // The list is replaced as a whole with each snapshot, and check names can repeat, so lines are keyed by position.
    const lines = (checks) => checks.map((check, index) => _jsx(CheckLine, { check: check, openLink: actions.openLink, t: t }, index));
    return (_jsxs("section", { className: css.statusSection, "aria-label": label, "data-forge-review-checks": "", children: [_jsxs("h3", { className: css.statusHead, children: [_jsx("span", { children: label }), _jsx("span", { className: css.statusSummary, "data-tone": failed ? 'error' : undefined, children: none ? t('change.ci.none') : checksValue(displayed, t) })] }), !none && (_jsxs("div", { className: css.statusList, children: [all
                        ? [...attention, ...checkGroups(displayed.checks, 'quiet')].map(group => (_jsxs("div", { role: "group", "aria-label": t(group.label), "data-forge-check-group": group.group, children: [_jsx("div", { className: overview.menuLabel, role: "presentation", children: `${t(group.label)} · ${group.checks.length}` }), lines(group.checks)] }, group.group)))
                        : lines(listed), _jsx(ChecksReadStatus, { read: read, retry: retry, t: t }), displayed.checks.length > listed.length && (_jsx(Fold, { expanded: all, total: displayed.checks.length, onToggle: () => { setAll(!all); }, t: t })), rerun !== undefined && (_jsxs("button", { type: "button", className: clsx(css.statusLine, css.statusLineButton, css.statusAction), disabled: busy, "data-forge-review-rerun": "", onClick: () => { run(() => rerun(frame, { headSha: snapshot.headSha })); }, children: [_jsx("span", { className: css.statusIcon, children: _jsx(IconRefreshOutlineRegular, { size: 14 }) }), t('checks.rerunFailed')] }))] }))] }));
}
/**
 * The reviewers block: the aggregate outcome of an open change request in its heading, then each reviewer with their
 * latest outcome or pending request. When the signed-in user may request reviews of an open change request, its last
 * line opens the menu that asks a reviewer again or searches for someone else.
 */
function Reviewers({ frame, snapshot, actions, t }) {
    const [all, setAll] = useState(false);
    const [open, setOpen] = useState(false);
    const [searching, setSearching] = useState(false);
    const [busy, run] = useBusy();
    const { reviewers } = snapshot;
    const label = t('change.row.review');
    const ongoing = snapshot.state === 'open';
    const outcome = reviewOutcome(snapshot, t);
    const { requestReviews, reviewerCandidates } = actions;
    const requesting = ongoing && snapshot.canRequestReviews && requestReviews !== undefined && reviewerCandidates !== undefined
        ? { ask: requestReviews, list: reviewerCandidates }
        : undefined;
    const again = reviewersToAskAgain(reviewers);
    const close = () => {
        setOpen(false);
        setSearching(false);
    };
    const lined = reviewers.length > 0 || snapshot.reviewersTruncated || requesting !== undefined;
    return (_jsxs("section", { className: css.statusSection, "aria-label": label, "data-forge-review-reviewers": "", children: [_jsxs("h3", { className: css.statusHead, children: [_jsx("span", { children: label }), ongoing && _jsx("span", { className: css.statusSummary, "data-tone": outcome.tone, children: outcome.value })] }), lined && (_jsxs("div", { className: css.statusList, children: [(all ? reviewers : reviewers.slice(0, LISTED)).map(reviewer => (_jsx(ReviewerLine, { reviewer: reviewer, headSha: snapshot.headSha, t: t }, `${reviewer.kind}:${reviewer.login}`))), reviewers.length > LISTED && _jsx(Fold, { expanded: all, total: reviewers.length, onToggle: () => { setAll(!all); }, t: t }), snapshot.reviewersTruncated && (_jsx("button", { type: "button", className: clsx(css.statusLine, css.statusLineButton, css.statusFold), onClick: () => { actions.openLink(snapshot.url); }, children: t('reviewers.truncated') })), requesting !== undefined && (_jsx(Menu, { open: open, onClose: close, portal: true, dense: true, align: "start", listClassName: overview.menu, anchor: (_jsxs("button", { type: "button", className: clsx(css.statusLine, css.statusLineButton, css.statusAction), "aria-haspopup": "menu", "aria-expanded": open, disabled: busy, "data-forge-review-request": "", onClick: () => { if (open)
                                close();
                            else
                                setOpen(true); }, children: [_jsx("span", { className: css.statusIcon, children: _jsx(IconPlusOutlineRegular, { size: 14 }) }), t('reviewPage.requestReview')] })), children: searching || again.length === 0
                            ? (_jsx(ReviewerSearch, { url: snapshot.url, list: requesting.list, t: t, choose: (login) => {
                                    close();
                                    run(() => requesting.ask(frame, [{ kind: 'user', login }]));
                                } }))
                            : (_jsx(ReviewRequestItems, { again: again, separated: false, onSearch: () => { setSearching(true); }, t: t, onRequest: (reviewer) => {
                                    close();
                                    run(() => requesting.ask(frame, [reviewer]));
                                } })) }))] }))] }));
}
/**
 * Render the status column.
 * @param props - the change request, its snapshot, how rows name it, the current time, the actions, the number
 * locale, and copy.
 * @returns the blocks.
 */
export function ReviewStatus({ frame, snapshot, name, now, actions, locale, t }) {
    const changes = _jsx(ChangesRow, { entry: frame, snapshot: snapshot, name: name, actions: actions, locale: locale, t: t });
    if (snapshot.state !== 'open') {
        return (_jsxs(_Fragment, { children: [_jsx("div", { className: css.statusCard, "data-forge-review-finished": "", children: _jsxs("div", { className: css.statusRows, children: [_jsx(FinishedRow, { snapshot: snapshot, now: now, t: t }), changes] }) }), snapshot.reviewers.length > 0 && _jsx(Reviewers, { frame: frame, snapshot: snapshot, actions: actions, t: t })] }));
    }
    return (_jsxs(_Fragment, { children: [_jsx("div", { className: css.statusCard, "data-tone": snapshot.mergeability === 'conflicting' ? 'error' : undefined, "data-forge-review-merge": "", children: _jsx("div", { className: css.statusRows, children: _jsx(MergeStateRow, { entry: frame, snapshot: snapshot, updateBranch: actions.updateBranch, t: t }) }) }), _jsx(Checks, { frame: frame, snapshot: snapshot, actions: actions, t: t }, `checks:${snapshot.headSha}`), _jsx(Reviewers, { frame: frame, snapshot: snapshot, actions: actions, t: t }, `reviewers:${snapshot.headSha}`), _jsx("div", { className: css.statusCard, "data-forge-review-changes": "", children: _jsxs("div", { className: css.statusRows, children: [changes, _jsx(IssuesRow, { snapshot: snapshot, openLink: actions.openLink, t: t })] }) })] }));
}
//# sourceMappingURL=ReviewStatus.js.map