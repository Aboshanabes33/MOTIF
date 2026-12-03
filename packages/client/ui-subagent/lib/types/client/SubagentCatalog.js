import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Subagent catalog tree shared by the Session panel section and the breadcrumb switcher. */
import { useEffect, useRef, useState } from 'react';
import { HoverCard, IconCheckOutlineRegular, IconChevronRightOutlineRegular, IconRefreshOutlineRegular, StateDot, Tooltip, } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './SubagentCatalog.module.css';
/**
 * List the focusable rows of a catalog tree in display order.
 * @param root - the tree or an element that contains it.
 * @returns the rows that accept focus.
 */
export function treeItems(root) {
    return Array.from(root.querySelectorAll('[role="treeitem"]:not([aria-disabled="true"])'));
}
/** Compact token count shared in shape with the conversation stats strip. */
function formatTokens(value, t) {
    const scaled = (next) => next >= 100
        ? String(Math.round(next))
        : String(Math.round(next * 10) / 10);
    if (value < 1_000)
        return String(value);
    if (value < 1_000_000)
        return t('tokens.thousand', { value: scaled(value / 1_000) });
    return t('tokens.million', { value: scaled(value / 1_000_000) });
}
/** Sum the four disjoint durable provider-usage buckets. */
function tokenTotal(usage) {
    return usage === undefined
        ? undefined
        : usage.uncachedInputTokens + usage.outputTokens
            + usage.cacheReadTokens + usage.cacheWriteTokens;
}
/** Exact whole-second active-turn duration for one catalog row. */
function activityDuration(summary, activity, now) {
    if (summary === undefined)
        return undefined;
    const timing = summary.projectionValues?.subagentTiming;
    if (timing === undefined)
        return undefined;
    if (timing.active === undefined)
        return timing.settledMs;
    const end = activity === 'running'
        ? now
        : timing.active.through;
    return timing.settledMs + Math.max(0, end - timing.active.since);
}
function splitDuration(ms) {
    const totalSeconds = Math.floor(Math.max(0, ms) / 1_000);
    const totalMinutes = Math.floor(totalSeconds / 60);
    const totalHours = Math.floor(totalMinutes / 60);
    return {
        seconds: totalSeconds % 60,
        minutes: totalMinutes % 60,
        hours: totalHours % 24,
        days: Math.floor(totalHours / 24),
        totalMinutes,
        totalHours,
    };
}
/** Format a duration with decreasing visual precision at larger scales. */
function formatDuration(ms, t) {
    const { seconds, minutes, hours, days, totalMinutes, totalHours } = splitDuration(ms);
    if (days >= 365) {
        const years = Math.floor(days / 365);
        const months = Math.floor((days % 365) / 30);
        return months === 0
            ? t('duration.years', { years })
            : t('duration.yearsMonths', { years, months });
    }
    if (days >= 30) {
        const months = Math.floor(days / 30);
        const remainingDays = days % 30;
        return remainingDays === 0
            ? t('duration.months', { months })
            : t('duration.monthsDays', { months, days: remainingDays });
    }
    if (days > 0) {
        return hours === 0
            ? t('duration.days', { days })
            : t('duration.daysHours', { days, hours });
    }
    if (totalHours > 0) {
        return t('duration.hours', {
            hours: totalHours,
            minutes: String(minutes).padStart(2, '0'),
            seconds: String(seconds).padStart(2, '0'),
        });
    }
    if (totalMinutes > 0) {
        return t('duration.minutes', {
            minutes: totalMinutes,
            seconds: String(seconds).padStart(2, '0'),
        });
    }
    return t('duration.seconds', { seconds });
}
/** Preserve exact whole seconds for hover and accessible naming. */
function formatExactDuration(ms, t) {
    const { seconds, minutes, hours, days } = splitDuration(ms);
    return days === 0
        ? formatDuration(ms, t)
        : t('duration.exactDays', {
            days,
            hours: String(hours).padStart(2, '0'),
            minutes: String(minutes).padStart(2, '0'),
            seconds: String(seconds).padStart(2, '0'),
        });
}
/** Render catalog loading without inventing child membership. */
function CatalogLoadingRows({ t }) {
    return _jsx("div", { className: css.notice, children: t('loading.label') });
}
/** Only confirmed child membership exposes a branch disclosure. */
function canExpandCatalog(entry, catalogs, summaries) {
    return entry.mode !== 'external' && (catalogs[entry.id]?.entries.length ?? 0) > 0
        && summaries[entry.id]?.formatStatus !== 'migration-required'
        && catalogs[entry.id]?.state !== 'migration-required';
}
/** The agent name unique among the row's siblings, or the Session ID for entries recorded without one. */
/**
 * Name a catalog entry when it has no description.
 * @param entry - catalog entry.
 * @returns the entry's display name.
 */
export function entryName(entry) {
    return entry.mode === 'continuable' || entry.mode === 'external' ? entry.name ?? entry.id : entry.id;
}
/** Only a local child's last closed, normally completed turn receives the completed marker. */
function completedEntry(entry, summary) {
    return entry.mode !== 'external' && entry.activity === 'inactive'
        && summary?.projectionValues?.subagentTiming?.lastTurnCompleted === true;
}
/** Count direct catalog members without treating external or other inactive entries as completed. */
function catalogProgress(entries, summaries, t) {
    let completed = 0;
    let active = 0;
    let inactive = 0;
    let external = 0;
    for (const entry of entries) {
        if (entry.mode === 'external')
            external++;
        else if (entry.activity === 'running')
            active++;
        else if (completedEntry(entry, summaries[entry.id]))
            completed++;
        else
            inactive++;
    }
    return [
        ...completed > 0 ? [t('progress.completed', { count: completed })] : [],
        ...active > 0 ? [t('progress.active', { count: active })] : [],
        ...inactive > 0 ? [t('progress.inactive', { count: inactive })] : [],
        ...external > 0 ? [t('progress.external', { count: external })] : [],
    ].join('\u2002·\u2002');
}
/** Render one catalog level and recurse only through explicitly expanded rows. */
function CatalogRows({ parentSessionId, currentSessionId, catalog, catalogs, summaries, expanded, level, openChild, openChildAside, refreshProjection, toggleBranch, closeCatalog, panelDetails, t, }) {
    const dense = panelDetails !== undefined;
    const [now, setNow] = useState(() => Date.now());
    const running = catalog.entries.some(entry => entry.activity === 'running');
    useEffect(() => {
        if (!running)
            return;
        const timer = setInterval(() => { setNow(Date.now()); }, 1_000);
        return () => { clearInterval(timer); };
    }, [running]);
    const emptyLoading = catalog.state === 'loading' && catalog.entries.length === 0;
    const reserveDisclosure = catalog.entries.some(entry => canExpandCatalog(entry, catalogs, summaries));
    return (_jsxs(_Fragment, { children: [catalog.state === 'idle' && catalog.entries.length === 0 && (_jsx("div", { className: css.notice, children: t('load.idle') })), emptyLoading && (_jsx(CatalogLoadingRows, { t: t })), catalog.state === 'error' && (_jsxs("div", { className: css.error, children: [_jsx("span", { children: catalog.error?.message ?? t('load.error') }), _jsxs("button", { type: "button", className: css.refresh, onClick: () => { refreshProjection(parentSessionId); }, children: [_jsx(IconRefreshOutlineRegular, { size: 14 }), t('retry')] })] })), catalog.entries.map((entry) => {
                const external = entry.mode === 'external';
                const childCatalog = catalogs[entry.id];
                const isCurrent = entry.id === currentSessionId;
                const requiresOpening = summaries[entry.id]?.formatStatus === 'migration-required'
                    || childCatalog?.state === 'migration-required';
                const canExpand = canExpandCatalog(entry, catalogs, summaries);
                const isExpanded = canExpand && expanded.has(entry.id);
                const summary = summaries[entry.id];
                const description = entry.label || summary?.title;
                const name = entryName(entry);
                const primaryLabel = description || name;
                const secondaryLabel = description ? name : undefined;
                const mode = external ? t('mode.external') : entry.mode === 'unknown' ? t('mode.unknown')
                    : entry.mode === 'one-shot' ? t('mode.oneShot') : t('mode.continuable');
                const completed = completedEntry(entry, summary);
                const activity = external ? undefined : entry.activity === 'running'
                    ? t('activity.running')
                    : completed
                        ? t('activity.completed')
                        : t('activity.inactive');
                const secondary = [secondaryLabel, mode, activity]
                    .filter(value => value !== undefined)
                    .join(' · ');
                const totalTokens = tokenTotal(summary?.projectionValues?.tokenUsage);
                const durationMs = activityDuration(summary, entry.activity, now);
                const tokenMetric = totalTokens === undefined
                    ? undefined
                    : t('tokens.total', { value: formatTokens(totalTokens, t) });
                const durationMetric = durationMs === undefined
                    ? undefined
                    : {
                        compact: formatDuration(durationMs, t),
                        exact: formatExactDuration(durationMs, t),
                    };
                const metrics = [tokenMetric, durationMetric?.exact]
                    .filter(value => value !== undefined)
                    .join(' · ');
                const dotState = entry.activity === 'running' ? 'ongoing' : completed ? 'done' : 'idle';
                const open = () => {
                    if (external)
                        return;
                    openChild({
                        parentSessionId,
                        childSessionId: entry.id,
                        mode: entry.mode,
                    });
                    closeCatalog();
                };
                const handleKey = (event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        event.stopPropagation();
                        open();
                    }
                    else if ((event.key === 'ArrowRight' && canExpand && !isExpanded)
                        || (event.key === 'ArrowLeft' && isExpanded)) {
                        event.preventDefault();
                        event.stopPropagation();
                        toggleBranch(entry.id);
                    }
                };
                const toggle = (event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    toggleBranch(entry.id);
                };
                const row = (_jsxs("div", { role: "treeitem", tabIndex: external ? -1 : 0, "aria-disabled": external || undefined, "aria-level": level, "aria-current": isCurrent || undefined, "aria-label": [primaryLabel, secondary, metrics].filter(value => value !== '').join(' '), ...canExpand ? { 'aria-expanded': isExpanded } : {}, className: css.row, onClick: open, onKeyDown: handleKey, children: [!canExpand
                            ? reserveDisclosure && _jsx("span", { className: css.disclosureSpace })
                            : (_jsx("button", { type: "button", tabIndex: -1, className: `${css.disclosure} ${isExpanded ? css.disclosureOpen : ''}`, "aria-label": t(isExpanded ? 'branch.collapse' : 'branch.expand', { label: primaryLabel }), onClick: toggle, children: _jsx(IconChevronRightOutlineRegular, {}) })), _jsxs("div", { className: css.clickarea, children: [_jsx("span", { className: css.rowActivitySlot, children: _jsx(StateDot, { state: dotState }) }), _jsxs("span", { className: css.content, children: [_jsx("span", { className: `${css.label} ${isCurrent ? css.currentLabel : ''}`, children: primaryLabel }), !dense && secondaryLabel !== undefined && (_jsx("span", { className: css.secondaryLabel, children: secondaryLabel }))] }), dense
                                    ? durationMetric !== undefined && _jsx("span", { className: css.duration, children: durationMetric.compact })
                                    : metrics !== '' && (_jsxs("span", { className: css.metrics, children: [tokenMetric !== undefined && _jsx("span", { className: css.metricToken, children: tokenMetric }), durationMetric !== undefined && (_jsx("span", { className: css.metricDuration, children: durationMetric.compact }))] })), isCurrent
                                    ? (_jsx("span", { className: `${css.sidebarSpace} ${css.currentCheck}`, "aria-hidden": true, "data-subagent-current": true, children: _jsx(IconCheckOutlineRegular, { size: 16 }) }))
                                    : external ? _jsx("span", { className: css.sidebarSpace }) : (_jsx(Tooltip, { label: t('open.sidebar'), delayMs: 500, side: "bottom", align: "end", children: _jsx("button", { type: "button", className: css.sidebarButton, "aria-label": t('open.sidebar.aria', { label: primaryLabel }), onClick: (event) => {
                                                event.preventDefault();
                                                event.stopPropagation();
                                                openChildAside({ parentSessionId, childSessionId: entry.id, mode: entry.mode });
                                                closeCatalog();
                                            }, onKeyDown: (event) => { event.stopPropagation(); }, children: _jsx(IconChevronRightOutlineRegular, {}) }) }))] })] }));
                const details = panelDetails?.({
                    title: primaryLabel,
                    lines: secondaryLabel === undefined ? [] : [t('hover.owner', { name: secondaryLabel })],
                    status: { state: dotState, label: [activity, mode].filter(value => value !== undefined).join(' · ') },
                    facts: [
                        ...tokenMetric === undefined ? [] : [{ kind: 'tokens', label: tokenMetric }],
                        ...durationMetric === undefined ? [] : [{ kind: 'duration', label: durationMetric.exact }],
                    ],
                });
                return (_jsxs("div", { className: css.node, children: [dense ? _jsx(HoverCard, { grouped: true, anchor: row, content: details }) : row, !isExpanded && !external && !requiresOpening && childCatalog?.state === 'error' && (_jsxs("div", { className: css.error, role: "alert", children: [_jsx("span", { children: t('load.error') }), _jsxs("button", { type: "button", className: css.refresh, onClick: () => { refreshProjection(entry.id); }, children: [_jsx(IconRefreshOutlineRegular, { size: 14 }), t('retry')] })] })), childCatalog !== undefined && isExpanded && (_jsx("div", { role: "group", className: css.children, children: _jsx(CatalogRows, { parentSessionId: entry.id, currentSessionId: currentSessionId, catalog: childCatalog, catalogs: catalogs, summaries: summaries, expanded: expanded, level: level + 1, openChild: openChild, openChildAside: openChildAside, refreshProjection: refreshProjection, toggleBranch: toggleBranch, closeCatalog: closeCatalog, panelDetails: panelDetails, t: t }) }))] }, entry.id));
            })] }));
}
/**
 * Build every held Session's catalog from its projection and live status.
 * @param projections - projection snapshots by Session.
 * @param summaries - Session list rows by id.
 * @param statuses - live Session statuses.
 * @returns catalogs keyed by parent Session.
 */
export function deriveCatalogs(projections, summaries, statuses) {
    return Object.fromEntries(Object.entries(projections).map(([id, snapshot]) => {
        const projected = snapshot.values.subagentCatalog;
        const state = snapshot.state === 'idle'
            ? projected === undefined ? 'idle' : 'ready'
            : snapshot.state === 'migration-required' && projected !== undefined ? 'ready' : snapshot.state;
        return [id, {
                state,
                error: snapshot.error,
                entries: (projected ?? []).map(entry => ({
                    ...entry,
                    activity: (statuses.get(entry.id)?.running ?? summaries[entry.id]?.running) === true
                        ? 'running' : 'inactive',
                })),
            }];
    }));
}
/**
 * The direct subagents of `catalog`'s Session plus progress, as one phrase such as "2 of 3 done".
 * @param catalog - catalog whose entries are counted.
 * @param summaries - Session list rows by id.
 * @param t - subagent copy.
 * @returns the progress phrase, or an empty string without entries.
 */
export function progressOf(catalog, summaries, t) {
    return catalogProgress(catalog.entries, summaries, t);
}
/**
 * Bind catalog preparation as a fire-and-forget level read; a rejection is
 * logged, and the next activation or retry prepares the level again.
 * @param prepareCatalog - the injected catalog action.
 * @returns a callback that prepares one level.
 */
export function levelPreparer(prepareCatalog) {
    return (sessionId) => {
        void prepareCatalog(sessionId).catch((error) => {
            console.error('[ui-subagent] catalog discovery failed:', error);
        });
    };
}
/**
 * Render a subagent tree with expandable branches and roving arrow-key focus.
 * A row offers expansion only after its own catalog has entries; expanding it
 * prepares that level, and collapsing a branch also collapses its descendants.
 * @param props - catalog data, actions, and copy.
 * @returns the tree.
 */
export function CatalogTree({ rootSessionId, currentSessionId, catalog, catalogs, summaries, openChild, openChildAside, prepareLevel, onOpened, focusFirst = false, panelDetails, t, }) {
    const [expanded, setExpanded] = useState(() => new Set());
    const treeRef = useRef(null);
    useEffect(() => {
        // Effects run after commit, when the tree element is attached.
        if (focusFirst)
            treeItems(treeRef.current)[0]?.focus();
    }, [focusFirst]);
    const closeBranch = (root) => {
        const closing = new Set();
        const visit = (parentSessionId) => {
            if (closing.has(parentSessionId) || !expanded.has(parentSessionId))
                return;
            closing.add(parentSessionId);
            for (const entry of catalogs[parentSessionId]?.entries ?? [])
                visit(entry.id);
        };
        visit(root);
        setExpanded(current => new Set([...current].filter(id => !closing.has(id))));
    };
    const toggleBranch = (childSessionId) => {
        if (expanded.has(childSessionId)) {
            closeBranch(childSessionId);
            return;
        }
        setExpanded(current => new Set(current).add(childSessionId));
        prepareLevel(childSessionId);
    };
    const navigate = (event) => {
        const items = treeItems(event.currentTarget);
        const index = items.indexOf(document.activeElement);
        const focusAt = (next) => { items[(next + items.length) % items.length]?.focus(); };
        if (items.length === 0)
            return;
        if (event.key === 'Home')
            focusAt(0);
        else if (event.key === 'End')
            focusAt(items.length - 1);
        else if (event.key === 'ArrowDown')
            focusAt(index + 1);
        else if (event.key === 'ArrowUp')
            focusAt(index < 0 ? items.length - 1 : index - 1);
        else
            return;
        event.preventDefault();
    };
    return (_jsx("div", { ref: treeRef, role: "tree", "aria-label": t('tree.aria'), onKeyDown: navigate, children: _jsx(CatalogRows, { parentSessionId: rootSessionId, currentSessionId: currentSessionId, catalog: catalog, catalogs: catalogs, summaries: summaries, expanded: expanded, level: 1, openChild: openChild, openChildAside: openChildAside, refreshProjection: prepareLevel, toggleBranch: toggleBranch, closeCatalog: onOpened, panelDetails: panelDetails, t: t }) }));
}
//# sourceMappingURL=SubagentCatalog.js.map