import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Overview rows of an expanded change request card, each one line: the checks outcome, the review decision with the
 * reviewers' avatars, the merge state, and the issues linked to the change request. Details and actions open in a menu
 * from the row: the checks grouped by outcome with the rerun of the failed ones, the reviewers with review requests,
 * and the branch update.
 */
import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Button, IconChevronRightOutlineRegular, IconPlusOutlineRegular, IconRefreshOutlineRegular, IconSearchOutlineRegular, IconUserOutlineRegular, Input, Menu, MenuItemButton, StateDot, Tooltip, } from '@deepseek-ai/dsh-client-ui-primitives';
import { formatDuration } from "./format.js";
import { CheckGlyph } from "./glyphs.js";
import { checkCounts, checkDuration } from "./status.js";
import { searchFieldKeyDown } from "./menu-search.js";
import css from './Forge.module.css';
import overview from './ChangeRequestOverview.module.css';
/** Milliseconds between the last keystroke of a reviewer search and the listing it reads. */
const SEARCH_DELAY_MS = 150;
/** Avatars the review row shows before it counts the rest. */
const AVATARS = 3;
/**
 * One action at a time per control: it stays disabled until the previous action settles.
 * @returns whether an action runs, and the function that runs one.
 */
export function useBusy() {
    const [busy, setBusy] = useState(false);
    return [busy, (action) => {
            setBusy(true);
            void action().finally(() => { setBusy(false); });
        }];
}
/**
 * The parts of one fact row: its glyph, its one-line value after the fact's name, which only assistive technology
 * reads unless the value names the fact itself, an optional trailing part, and the chevron of a row that opens something.
 * @param props - the fact's name for assistive technology, the glyph, the value with its tone, the trailing part, and
 * whether the row opens something.
 * @returns the row's cells.
 */
export function RowParts({ label, icon, value, tone, trailing, opens }) {
    return (_jsxs(_Fragment, { children: [_jsx("span", { className: css.rowIcon, children: icon }), _jsxs("span", { className: css.rowValue, "data-tone": tone, children: [label !== undefined && _jsx("span", { className: css.visuallyHidden, children: label }), _jsx("span", { className: css.ellipsis, children: value })] }), trailing !== undefined && _jsx("span", { className: css.rowTrailing, children: trailing }), opens && _jsx(IconChevronRightOutlineRegular, { size: 12, className: css.rowChevron })] }));
}
/** Groups that need attention, listed whenever the menu opens. */
const ATTENTION = ['failed', 'running', 'cancelled'];
/** Groups the menu lists only on request. */
const QUIET = ['passed', 'other'];
const GROUP_LABEL = {
    failed: 'checks.group.failed',
    running: 'checks.group.running',
    cancelled: 'checks.group.cancelled',
    passed: 'checks.group.passed',
    other: 'checks.group.other',
};
/**
 * Group checks by outcome, leaving out empty groups.
 * @param checks - the checks of the head commit.
 * @param kind - the failed, running, and cancelled groups, which need attention, or the passed and skipped ones.
 * @returns the groups in display order.
 */
export function checkGroups(checks, kind) {
    return (kind === 'attention' ? ATTENTION : QUIET)
        .map(group => ({ group, label: GROUP_LABEL[group], checks: checks.filter(check => groupOf(check) === group) }))
        .filter(entry => entry.checks.length > 0);
}
function groupOf(check) {
    switch (check.state) {
        case 'failure': return 'failed';
        case 'pending': return 'running';
        case 'success': return 'passed';
        case 'cancelled': return 'cancelled';
        case 'neutral':
        case 'skipped': return 'other';
    }
}
/**
 * How long a check took, or that it is queued or running.
 * @param check - the check.
 * @param t - forge panel copy.
 * @returns the text, empty for a finished check without times.
 */
export function checkTime(check, t) {
    if (check.state === 'pending')
        return t(check.startedAt === null ? 'change.check.queued' : 'change.check.running');
    const elapsed = checkDuration(check);
    return elapsed === undefined ? '' : formatDuration(elapsed, t);
}
/**
 * The checks outcome in a few words: what needs attention, else that all passed.
 * @param snapshot - the snapshot whose checks are summarized.
 * @param t - forge panel copy.
 * @returns the summary.
 */
export function checksValue(snapshot, t) {
    if (snapshot.checksTruncated)
        return t('change.checks.truncated', { count: snapshot.checks.length });
    const counts = checkCounts(snapshot.checks);
    const parts = [
        ...counts.failed > 0 ? [t('change.checks.failed', { count: counts.failed })] : [],
        ...counts.running > 0 ? [t('change.checks.running', { count: counts.running })] : [],
        ...counts.cancelled > 0 ? [t('change.checks.cancelled', { count: counts.cancelled })] : [],
    ];
    return parts.length > 0 ? parts.join(' · ') : t('checks.allPassed', { count: counts.passed + counts.other });
}
/**
 * Complete a check list the poll read only in part: while `active`, read the complete list of the snapshot's head
 * independently of polling, and stop when `active` ends or the head moves.
 * @param snapshot - the polled snapshot.
 * @param active - whether the checks are shown in full.
 * @param readChecks - loads the complete checks, or undefined on a surface that cannot.
 * @returns the snapshot to display, the state of the read, and a function that reads again.
 */
export function useCompleteChecks(snapshot, active, readChecks) {
    const [read, setRead] = useState({ kind: 'idle' });
    const [attempt, setAttempt] = useState(0);
    const { url, headSha, checksTruncated } = snapshot;
    useEffect(() => {
        if (!active || !checksTruncated || readChecks === undefined) {
            setRead({ kind: 'idle' });
            return;
        }
        const controller = new AbortController();
        setRead({ kind: 'loading' });
        void (async () => {
            try {
                const result = await readChecks(url, headSha, controller.signal);
                if (!controller.signal.aborted)
                    setRead({ kind: 'ready', snapshot: result });
            }
            catch (error) {
                if (!controller.signal.aborted)
                    setRead({ kind: 'failed', message: error instanceof Error ? error.message : String(error) });
            }
        })();
        return () => { controller.abort(); };
    }, [active, url, headSha, checksTruncated, readChecks, attempt]);
    return {
        displayed: read.kind === 'ready' && read.snapshot.headSha === headSha ? read.snapshot : snapshot,
        read,
        retry: () => { setAttempt(value => value + 1); },
    };
}
/**
 * Render the state of a complete-checks read that has not finished: that it loads, or why it failed with a retry.
 * @param props - the read, the retry, and copy.
 * @returns the status line, or null when nothing is being read or the read finished.
 */
export function ChecksReadStatus({ read, retry, t }) {
    if (read.kind === 'loading') {
        return _jsxs("div", { className: overview.menuStatus, role: "status", children: [_jsx(StateDot, { state: "ongoing", size: 12 }), t('change.checks.loading')] });
    }
    if (read.kind !== 'failed')
        return null;
    return (_jsxs("div", { className: overview.menuStatus, role: "status", children: [_jsx("span", { children: t('change.checks.loadFailed', { message: read.message }) }), _jsx(Button, { size: "sm", variant: "outline", onClick: retry, children: t('change.checks.retry') })] }));
}
/**
 * Whether a failed check names a rerun that none of the checks sharing it still waits for, as a rerun of checks in
 * progress cannot start.
 * @param checks - the checks of the head commit.
 * @returns whether a rerun of failed checks can start.
 */
function rerunnable(checks) {
    const running = new Set(checks.flatMap(check => check.state === 'pending' && check.rerun !== null ? [check.rerun] : []));
    return checks.some(check => check.state === 'failure' && check.rerun !== null && !running.has(check.rerun));
}
/**
 * The rerun of failed checks, when the change request is open, the signed-in user may rerun, and a rerun can start.
 * @param displayed - the snapshot whose checks are shown.
 * @param rerunChecks - the surface's rerun action.
 * @returns the action, or undefined when no rerun is offered.
 */
export function rerunOf(displayed, rerunChecks) {
    return displayed.state === 'open' && displayed.canRerunChecks && rerunnable(displayed.checks) ? rerunChecks : undefined;
}
/**
 * Render the checks outcome as a row whose menu lists the failed, running, and cancelled checks by group, offers to
 * rerun the failed ones, and lists the passed and skipped ones on request. A list the poll read only in part is
 * completed while the menu is open.
 * @param props - the change request, its snapshot, the link and read actions, the rerun action, and copy.
 * @returns the row with its menu.
 */
export function ChecksRow({ entry, snapshot, openLink, readChecks, rerunChecks, t }) {
    const [open, setOpen] = useState(false);
    const [quiet, setQuiet] = useState(false);
    const [busy, run] = useBusy();
    const { headSha } = snapshot;
    const { displayed, read, retry } = useCompleteChecks(snapshot, open, readChecks);
    if (displayed.checks.length === 0 && !displayed.checksTruncated) {
        return _jsx("div", { className: css.row, children: _jsx(RowParts, { label: t('change.row.checks'), icon: _jsx(CheckGlyph, { state: "neutral" }), value: t('change.ci.none'), opens: false }) });
    }
    const counts = checkCounts(displayed.checks);
    const rerun = rerunOf(displayed, rerunChecks);
    const quietCount = counts.passed + counts.other;
    const close = () => {
        setOpen(false);
        setQuiet(false);
    };
    const rows = (kind) => checkGroups(displayed.checks, kind).map(({ group, label, checks }) => (_jsxs("div", { role: "group", "aria-label": t(label), "data-forge-check-group": group, children: [_jsx("div", { className: overview.menuLabel, role: "presentation", children: `${t(label)} · ${checks.length}` }), checks.map((check, index) => {
                const link = check.url;
                return (_jsx(MenuItemButton, { icon: _jsx(CheckGlyph, { state: check.state, size: 14 }), disabled: link === null, onSelect: link === null ? close : () => {
                        close();
                        openLink(link);
                    }, children: _jsxs("span", { className: overview.check, "data-forge-check-item": check.state, children: [_jsx("span", { className: css.ellipsis, children: check.name }), _jsx("span", { className: overview.checkTime, children: checkTime(check, t) })] }) }, index));
            })] }, group)));
    const rollup = displayed.checksRollup === 'none' ? 'neutral' : displayed.checksRollup;
    return (_jsxs(Menu, { open: open, onClose: close, portal: true, dense: true, align: "end", className: overview.rowAnchor, listClassName: overview.menu, anchor: (_jsx("button", { type: "button", className: clsx(css.row, css.rowButton), "aria-haspopup": "menu", "aria-expanded": open, "data-forge-checks": "", onClick: () => { if (open)
                close();
            else
                setOpen(true); }, children: _jsx(RowParts, { label: t('change.row.checks'), icon: _jsx(CheckGlyph, { state: rollup }), value: checksValue(displayed, t), opens: true, tone: !displayed.checksTruncated && counts.failed > 0 ? 'error' : undefined }) })), children: [rerun !== undefined && (_jsx(MenuItemButton, { icon: _jsx(IconRefreshOutlineRegular, { size: 14 }), disabled: busy, onSelect: () => {
                    close();
                    run(() => rerun(entry, { headSha }));
                }, children: t('checks.rerunFailed') })), rows('attention'), quiet ? rows('quiet') : quietCount > 0 && (_jsx(MenuItemButton, { separatorBefore: counts.failed + counts.running + counts.cancelled > 0, icon: _jsx(CheckGlyph, { state: counts.passed > 0 ? 'success' : 'skipped', size: 14 }), onSelect: () => { setQuiet(true); }, children: t('checks.showQuiet', { count: quietCount }) })), _jsx(ChecksReadStatus, { read: read, retry: retry, t: t })] }));
}
const VERDICT = {
    'approved': { key: 'reviewers.approved', tone: 'success' },
    'changes-requested': { key: 'reviewers.changesRequested', tone: 'error' },
    'commented': { key: 'reviewers.commented', tone: undefined },
    'dismissed': { key: 'reviewers.dismissed', tone: undefined },
};
function Avatar({ url, login, size = 20 }) {
    const [broken, setBroken] = useState(false);
    const style = { width: size, height: size };
    if (url === null || broken) {
        return (_jsx("span", { className: overview.avatar, style: style, "aria-hidden": "true", children: login.replace(/^[^a-z0-9]*/i, '').slice(0, 1).toUpperCase() }));
    }
    // Lazy images inside the panel's scroller never load in Chromium, so avatars load eagerly.
    return _jsx("img", { className: overview.avatar, style: style, src: url, alt: "", loading: "eager", onError: () => { setBroken(true); } });
}
/**
 * Render the review decision as a row with the first reviewers' avatars. Its menu lists each reviewer with their
 * latest outcome or that their review is requested, and, when the signed-in user may request reviews, offers to ask a
 * reviewer again and to request a review from someone else through a search.
 * @param props - the change request, its snapshot, the aggregate outcome, the review request actions, and copy.
 * @returns the row with its menu.
 */
export function ReviewRow({ entry, snapshot, value, tone, requestReviews, reviewerCandidates, openLink, t }) {
    const [open, setOpen] = useState(false);
    const [searching, setSearching] = useState(false);
    const [busy, run] = useBusy();
    const { reviewers } = snapshot;
    const ask = snapshot.canRequestReviews && reviewerCandidates !== undefined ? requestReviews : undefined;
    const canRequest = ask !== undefined;
    const avatars = reviewers.length === 0 ? undefined : (_jsxs("span", { className: overview.avatars, "aria-hidden": "true", children: [reviewers.slice(0, AVATARS).map(reviewer => (_jsx(Avatar, { url: reviewer.avatarUrl, login: reviewer.login, size: 18 }, `${reviewer.kind}:${reviewer.login}`))), reviewers.length > AVATARS && _jsx("span", { className: overview.moreCount, children: `+${reviewers.length - AVATARS}` })] }));
    const opens = reviewers.length > 0 || canRequest;
    const parts = (_jsx(RowParts, { label: t('change.row.review'), icon: _jsx(IconUserOutlineRegular, { size: 16 }), value: value, tone: tone, trailing: avatars, opens: opens }));
    if (!opens)
        return _jsx("div", { className: css.row, children: parts });
    const close = () => {
        setOpen(false);
        setSearching(false);
    };
    const request = ask === undefined ? undefined : (reviewer) => {
        close();
        run(() => ask(entry, [reviewer]));
    };
    const again = reviewersToAskAgain(reviewers);
    return (_jsx(Menu, { open: open, onClose: close, portal: true, dense: true, align: "end", className: overview.rowAnchor, listClassName: overview.menu, anchor: (_jsx("button", { type: "button", className: clsx(css.row, css.rowButton), "aria-haspopup": "menu", "aria-expanded": open, "data-forge-review": "", disabled: busy, onClick: () => { if (open)
                close();
            else
                setOpen(true); }, children: parts })), children: searching && request !== undefined && reviewerCandidates !== undefined
            ? _jsx(ReviewerSearch, { url: snapshot.url, list: reviewerCandidates, choose: (login) => { request({ kind: 'user', login }); }, t: t })
            : (_jsxs(_Fragment, { children: [reviewers.length === 0 && _jsx("div", { className: overview.menuStatus, children: t('reviewers.none') }), reviewers.map(reviewer => (_jsx(ReviewerLine, { reviewer: reviewer, headSha: snapshot.headSha, t: t }, `${reviewer.kind}:${reviewer.login}`))), snapshot.reviewersTruncated && (_jsx(MenuItemButton, { onSelect: () => {
                            close();
                            openLink(snapshot.url);
                        }, children: t('reviewers.truncated') })), request !== undefined && (_jsx(ReviewRequestItems, { again: again, separated: true, onRequest: request, onSearch: () => { setSearching(true); }, t: t }))] })) }));
}
/**
 * The reviewers a review can be asked of again: people who reviewed and are not asked now. Bots review on their own
 * triggers.
 * @param reviewers - the change request's reviewers.
 * @returns the reviewers to offer.
 */
export function reviewersToAskAgain(reviewers) {
    return reviewers.filter(reviewer => reviewer.kind !== 'bot' && !reviewer.requested && reviewer.verdict !== null);
}
/**
 * Render the menu items that request reviews: one per reviewer to ask again, then the search for someone else.
 * @param props - the reviewers to ask again, whether a separator precedes the first item, the request and search
 * handlers, and copy.
 * @returns the items.
 */
export function ReviewRequestItems({ again, separated, onRequest, onSearch, t }) {
    return (_jsxs(_Fragment, { children: [again.map((reviewer, index) => (_jsx(MenuItemButton, { separatorBefore: separated && index === 0, icon: _jsx(IconRefreshOutlineRegular, { size: 14 }), onSelect: () => { onRequest(reviewer); }, children: t('reviewers.rerequestAria', { login: reviewer.login }) }, `${reviewer.kind}:${reviewer.login}`))), _jsx(MenuItemButton, { separatorBefore: separated && again.length === 0, icon: _jsx(IconPlusOutlineRegular, { size: 14 }), onSelect: onSearch, children: t('reviewers.requestMore') })] }));
}
/**
 * Render one reviewer: avatar, login, what kind of reviewer, and their latest outcome or pending request.
 * @param props - the reviewer, the head commit their outcome is compared with, and copy.
 * @returns the line.
 */
export function ReviewerLine({ reviewer, headSha, t }) {
    const verdict = reviewer.verdict === null ? undefined : VERDICT[reviewer.verdict];
    // A shown outcome older than the head; a requested review hides the outcome.
    const older = !reviewer.requested && reviewer.verdict !== null && reviewer.reviewedSha !== null
        && reviewer.reviewedSha.toLowerCase() !== headSha.toLowerCase();
    const kind = reviewer.codeOwner ? t('reviewers.codeOwner') : reviewer.kind === 'team' ? t('reviewers.team')
        : reviewer.kind === 'bot' ? t('reviewers.bot') : undefined;
    return (_jsxs("div", { className: overview.reviewer, role: "presentation", "data-forge-reviewer": reviewer.login, children: [_jsx(Avatar, { url: reviewer.avatarUrl, login: reviewer.login }), _jsxs("span", { className: overview.who, children: [_jsx("span", { className: css.ellipsis, children: reviewer.login }), kind !== undefined && _jsx("span", { className: overview.kind, children: kind })] }), _jsxs("span", { className: overview.outcome, children: [reviewer.requested
                        ? _jsx("span", { "data-tone": "pending", children: t('reviewers.pending') })
                        : verdict !== undefined && _jsx("span", { "data-tone": verdict.tone, children: t(verdict.key) }), older && _jsx("span", { className: overview.older, children: t('reviewers.older') })] })] }));
}
/**
 * Render the searchable account list of a review request: the host's suggestions first, then accounts matching the
 * search.
 * @param props - the change request URL, the listing, the choice handler, and copy.
 * @returns the search field and its list.
 */
export function ReviewerSearch({ url, list, choose, t }) {
    const [query, setQuery] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [listing, setListing] = useState(null);
    const search = useRef(null);
    useEffect(() => {
        const controller = new AbortController();
        const timer = setTimeout(() => {
            list(url, query, controller.signal).then((value) => { if (!controller.signal.aborted)
                setListing({ query, ok: true, value }); }, () => { if (!controller.signal.aborted)
                setListing({ query, ok: false }); });
        }, query === '' ? 0 : SEARCH_DELAY_MS);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [url, query, attempt, list]);
    useEffect(() => {
        if (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches)
            return;
        const frame = requestAnimationFrame(() => { search.current?.focus(); });
        return () => { cancelAnimationFrame(frame); };
    }, []);
    // A listing of an earlier query is never shown or chosen from, so Enter cannot request a review from an account the
    // current query no longer names.
    const current = listing !== null && listing.query === query ? listing : null;
    const candidates = current !== null && current.ok ? current.value : [];
    let body;
    if (current === null) {
        body = _jsxs("div", { className: overview.menuStatus, role: "status", children: [_jsx(StateDot, { state: "ongoing" }), t('reviewers.loading')] });
    }
    else if (!current.ok) {
        body = (_jsxs("div", { className: overview.menuStatus, role: "status", children: [_jsx("span", { children: t('reviewers.loadFailed') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => { setAttempt(value => value + 1); }, children: t('retry') })] }));
    }
    else if (candidates.length === 0) {
        body = _jsx("div", { className: overview.menuStatus, children: t('reviewers.empty') });
    }
    else {
        body = candidates.map(candidate => (_jsx(MenuItemButton, { icon: _jsx(Avatar, { url: candidate.avatarUrl, login: candidate.login, size: 16 }), onSelect: () => { choose(candidate.login); }, children: _jsxs("span", { className: overview.candidate, children: [_jsx("span", { className: css.ellipsis, children: candidate.login }), candidate.name !== null && candidate.name !== candidate.login && _jsx("span", { className: overview.kind, children: candidate.name }), candidate.suggested && _jsx("span", { className: overview.badge, children: t('reviewers.suggested') })] }) }, candidate.login)));
    }
    const first = candidates[0];
    return (_jsxs(_Fragment, { children: [_jsx("div", { className: overview.menuSearch, children: _jsx(Input, { ref: search, icon: _jsx(IconSearchOutlineRegular, { size: 14 }), value: query, "aria-label": t('reviewers.search'), placeholder: t('reviewers.search'), onChange: (event) => { setQuery(event.target.value); }, onKeyDown: (event) => { searchFieldKeyDown(event, first === undefined ? undefined : () => { choose(first.login); }); } }) }), _jsx("div", { className: overview.menuRows, children: body })] }));
}
/**
 * Render the merge state as a row: the conflict status and whether the head is behind its base. While the signed-in
 * user can update the head branch, the row opens the update menu: a title, one row per method, and the confirmation,
 * which is refused once the head moved after the menu opened.
 * @param props - the change request, its snapshot, the row glyph and status, the update action, and copy.
 * @returns the row, with its menu when the branch can be updated.
 */
export function MergeRow({ entry, snapshot, icon, value, tone, updateBranch, t }) {
    const [open, setOpen] = useState(false);
    const [confirmedHead, setConfirmedHead] = useState(snapshot.headSha);
    const [usual = 'merge'] = snapshot.branchUpdates;
    const [chosen, setChosen] = useState(usual);
    const [busy, run] = useBusy();
    const behind = snapshot.branchUpdates.length > 0;
    const text = behind ? `${value} · ${t('branch.behind', { base: snapshot.baseBranch })}` : value;
    if (!behind || updateBranch === undefined) {
        return _jsx("div", { className: css.row, children: _jsx(RowParts, { label: t('change.row.merge'), icon: icon, value: text, tone: tone, opens: false }) });
    }
    const stale = confirmedHead !== snapshot.headSha;
    const method = snapshot.branchUpdates.find(entry => entry === chosen) ?? usual;
    const base = snapshot.baseBranch;
    const items = [
        { type: 'label', id: 'title', text: t('branch.updateTitle', { head: snapshot.headBranch, base }) },
        ...snapshot.branchUpdates.map(entry => ({
            id: entry,
            label: (_jsxs("span", { className: css.method, children: [_jsx("span", { children: t(`branch.method.${entry}`) }), _jsx("span", { className: css.methodNote, children: t(`branch.note.${entry}`, { base }) })] })),
        })),
    ];
    return (_jsx(Menu, { open: open, onClose: () => { setOpen(false); }, portal: true, align: "end", className: overview.rowAnchor, items: items, selectedId: method, onSelect: setChosen, anchor: (_jsx("button", { type: "button", className: clsx(css.row, css.rowButton), "aria-haspopup": "menu", "aria-expanded": open, disabled: busy, "data-forge-update-branch": "", onClick: () => {
                if (!open)
                    setConfirmedHead(snapshot.headSha);
                setOpen(!open);
            }, children: _jsx(RowParts, { label: t('change.row.merge'), icon: icon, value: text, tone: tone, opens: true, trailing: _jsx("span", { className: overview.action, children: t('branch.update') }) }) })), children: _jsx(MenuItemButton, { separatorBefore: true, disabled: stale, onSelect: () => {
                setOpen(false);
                run(() => updateBranch(entry, { method, headSha: confirmedHead }));
            }, children: t(stale ? 'branch.changed' : 'branch.confirm') }) }));
}
/**
 * A speech bubble, the glyph of review threads.
 * @param props - glyph size in pixels.
 * @returns the decorative glyph.
 */
export function ThreadGlyph({ size = 14 }) {
    return (_jsx("svg", { width: size, height: size, viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true", children: _jsx("path", { d: "M3 4.2C3 3.5 3.5 3 4.2 3h7.6c.7 0 1.2.5 1.2 1.2v5.4c0 .7-.5 1.2-1.2 1.2H7.3L4.6 13v-2.2h-.4C3.5 10.8 3 10.3 3 9.6z", stroke: "currentColor", strokeWidth: 1.2, strokeLinejoin: "round" }) }));
}
/** An issue: a ring around a dot. */
function IssueGlyph() {
    return (_jsxs("svg", { width: 16, height: 16, viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true", children: [_jsx("circle", { cx: "8", cy: "8", r: "6", stroke: "currentColor", strokeWidth: 1.3 }), _jsx("circle", { cx: "8", cy: "8", r: "1.5", fill: "currentColor" })] }));
}
/** The issue's label: `#n` within the change request's repository, else `owner/name#n`. */
function issueLabel(issue, snapshot) {
    const { owner, name } = snapshot.ref.repository;
    const same = issue.repository.owner.toLowerCase() === owner.toLowerCase()
        && issue.repository.name.toLowerCase() === name.toLowerCase();
    return same ? `#${issue.number}` : `${issue.repository.owner}/${issue.repository.name}#${issue.number}`;
}
/**
 * Render the issues linked to the change request, which the host closes once it merges, as one row of links, each
 * named by its number with its title in a tooltip, or nothing without one. More issues than the provider read end the
 * row with a note.
 * @param props - the snapshot, the link action, and copy.
 * @returns the row, or null.
 */
export function IssuesRow({ snapshot, openLink, t }) {
    if (snapshot.closingIssues.length === 0)
        return null;
    const links = snapshot.closingIssues.map((issue, index) => {
        const label = issueLabel(issue, snapshot);
        return (_jsxs("span", { children: [index > 0 && t('issues.separator'), _jsx(Tooltip, { label: issue.title, side: "top", delayMs: 500, children: _jsx("a", { className: overview.issue, href: issue.url, target: "_blank", rel: "noreferrer", "data-state": issue.state, "aria-label": t('issues.aria', { label, title: issue.title }), onClick: (event) => {
                            event.preventDefault();
                            openLink(issue.url);
                        }, children: label }) })] }, issue.url));
    });
    return (_jsx("div", { className: css.row, "data-forge-closing-issues": "", children: _jsx(RowParts, { label: undefined, icon: _jsx(IssueGlyph, {}), opens: false, value: _jsxs(_Fragment, { children: [t('issues.label'), ' ', links, snapshot.closingIssuesTruncated && t('issues.more')] }) }) }));
}
//# sourceMappingURL=ChangeRequestOverview.js.map