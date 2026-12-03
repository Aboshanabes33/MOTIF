import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { HoverCard, HoverCardGroup, IconChevronDownOutlineRegular, IconStopFillRegular, MarqueeText, StateDot, TerminalBlock, Tooltip, useHoverMarquee, } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './JobsSection.module.css';
/** Stable empty list so a session with no jobs keeps one array identity. */
const NO_JOBS = [];
/** Rows a group shows before its fold control holds the rest back. */
const FOLD_LIMIT = 5;
/** How long an armed kill waits for its confirming press before disarming. */
const KILL_ARM_MS = 3_000;
/** How long a failed kill keeps its hint before the button resets. */
const KILL_FAILED_MS = 4_000;
function isLive(job) {
    return job.status === 'running' || job.status === 'stopping';
}
/**
 * Whether the row offers an output panel: every live job (its output may
 * still arrive) and a settled one that left retained output behind.
 */
function isObservable(job) {
    return isLive(job) || job.output.total > 0;
}
/** The one-line qualifier beside the status: live progress while running, the terminal reason once settled. */
function jobDetail(job) {
    return job.progress ?? job.detail;
}
/** Closed-union exhaustiveness fence for the wire status set. */
/* v8 ignore next 3 -- closed-union backstop; only reached if a status is forged */
function assertNever(value) {
    throw new Error(`unhandled job status: ${JSON.stringify(value)}`);
}
/**
 * Status marker semantics. `stopping` and `killed` share the attention color:
 * both mean the work ended (or is ending) on request rather than on its own.
 * So does a job that finished with a nonzero exit code: the command reported a
 * failure, while `failed` means the job itself broke.
 */
function dotState(job) {
    switch (job.status) {
        case 'running': return 'ongoing';
        case 'stopping': return 'warning';
        case 'completed': return job.exitCode === undefined || job.exitCode === 0 ? 'done' : 'warning';
        case 'killed': return 'warning';
        case 'failed': return 'error';
        /* v8 ignore next -- closed wire status union */
        default: return assertNever(job.status);
    }
}
function statusLabel(status, t) {
    switch (status) {
        case 'running': return t('status.running');
        case 'stopping': return t('status.stopping');
        case 'completed': return t('status.completed');
        case 'killed': return t('status.killed');
        case 'failed': return t('status.failed');
        /* v8 ignore next -- closed wire status union */
        default: return assertNever(status);
    }
}
/**
 * Elapsed time in at most two adjacent units. A job that outlives an hour is
 * already exceptional, so hours is the widest unit — beyond that the figure
 * stays in hours rather than growing a day/month vocabulary no producer
 * currently reaches.
 */
function formatDuration(elapsedMs, t) {
    const total = Math.max(0, Math.floor(elapsedMs / 1_000));
    const seconds = total % 60;
    const minutes = Math.floor(total / 60) % 60;
    const hours = Math.floor(total / 3_600);
    if (hours > 0)
        return t('duration.hours', { hours, minutes });
    if (minutes > 0)
        return t('duration.minutes', { minutes, seconds });
    return t('duration.seconds', { seconds });
}
/** Localized display copy for the embedded terminal panel. */
function terminalLabels(t) {
    return {
        commandLine: line => t('terminal.commandLine', { n: line }),
        // The labels contract requires exit-fact formatters, but this panel never
        // passes exit facts, so TerminalBlock never invokes them.
        /* v8 ignore next */
        signal: signal => t('terminal.signal', { signal }),
        /* v8 ignore next */
        exitCode: code => t('terminal.exitCode', { code }),
        noExitCode: t('terminal.noExitCode'),
        running: t('terminal.running'),
        failed: t('terminal.failed'),
        done: t('terminal.done'),
        copy: t('terminal.copy'),
        copied: t('terminal.copied'),
        noOutput: t('terminal.noOutput'),
        collapseAria: t('terminal.collapseAria'),
        collapse: t('terminal.collapse'),
        // The panel never caps lines (it scrolls), so the fold controls that
        // would invoke these stay unrendered.
        /* v8 ignore next */
        expandAria: hidden => t('terminal.expandAria', { n: hidden }),
        /* v8 ignore next */
        expand: hidden => t('terminal.expand', { n: hidden }),
    };
}
/**
 * Live rows first, the most recently started first, then settled rows
 * newest-first, so the rows a group holds back past its limit are its oldest.
 * Two rows that settled in the same millisecond fall back to start order, so
 * the sort never depends on the host's map iteration.
 */
function ordered(jobs) {
    return [...jobs].sort((left, right) => {
        const liveLeft = isLive(left);
        if (liveLeft !== isLive(right))
            return liveLeft ? -1 : 1;
        if (liveLeft)
            return right.startedAt - left.startedAt;
        const finished = (right.finishedAt ?? right.startedAt) - (left.finishedAt ?? left.startedAt);
        return finished !== 0 ? finished : left.startedAt - right.startedAt;
    });
}
/** One job row plus, when observable and expanded, its live output panel. */
function JobItem({ job, view, expanded, now, onToggle, kill, renderFactorySlot, t }) {
    const live = isLive(job);
    const status = statusLabel(job.status, t);
    const detail = jobDetail(job);
    const observable = isObservable(job);
    const labels = useMemo(() => terminalLabels(t), [t]);
    const elapsed = live ? now - job.startedAt : (job.finishedAt ?? job.startedAt) - job.startedAt;
    const duration = formatDuration(elapsed, t);
    const labelRef = useRef(null);
    const marquee = useHoverMarquee(labelRef);
    const summaryId = useId();
    // The stop control names its action in its own tooltip, so the row's hover card stays closed while the pointer is on it.
    const [onStop, setOnStop] = useState(false);
    const state = detail ?? status;
    // The row shows the command alone; the kind and state reach assistive technology here and sighted users in the hover card.
    const body = (_jsxs(_Fragment, { children: [_jsx("span", { className: css.glyph, children: _jsx(StateDot, { state: dotState(job) }) }), _jsx(MarqueeText, { ref: labelRef, className: css.label, "data-job-label": "", children: job.label }), _jsx("span", { id: summaryId, className: css.visuallyHidden, children: `${job.kind} · ${state}` }), _jsx("span", { className: css.duration, children: duration })] }));
    // The tooltip names the action alone, since the command can run to many lines; the accessible name keeps the command
    // to tell the rows' buttons apart.
    const killTitle = kill?.state === 'armed' ? t('kill.confirm') : kill?.state === 'failed' ? t('kill.failed') : t('kill.stop');
    const killName = kill?.state === 'armed' || kill?.state === 'failed' ? killTitle : t('kill.stopAria', { label: job.label });
    return (_jsxs("li", { className: css.item, children: [_jsx(HoverCard, { grouped: true, disabled: onStop && kill !== undefined, content: renderFactorySlot('conversation.session.panel.details', {
                    lines: [job.kind],
                    status: { state: dotState(job), label: state },
                    facts: [{ kind: 'duration', label: duration }],
                }), anchor: (_jsxs("div", { className: observable ? `${css.rowLine} ${css.rowInteractive}` : css.rowLine, "data-job-row": "", ...marquee, children: [observable
                            ? (_jsx("button", { type: "button", className: css.row, "aria-expanded": expanded, "aria-label": t(expanded ? 'row.collapseAria' : 'row.expandAria', { label: job.label }), "aria-describedby": summaryId, onClick: onToggle, children: body }))
                            : _jsx("span", { className: css.row, children: body }), kill !== undefined
                            ? (_jsx(Tooltip, { label: killTitle, side: "bottom", align: "end", delayMs: 500, portal: true, children: _jsxs("button", { type: "button", className: kill.state === 'armed'
                                        ? `${css.stop} ${css.stopArmed}`
                                        : kill.state === 'failed' ? `${css.stop} ${css.stopFailed}` : css.stop, "data-kill-state": kill.state, disabled: kill.state === 'pending', "aria-label": killName, onPointerEnter: () => { setOnStop(true); }, onPointerLeave: () => { setOnStop(false); }, onClick: kill.onPress, children: [_jsx(IconStopFillRegular, { size: 12 }), kill.state === 'armed' ? _jsx("span", { className: css.stopLabel, children: t('kill.confirmAction') }) : null] }) }))
                            : null, _jsx("span", { className: css.chevron, "aria-hidden": "true", children: observable ? _jsx(IconChevronDownOutlineRegular, { size: 14, className: expanded ? css.chevronOpen : undefined }) : null })] })) }), expanded && view !== undefined
                ? (_jsxs("div", { className: css.panel, children: [view.gapBefore ? _jsx("div", { className: css.notice, children: t('output.gap') }) : null, view.error !== undefined
                            ? _jsx("div", { className: `${css.notice} ${css.noticeError}`, children: t('output.error', { error: view.error }) })
                            : null, _jsx(TerminalBlock, { command: job.label, output: view.text, running: live, copyText: job.label, 
                            // The row above the panel already carries the state dot.
                            runStateDot: false, 
                            // The panel scrolls its output (a stylesheet height cap) instead
                            // of collapsing the middle.
                            maxLines: Number.POSITIVE_INFINITY, labels: labels })] }))
                : null] }));
}
/**
 * Session panel section for this session's background jobs. Mounting it keeps
 * the session's roster stream open; it renders nothing until the session can
 * see at least one job, so the panel hides the section with its title. Live
 * rows come first; settled rows fold under a count that expands and clears
 * client-side. Each of the two groups shows five rows and then a fold control
 * that shows the rest, once that holds back two rows or more; the choice is
 * kept per Session. Expanding an observable row (a live job, or a settled one
 * with retained output) starts its observation stream, and collapsing it or
 * folding it out of the list stops it — output only flows while someone is
 * watching. A running row carries a two-press stop button that requests a
 * human kill through the job controller.
 * @param props - runtime slot currency, the jobs snapshot hook, the roster,
 *   observation, and kill controls, the fold store, and the namespace translator.
 * @returns the job list, or null when there is nothing to show.
 */
export function JobsSection({ sessionId, useJobs, watchRows, observe, killJob, useStore, actions, renderFactorySlot, t, useAccess, }) {
    // The stop control follows job/kill; a reader that may list a job but not stop it sees the row only.
    const mayKill = useAccess('job/kill');
    const jobs = useJobs(state => state.rows[sessionId]) ?? NO_JOBS;
    const observedViews = useJobs(state => state.observed);
    const [expandedKey, setExpandedKey] = useState(undefined);
    const [now, setNow] = useState(() => Date.now());
    // Settled-section fold: the user's choice, kept per Session, wins; before one,
    // the tail folds only while live work exists (a settled-only list opens expanded).
    const settledOpen = useStore(state => state.settledOpen);
    // Rows the user cleared from the settled tail (client-side hide only; the
    // registry keeps its records and a later settlement reappears normally).
    const cleared = useStore(state => state.cleared);
    const unfolded = useStore(state => state.unfolded);
    // One kill affordance advances at a time: arming a row disarms any other.
    const [killPhase, setKillPhase] = useState(undefined);
    const rows = useMemo(() => ordered(jobs), [jobs]);
    const liveRows = useMemo(() => rows.filter(isLive), [rows]);
    const settledRows = useMemo(() => rows.filter(job => !isLive(job) && cleared[String(job.id)] !== true), [rows, cleared]);
    const settledExpanded = settledOpen ?? liveRows.length === 0;
    // Folding holds back two rows or more, since the fold control takes a row itself.
    const liveFoldable = liveRows.length > FOLD_LIMIT + 1;
    const shownLive = liveFoldable && !unfolded.live ? liveRows.slice(0, FOLD_LIMIT) : liveRows;
    const settledFoldable = settledRows.length > FOLD_LIMIT + 1;
    const openSettled = settledExpanded ? settledRows : NO_JOBS;
    const shownSettled = settledFoldable && !unfolded.settled ? openSettled.slice(0, FOLD_LIMIT) : openSettled;
    // The roster follows the mounted section: one stream while it lives, released with it.
    useEffect(() => watchRows(sessionId), [sessionId, watchRows]);
    // The clock only runs while the list shows something that moves.
    useEffect(() => {
        if (liveRows.length === 0)
            return;
        setNow(Date.now());
        const timer = setInterval(() => { setNow(Date.now()); }, 1_000);
        return () => { clearInterval(timer); };
    }, [liveRows.length]);
    // Observation follows visibility: the stream opens when an observable panel
    // expands and closes when it collapses, its row folds out of the list, or
    // the section unmounts.
    const expandedRow = expandedKey === undefined
        ? undefined
        : [...shownLive, ...shownSettled].find(job => String(job.id) === expandedKey);
    const activeJob = expandedRow !== undefined && isObservable(expandedRow) ? expandedRow.id : undefined;
    useEffect(() => {
        if (activeJob === undefined)
            return;
        return observe(sessionId, activeJob);
    }, [sessionId, activeJob, observe]);
    // An armed kill disarms on a timer, and a failed one clears its hint; the
    // pending phase instead waits for the RPC (or the row's own status flip).
    // The cleanup clears the timer on every phase change, so a firing timer
    // always describes the current phase and may reset unconditionally.
    useEffect(() => {
        if (killPhase === undefined || killPhase.state === 'pending')
            return;
        const timer = setTimeout(() => { setKillPhase(undefined); }, killPhase.state === 'armed' ? KILL_ARM_MS : KILL_FAILED_MS);
        return () => { clearTimeout(timer); };
    }, [killPhase]);
    // A phase whose row stopped being killable (settled, stopping, removed)
    // has no button to describe any more.
    const killable = killPhase !== undefined
        && rows.some(job => String(job.id) === killPhase.key && job.status === 'running');
    if (killPhase !== undefined && !killable)
        setKillPhase(undefined);
    const pressKill = (job) => {
        const key = String(job.id);
        if (killPhase?.key !== key || killPhase.state !== 'armed') {
            setKillPhase({ key, state: 'armed' });
            return;
        }
        setKillPhase({ key, state: 'pending' });
        void killJob(sessionId, key).then((ok) => {
            // An admitted kill stays pending: the unary response (HTTP) and the jobs
            // frames (control stream) have no cross-carrier ordering, so re-enabling
            // here could offer a duplicate kill while the row still reads `running`.
            // The authoritative jobs frame flips the row to `stopping`, which removes
            // the button and clears the phase above.
            setKillPhase(current => current?.key === key && !ok
                ? { key, state: 'failed' }
                : current);
        });
    };
    if (liveRows.length + settledRows.length === 0)
        return null;
    const clearSettled = () => {
        actions.cleared(settledRows.map(job => String(job.id)));
        if (expandedKey !== undefined && settledRows.some(job => String(job.id) === expandedKey)) {
            setExpandedKey(undefined);
        }
    };
    const item = (job) => (_jsx(JobItem, { job: job, view: isObservable(job) ? observedViews[String(job.id)] : undefined, expanded: expandedKey === String(job.id), now: now, onToggle: () => {
            setExpandedKey(current => current === String(job.id) ? undefined : String(job.id));
        }, renderFactorySlot: renderFactorySlot, ...job.status === 'running' && mayKill
            ? {
                kill: {
                    state: killPhase?.key === String(job.id) ? killPhase.state : 'idle',
                    onPress: () => { pressKill(job); },
                },
            }
            : {}, t: t }, String(job.id)));
    /** The fold control of one group, as the group's last row. */
    const fold = (group, hidden) => {
        const label = unfolded[group] ? t('fold.less') : t(`${group}.more`, { count: hidden });
        return (_jsx("li", { className: css.item, children: renderFactorySlot('conversation.session.panel.fold', {
                expanded: unfolded[group],
                label,
                name: t(`${group}.foldName`, { label }),
                onToggle: () => { actions.unfoldedSet(group, !unfolded[group]); },
            }) }, `fold-${group}`));
    };
    return (_jsx(HoverCardGroup, { children: _jsxs("ul", { className: css.list, "data-jobs-section": "", children: [shownLive.map(item), liveFoldable ? fold('live', liveRows.length - FOLD_LIMIT) : null, settledRows.length > 0
                    ? (_jsxs("li", { className: css.sectionHeader, children: [_jsxs("button", { type: "button", className: css.sectionToggle, "aria-expanded": settledExpanded, onClick: () => { actions.settledOpened(!settledExpanded); }, children: [t('section.settledCount', { count: settledRows.length }), _jsx(IconChevronDownOutlineRegular, { size: 14, className: settledExpanded ? `${css.sectionChevron} ${css.sectionChevronOpen}` : css.sectionChevron })] }), _jsx("button", { type: "button", className: css.sectionClear, onClick: clearSettled, children: t('section.clear') })] }))
                    : null, shownSettled.map(item), settledExpanded && settledFoldable ? fold('settled', settledRows.length - FOLD_LIMIT) : null] }) }));
}
/**
 * Show on the panel toggle that the Session's background jobs run while the
 * panel does not show them. The toggle stays mounted while the section does
 * not, so this keeps the Session's roster stream open itself; the client
 * service counts its watchers.
 * @param props - Session values, the jobs snapshot hook, the roster control, whether the panel shows, and copy.
 * @returns the dot with its name for assistive technology, or null with nothing to report.
 */
export function JobsRunningIndicator({ sessionId, panelShown, useJobs, watchRows, t }) {
    const running = useJobs(state => (state.rows[sessionId] ?? NO_JOBS).filter(isLive).length);
    useEffect(() => watchRows(sessionId), [sessionId, watchRows]);
    if (panelShown || running === 0)
        return null;
    return (_jsx("span", { className: css.runningIndicator, "data-jobs-running": "", children: _jsx("span", { className: css.visuallyHidden, children: t('indicator.running', { count: running }) }) }));
}
//# sourceMappingURL=JobsSection.js.map