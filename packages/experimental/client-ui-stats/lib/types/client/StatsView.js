import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Statistics view entry: scrolling table, paging state, and footer controls. */
import { useEffect, useLayoutEffect, useRef, useState, } from 'react';
import { SegmentedControl, Switch } from '@deepseek-ai/dsh-client-ui-primitives';
import { aggregateTotals, turnContext } from "./stats-aggregate.js";
import { isNumber } from "./stats-usage.js";
import { totalsFromProjections } from "./stats-totals.js";
import css from './stats.module.css';
import { COLUMNS, EMPTY_STEP_VIEW, LOAD_OLDER_THRESHOLD, TableButton, TotalsRow, createViewState, defaultTurnOpen, isTimeRunning, totalSpan, turnRows, } from "./StatsTable.js";
/**
 * Render the Statistics table of the current conversation view target. The
 * table owns the viewport scroll: reaching the top asks the injected loader
 * for one older page while the already published turns stay in place.
 * @param props - composed conversation View props: the stats snapshot hook, the older-page loader, and the locale seat.
 * @returns the scrolling table, its empty state, and the expand/collapse footer.
 */
export function StatsView(props) {
    const { useStats, t, loadOlder, loadImage, useProjection, cancel } = props;
    const snapshot = useStats(value => value);
    const [view, setView] = useState(createViewState);
    const [now, setNow] = useState(() => Date.now());
    const [loading, setLoading] = useState(false);
    const [exhausted, setExhausted] = useState(false);
    const [loadFailed, setLoadFailed] = useState(false);
    const [visibleTurns, setVisibleTurns] = useState(() => new Set());
    const scrollRef = useRef(null);
    const loadingRef = useRef(false);
    const pendingPrepend = useRef(null);
    const initialized = useRef(false);
    const autoLoaded = useRef(false);
    const turns = snapshot.turns;
    const firstTurn = turns[0]?.turn ?? null;
    const latestTurn = turns.at(-1)?.turn ?? null;
    const isTurnOpen = (turnNumber) => view.openTurns[turnNumber] ?? defaultTurnOpen(view.mode, turnNumber, latestTurn);
    const allOpen = turns.length > 0 && turns.every(turn => isTurnOpen(turn.turn));
    const hasRunning = turns.some(turn => isTimeRunning(turn) || turn.steps.some(step => isTimeRunning(step)));
    useEffect(() => {
        if (!hasRunning)
            return undefined;
        setNow(Date.now());
        const timer = setInterval(() => { setNow(Date.now()); }, 1000);
        return () => { clearInterval(timer); };
    }, [hasRunning]);
    useEffect(() => () => { cancel(); }, [cancel]);
    // Turns compare only with the other turns in the window.
    const projectionStats = useProjection('sessionStats');
    const projectionUsage = useProjection('tokenUsage');
    const fullTotals = view.showTotals ? totalsFromProjections(projectionStats, projectionUsage) : null;
    const totals = fullTotals ?? (view.showTotals && turns.length > 0 ? aggregateTotals(turns) : null);
    const turnDeltas = new Map();
    if (view.showContextDelta) {
        let previous = null;
        for (const turn of turns) {
            const value = turnContext(turn, view.contextMode);
            if (isNumber(previous) && isNumber(value) && value !== previous)
                turnDeltas.set(turn.turn, value - previous);
            if (isNumber(value))
                previous = value;
        }
    }
    const scaleTurns = visibleTurns.size === 0 ? turns : turns.filter(turn => visibleTurns.has(turn.turn));
    const turnScale = scaleTurns.reduce((max, turn) => {
        const span = totalSpan(turn, now);
        return span !== null && span > max ? span : max;
    }, 0);
    const toggleTurn = (turnNumber) => {
        setView((current) => {
            const open = current.openTurns[turnNumber]
                ?? defaultTurnOpen(current.mode, turnNumber, latestTurn);
            return { ...current, openTurns: { ...current.openTurns, [turnNumber]: !open } };
        });
    };
    const toggleAllTurns = () => {
        setView(current => ({ ...current, openTurns: {}, mode: allOpen ? 'none' : 'all' }));
    };
    const toggleStepDetail = (turnNumber, stepNumber) => {
        setView((current) => {
            const state = current.stepViews[turnNumber] ?? EMPTY_STEP_VIEW;
            const open = { ...(state.open ?? {}) };
            open[stepNumber] = open[stepNumber] !== true;
            return {
                ...current,
                stepViews: { ...current.stepViews, [turnNumber]: { ...state, open } },
            };
        });
    };
    const patchStepView = (turnNumber, patch) => {
        setView((current) => {
            const state = current.stepViews[turnNumber] ?? EMPTY_STEP_VIEW;
            return {
                ...current,
                stepViews: { ...current.stepViews, [turnNumber]: { ...state, ...patch } },
            };
        });
    };
    const requestOlder = async () => {
        if (loadingRef.current || exhausted || turns.length === 0)
            return;
        const element = scrollRef.current;
        /* v8 ignore next -- the scrollport mounts with the first render, so a request never runs without it. */
        if (element === null)
            return;
        loadingRef.current = true;
        setLoading(true);
        setLoadFailed(false);
        const before = {
            height: element.scrollHeight,
            top: element.scrollTop,
            firstTurn,
        };
        let result;
        try {
            result = await loadOlder();
        }
        catch {
            // Surface the failed page instead of looking like a silent no-op.
            loadingRef.current = false;
            setLoading(false);
            setLoadFailed(true);
            return;
        }
        if (result === 'grew') {
            pendingPrepend.current = before;
        }
        else if (result === 'exhausted') {
            pendingPrepend.current = null;
            setExhausted(true);
        }
        else {
            // Another view owns the in-flight page, or this page added no stats row.
            // Keep the trigger retryable without claiming exhaustion.
            pendingPrepend.current = null;
        }
        loadingRef.current = false;
        setLoading(false);
    };
    // After every commit: open at the newest turn, then restore the reading
    // position once an older page has prepended its turns above the viewport.
    useLayoutEffect(() => {
        const element = scrollRef.current;
        /* v8 ignore next -- the scrollport mounts with the first render. */
        if (element === null)
            return;
        if (!initialized.current && turns.length > 0) {
            initialized.current = true;
            element.scrollTop = element.scrollHeight;
            // First open has no scroll gesture to trigger a page: pull one older page
            // when the scrollport has real layout (a jsdom test has none).
            if (!autoLoaded.current && element.clientHeight > 0) {
                autoLoaded.current = true;
                void requestOlder();
            }
            return;
        }
        const pending = pendingPrepend.current;
        if (pending === null || firstTurn === pending.firstTurn)
            return;
        pendingPrepend.current = null;
        element.scrollTop = pending.top + Math.max(0, element.scrollHeight - pending.height);
    });
    // Turn bars compare against the largest duration currently on screen, so an
    // oversized turn that scrolled away does not flatten the visible comparison.
    useEffect(() => {
        const element = scrollRef.current;
        /* v8 ignore next -- the scrollport mounts with the first render. */
        if (element === null || typeof IntersectionObserver === 'undefined')
            return undefined;
        const visible = new Set();
        const observer = new IntersectionObserver((entries) => {
            let changed = false;
            for (const entry of entries) {
                const turn = Number(entry.target.dataset.turn);
                const had = visible.has(turn);
                if (entry.isIntersecting)
                    visible.add(turn);
                else
                    visible.delete(turn);
                if (had !== visible.has(turn))
                    changed = true;
            }
            if (changed)
                setVisibleTurns(new Set(visible));
        }, { root: element });
        for (const row of element.querySelectorAll('tr[data-turn]'))
            observer.observe(row);
        return () => { observer.disconnect(); };
    }, [turns.length]);
    const handleScroll = (event) => {
        if (event.currentTarget.scrollTop > LOAD_OLDER_THRESHOLD)
            return;
        void requestOlder();
    };
    return (_jsxs("div", { className: css.root, "data-conversation-composer-overlay": "", children: [_jsxs("div", { ref: scrollRef, className: css.scroll, role: "region", "aria-label": t('view.stats'), tabIndex: 0, onScroll: handleScroll, children: [turns.length === 0 ? null : (_jsx("div", { className: css.older, children: loading ? (_jsx("span", { className: css.olderStatus, role: "status", children: t('loadOlder.loading') })) : exhausted ? (_jsx("span", { className: css.olderStatus, children: t('loadOlder.done') })) : loadFailed ? (_jsx("button", { type: "button", className: css.button, onClick: () => { void requestOlder(); }, children: t('loadOlder.failed') })) : (_jsx("button", { type: "button", className: css.button, onClick: () => { void requestOlder(); }, children: t('loadOlder') })) })), turns.length === 0 ? (_jsx("div", { className: css.empty, children: t('empty') })) : (_jsxs("table", { className: css.table, "aria-label": t('view.stats'), children: [_jsxs("colgroup", { children: [_jsx("col", {}), _jsx("col", {}), _jsx("col", {}), COLUMNS.map(name => _jsx("col", {}, name)), _jsx("col", {})] }), _jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { className: css.thLeft, title: t('column.scope.title'), children: t('column.scope') }), _jsx("th", { className: css.thLeft, title: t('column.prompt.title'), children: t('column.prompt') }), _jsx("th", { className: css.thLeft, title: t('column.did.title'), children: t('column.did') }), COLUMNS.map(name => (_jsx("th", { className: css.th, title: t(`column.${name}.title`), children: t(`column.${name}`) }, name))), _jsx("th", { className: css.th, title: t('column.time.title'), children: t('column.time') })] }) }), _jsx("tbody", { children: turns.flatMap(turn => turnRows({
                                    turn,
                                    t,
                                    loadImage,
                                    now,
                                    open: isTurnOpen(turn.turn),
                                    state: view.stepViews[turn.turn] ?? EMPTY_STEP_VIEW,
                                    turnScale,
                                    contextMode: view.contextMode,
                                    showEvents: view.showEvents,
                                    showContextDelta: view.showContextDelta,
                                    contextDelta: view.showContextDelta ? turnDeltas.get(turn.turn) ?? null : null,
                                    onToggle: () => { toggleTurn(turn.turn); },
                                    onToggleDetail: (stepNumber) => { toggleStepDetail(turn.turn, stepNumber); },
                                    onControl: (patch) => { patchStepView(turn.turn, patch); },
                                })) }), totals === null ? null : (_jsx("tfoot", { children: _jsx(TotalsRow, { totals: totals, full: fullTotals !== null, t: t, now: now }) }))] }))] }), _jsxs("div", { className: css.toolbar, children: [_jsx("span", { className: css.summary, children: t('summary', { turns: turns.length, steps: snapshot.stepCount }) }), _jsxs("div", { className: css.controls, children: [_jsx("span", { className: css.controlLabel, children: t('table.showTotals') }), _jsx(Switch, { checked: view.showTotals, onChange: (next) => { setView(previous => ({ ...previous, showTotals: next })); }, label: t('table.showTotals') }), _jsx("span", { className: css.controlLabel, children: t('event.show') }), _jsx(Switch, { checked: view.showEvents, onChange: (next) => { setView(previous => ({ ...previous, showEvents: next })); }, label: t('event.show') }), _jsx("span", { className: css.controlLabel, children: t('context.delta.show') }), _jsx(Switch, { checked: view.showContextDelta, onChange: (next) => { setView(previous => ({ ...previous, showContextDelta: next })); }, label: t('context.delta.show'), title: t('context.delta.title') }), _jsx("span", { className: css.controlLabel, children: t('contextMode.label') }), _jsx(SegmentedControl, { id: "stats-context-mode", value: view.contextMode, options: [
                                    { value: 'latest', label: t('contextMode.latest'), title: t('contextMode.latest.title') },
                                    { value: 'cumulative', label: t('contextMode.cumulative'), title: t('contextMode.cumulative.title') },
                                ], onChange: (next) => { setView(previous => ({ ...previous, contextMode: next })); }, label: t('contextMode.label'), className: css.contextMode })] }), _jsx(TableButton, { caption: allOpen ? t('collapse.all') : t('expand.all'), enabled: turns.length > 0, onClick: toggleAllTurns })] })] }));
}
//# sourceMappingURL=StatsView.js.map