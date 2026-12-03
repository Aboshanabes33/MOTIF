import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Statistics table for one conversation: per-turn aggregates, expandable step
 * rows, the time-composition bars, and the per-step tool-call accordion.
 */
import { Fragment, useCallback, useEffect, useMemo, useState, } from 'react';
import { HoverCard, ImageLightbox, MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives';
import { DASH, barShare, formatChars, formatClock, formatDateTime, formatDateTimeShort, formatDateTimeMs, formatMs, formatPercent, formatStepClock, formatTokens, formatTokensDelta, formatTokensShort, formatTps, } from "./stats-format.js";
import { turnContext } from "./stats-aggregate.js";
import { isNumber } from "./stats-usage.js";
import { CALL_LIMIT } from "./stats-fold.js";
import css from './stats.module.css';
/** Steps one turn renders before the "show all" control appears. */
const STEP_LIMIT = 24;
/** Distance from the scroll top, in pixels, that requests one older history page. */
export const LOAD_OLDER_THRESHOLD = 64;
/** Ignore sub-second idles when showing the gap since the previous step. */
const STEP_GAP_MIN_MS = 1_000;
/** How long the clipboard button reports its outcome, in milliseconds. */
const COPY_FEEDBACK_MS = 1_200;
/** Lines one code block renders before the line-cap notice. */
const CODE_LINE_LIMIT = 400;
/** Line count above which a diff falls back to whole-side removal and addition. */
const DIFF_LINE_LIMIT = 300;
/** Hover dwell before the prompt image preview opens. */
const IMAGE_PREVIEW_DELAY_MS = 200;
/** Numeric columns in table order. */
export const COLUMNS = ['context', 'output', 'cache', 'ttft', 'model', 'tps', 'tool'];
/** Column count of the scope, prompt, did, numeric, and time columns. */
const TOTAL_COLUMNS = COLUMNS.length + 4;
/** Fixed palette indexes for tools that keep one tone across sessions. */
const TOOL_TONES = {
    read: 0,
    glob: 1,
    grep: 1,
    edit: 2,
    write: 2,
    apply_patch: 2,
    pwsh: 4,
    shell: 4,
    bash: 4,
    web_fetch: 5,
    web_search: 5,
    ask_user_question: 3,
    todo_write: 7,
    subagent: 5,
    subagent_fork: 5,
};
/** Tone classes, one per palette index; each sets `--stats-tool-color`. */
const TONE_CLASSES = [
    css.tone0, css.tone1, css.tone2, css.tone3,
    css.tone4, css.tone5, css.tone6, css.tone7,
];
/**
 * Join CSS module classes into one `className`, dropping absent entries: the
 * module's index-signature declaration types every lookup as possibly absent
 * under `noUncheckedIndexedAccess`.
 * @param names - class names in declaration order.
 * @returns the space-joined class list.
 */
function cx(...names) {
    return names.filter((name) => name !== undefined).join(' ');
}
/** Empty per-turn step state, shared so unexpanded turns allocate nothing. */
export const EMPTY_STEP_VIEW = {};
/** Index of the tool tone for one call name; unknown names hash to a stable tone. */
function toneIndex(name) {
    if (name === null)
        return 7;
    const fixed = TOOL_TONES[name];
    if (fixed !== undefined)
        return fixed;
    let hash = 0;
    for (let index = 0; index < name.length; index += 1) {
        hash = (hash * 31 + name.charCodeAt(index)) % 9973;
    }
    return hash % TONE_CLASSES.length;
}
/** CSS class carrying the tool tone for one call name. */
function toneClass(name) {
    return TONE_CLASSES[toneIndex(name)];
}
/** Whether a row is running with no measured wall time yet. */
export function isTimeRunning(value) {
    return value.running && !isNumber(value.wall) && isNumber(value.startTime);
}
/** Measured span; a running row falls back to the elapsed time at `now`. */
export function totalSpan(value, now) {
    if (isNumber(value.wall))
        return value.wall;
    if (isNumber(value.startTime) && value.running)
        return Math.max(0, now - value.startTime);
    return null;
}
/** Default fold state of a turn the user never toggled. */
export function defaultTurnOpen(mode, turnNumber, latestTurn) {
    if (mode === 'all')
        return true;
    if (mode === 'none')
        return false;
    return turnNumber === latestTurn;
}
/** Fresh table state: follow the newest turn's open default. */
export function createViewState() {
    return { mode: 'newest', openTurns: {}, stepViews: {}, showTotals: false, showEvents: false, showContextDelta: false, contextMode: 'latest' };
}
/** Read an array element whose index the surrounding bounds already prove. */
function at(lines, index) {
    return lines[index];
}
/** Split a text block into lines; an empty string has no lines. */
function splitLines(text) {
    return text === '' ? [] : text.split('\n');
}
/** Map a plain text block to code lines. */
function textLines(text) {
    return splitLines(text).map(line => ({ sign: ' ', text: line }));
}
/**
 * Readable argument body: parse and indent JSON by two spaces, or keep the
 * text verbatim when the model produced arguments this build cannot parse.
 * @param args - raw tool arguments as recorded.
 * @returns the body the raw view displays and copies.
 */
function prettyArguments(args) {
    try {
        const parsed = JSON.parse(args);
        return JSON.stringify(parsed, null, 2);
    }
    catch {
        // Model-produced arguments are not always JSON; show them verbatim.
        return args;
    }
}
/**
 * Line-level diff: removal/addition rows for the parts that differ, common
 * lines kept in place. Above the size cap the two sides are shown whole.
 */
function lineDiff(before, after) {
    const left = splitLines(before ?? '');
    const right = splitLines(after ?? '');
    if (left.length > DIFF_LINE_LIMIT || right.length > DIFF_LINE_LIMIT) {
        return [
            ...left.map(text => ({ sign: '−', text })),
            ...right.map(text => ({ sign: '+', text })),
        ];
    }
    const width = right.length + 1;
    // LCS lengths for cells with row and column at least 1; the implicit zero row
    // and column are served by the missing-key fallback, never stored.
    const table = new Map();
    let previousRow = 0;
    for (let row = 1; row <= left.length; row += 1) {
        let leftCell = 0;
        for (let column = 1; column <= right.length; column += 1) {
            const up = table.get(previousRow + column) ?? 0;
            const diagonal = table.get(previousRow + column - 1) ?? 0;
            const value = at(left, row - 1) === at(right, column - 1)
                ? diagonal + 1
                : Math.max(up, leftCell);
            table.set(row * width + column, value);
            leftCell = value;
        }
        previousRow = row * width;
    }
    const rows = [];
    let row = left.length;
    let column = right.length;
    while (row > 0 && column > 0) {
        const leftLine = at(left, row - 1);
        const rightLine = at(right, column - 1);
        if (leftLine === rightLine) {
            rows.push({ sign: ' ', text: leftLine });
            row -= 1;
            column -= 1;
        }
        else if ((table.get((row - 1) * width + column) ?? 0) >= (table.get(row * width + column - 1) ?? 0)) {
            rows.push({ sign: '−', text: leftLine });
            row -= 1;
        }
        else {
            rows.push({ sign: '+', text: rightLine });
            column -= 1;
        }
    }
    while (row > 0) {
        rows.push({ sign: '−', text: at(left, row - 1) });
        row -= 1;
    }
    while (column > 0) {
        rows.push({ sign: '+', text: at(right, column - 1) });
        column -= 1;
    }
    return rows.reverse();
}
/** Unwrap the `<path>`/`<content>` envelope a `read` result carries. */
function fileContentOf(text) {
    if (text === null)
        return null;
    const open = text.indexOf('<content>');
    const close = text.lastIndexOf('</content>');
    if (open < 0 || close < 0 || close < open)
        return null;
    const pathMatch = /<path>([\s\S]*?)<\/path>/.exec(text);
    const body = text.slice(open + '<content>'.length, close).replace(/^\n/, '');
    let path = null;
    if (pathMatch !== null) {
        /* v8 ignore next -- a matched `<path>` group is non-optional in the regexp, so the fallback is unreachable. */
        path = (pathMatch[1] ?? '').trim();
    }
    return { path, body };
}
/** CSS class of one code line by its diff sign. */
function lineClass(sign) {
    if (sign === '+')
        return css.diffAdd;
    if (sign === '−')
        return css.diffDel;
    return css.codeLine;
}
/** Code block: monospaced lines, capped at CODE_LINE_LIMIT rows. */
function codeBlock(lines, t, wrap) {
    const shown = lines.length > CODE_LINE_LIMIT ? lines.slice(0, CODE_LINE_LIMIT) : lines;
    return (_jsxs("pre", { className: wrap ? cx(css.code, css.codeWrap) : css.code, children: [shown.map((line, index) => (_jsx("span", { className: lineClass(line.sign), children: line.sign === ' ' ? line.text : `${line.sign} ${line.text}` }, index))), shown.length < lines.length ? (_jsx("span", { className: css.blockEmpty, children: t('detail.lineCap', { shown: formatTokens(shown.length), total: formatTokens(lines.length) }) })) : null] }));
}
/** Body of one tool call: raw arguments, a line diff, a file, or result text. */
function callBody(call, t, wrap, raw) {
    if (raw && call.args !== null) {
        return (_jsxs(Fragment, { children: [_jsx("div", { className: css.blockSub, children: t('detail.args') }), codeBlock(textLines(prettyArguments(call.args)), t, true)] }));
    }
    const edited = call.name === 'edit' || call.name === 'write' || call.name === 'apply_patch';
    if (edited) {
        const rows = lineDiff(call.before, call.after);
        if (rows.length > 0) {
            return (_jsxs(Fragment, { children: [_jsx("div", { className: css.blockSub, children: t('detail.diff') }), codeBlock(rows, t, wrap)] }));
        }
    }
    const file = call.name === 'read' ? fileContentOf(call.text) : null;
    if (file !== null) {
        const lines = file.body.split('\n').map(line => ({
            sign: ' ',
            text: line.replace(/^\s*\d+:\s?/, ''),
        }));
        return (_jsxs(Fragment, { children: [_jsxs("div", { className: css.blockSub, children: [file.path ?? t('detail.file'), ` · ${t('detail.lines', { lines: formatTokens(lines.length) })}`] }), codeBlock(lines, t, wrap)] }));
    }
    if (call.text === null)
        return _jsx("div", { className: css.blockEmpty, children: t('detail.emptyBody') });
    return (_jsxs(Fragment, { children: [call.truncated ? (_jsx("div", { className: css.blockSub, children: t('detail.truncated', { chars: formatTokens(call.text.length) }) })) : null, codeBlock(textLines(call.text), t, wrap)] }));
}
/** Clipboard button: copies the displayed body and reports the outcome for a moment. */
function CopyButton({ clipboard, clipboardValue, t }) {
    const [status, setStatus] = useState('idle');
    useEffect(() => {
        if (status === 'idle')
            return undefined;
        const timer = setTimeout(() => { setStatus('idle'); }, COPY_FEEDBACK_MS);
        return () => { clearTimeout(timer); };
    }, [status]);
    const label = status === 'copied'
        ? t('detail.copied')
        : status === 'failed' ? t('detail.copyFailed') : t('detail.copy');
    return (_jsx("button", { type: "button", className: css.copy, title: t('detail.copy.title'), onClick: () => {
            try {
                void clipboard.writeText(clipboardValue).then(() => { setStatus('copied'); }, () => { setStatus('failed'); });
            }
            catch {
                // A synchronous refusal (missing writer, blocked frame) is a failed copy, not a silent one.
                setStatus('failed');
            }
        }, children: label }));
}
/**
 * Host Clipboard API, or undefined where the app cannot copy.
 * lib.dom declares the member non-optional, but insecure contexts and jsdom omit it.
 * @returns the clipboard, or undefined when the host exposes none.
 */
function clipboardOf() {
    return navigator.clipboard;
}
/** One tool call's accordion block: head metadata plus the selected body. */
function CallBlock({ call, t, wrap, raw, onToggleRaw }) {
    const meta = [];
    if (isNumber(call.chars))
        meta.push(t('detail.chars', { chars: formatTokens(call.chars) }));
    if (isNumber(call.lines))
        meta.push(t('detail.lines', { lines: formatTokens(call.lines) }));
    if (isNumber(call.ms))
        meta.push(formatMs(call.ms));
    const fallback = [call.before ?? '', call.after ?? ''].filter(part => part !== '').join('\n');
    // Copy exactly what the body shows: the pretty raw arguments while that view
    // is active, otherwise the result text or the before/after fallback.
    const clipboardValue = raw && call.args !== null ? prettyArguments(call.args) : call.text ?? fallback;
    const clipboard = clipboardOf();
    return (_jsxs("div", { className: css.block, children: [_jsxs("div", { className: css.blockHead, children: [_jsx("span", { className: cx(css.toolName, toneClass(call.name)), children: call.name ?? '?' }), call.hint === null ? null : _jsx("span", { className: css.blockHint, children: ` ${call.hint}` }), meta.length === 0 ? null : _jsx("span", { className: css.blockMeta, children: ` · ${meta.join(' · ')}` }), call.error ? (_jsx("span", { className: css.failPill, title: t('tool.failed.title', { count: 1 }), children: t('tool.failed', { count: 1 }) })) : null, call.args === null ? null : (_jsx("button", { type: "button", className: raw ? css.chipOn : css.chip, title: t('detail.raw.title'), "aria-pressed": raw, onClick: (event) => {
                            event.stopPropagation();
                            onToggleRaw();
                        }, children: '{}' })), clipboardValue === '' || clipboard === undefined
                        ? null
                        : _jsx(CopyButton, { clipboard: clipboard, clipboardValue: clipboardValue, t: t })] }), callBody(call, t, wrap, raw)] }));
}
/** Scope markers: running/interrupted/unsettled, retries, and cache misses. */
function scopeMarkers(value, t) {
    return (_jsxs(Fragment, { children: [value.running ? _jsx("span", { className: css.stateRunning, children: t('state.running') }) : null, !value.running && value.interrupted
                ? _jsx("span", { className: css.stateWarn, children: t('state.interrupted') })
                : null, !value.running && !value.interrupted && value.aborted
                ? (_jsx("span", { className: css.stateMuted, title: t('state.aborted.title'), children: t('state.aborted') }))
                : null, value.retries > 0
                ? _jsx("span", { className: css.stateWarn, children: t('did.retry', { count: value.retries }) })
                : null, isNumber(value.cacheHit) && value.cacheHit < 0.5
                ? (_jsx("span", { className: css.stateWarn, title: t('state.cacheMiss.title'), children: t('state.cacheMiss') }))
                : null] }));
}
/** Tool pill with its tone dot and call count. */
function ToolPill({ item, t }) {
    return (_jsxs("span", { className: css.pill, title: t('did.title', { calls: item.count, tools: item.name }), children: [_jsx("span", { className: cx(css.dot, toneClass(item.name)) }), `${item.name} ×${item.count}`] }));
}
/** Turn tool composition bar: one growing segment per tool, ordered by count. */
function MixBar({ tools }) {
    return (_jsx("div", { className: css.mix, children: tools.map(item => (_jsx("span", { className: cx(css.mixSegment, toneClass(item.name)), style: { flexGrow: item.count } }, item.name))) }));
}
/** Tool output summary shown after a call group in the did column. */
function toolStat(name, calls, t) {
    if (name === 'read') {
        const lines = calls.reduce((sum, call) => sum + (isNumber(call.lines) ? call.lines : 0), 0);
        if (lines <= 0)
            return null;
        return _jsx("span", { className: css.didStat, children: ` ${t('did.lines', { lines: formatTokens(lines) })}` });
    }
    if (name === 'edit' || name === 'write' || name === 'apply_patch') {
        const added = calls.reduce((sum, call) => sum + (isNumber(call.added) ? call.added : 0), 0);
        const removed = calls.reduce((sum, call) => sum + (isNumber(call.removed) ? call.removed : 0), 0);
        if (added === 0 && removed === 0)
            return null;
        return (_jsxs("span", { className: css.didStat, children: [' ', added > 0 ? (_jsx("span", { className: css.added, children: `+${formatTokens(added)}${removed > 0 ? '' : ` ${t('did.lines.unit')}`}` })) : null, added > 0 && removed > 0 ? ' ' : null, removed > 0 ? (_jsx("span", { className: css.removed, children: `−${formatTokens(removed)}${added > 0 ? '' : ` ${t('did.lines.unit')}`}` })) : null] }));
    }
    const chars = calls.reduce((sum, call) => sum + (isNumber(call.chars) ? call.chars : 0), 0);
    return chars > 0
        ? _jsx("span", { className: css.didStat, children: ` ${t('did.chars', { chars: formatChars(chars) })}` })
        : null;
}
/** Group calls by tool name and target so `×2` means one target twice. */
function callGroups(calls) {
    const groups = new Map();
    for (const call of calls) {
        const key = `${call.name ?? ''}\u0000${call.hint ?? ''}`;
        const group = groups.get(key);
        if (group === undefined) {
            groups.set(key, { key, name: call.name, hint: call.hint, calls: [call] });
        }
        else {
            group.calls.push(call);
        }
    }
    return [...groups.values()];
}
/** Gap between one step's start and the previous step's end. */
function stepGaps(turn) {
    const gaps = new Map();
    let previousEnd = null;
    for (const step of turn.steps) {
        const startTime = step.startTime;
        if (isNumber(previousEnd) && isNumber(startTime) && startTime > previousEnd) {
            gaps.set(step.step, startTime - previousEnd);
        }
        if (isNumber(step.endTime))
            previousEnd = step.endTime;
    }
    return gaps;
}
/** Context change of each step against the previous measured step in its turn. */
function contextDeltas(turn) {
    const deltas = new Map();
    let previous = null;
    for (const step of turn.steps) {
        if (!isNumber(step.context))
            continue;
        if (isNumber(previous) && step.context !== previous)
            deltas.set(step.step, step.context - previous);
        previous = step.context;
    }
    return deltas;
}
/** Step slice shown for one turn: filtered pool, then the newest STEP_LIMIT. */
function stepsOf(turn, state) {
    const filter = state.filter ?? null;
    const pool = filter === null
        ? turn.steps
        : turn.steps.filter(step => step.tools.some(item => item.name === filter));
    const shown = state.mode === 'all' ? pool : pool.slice(-STEP_LIMIT);
    return { pool, shown };
}
/** One table cell holding a formatted number plus the tooltip for its source. */
function metricCell(value, format, t, pending) {
    if (!isNumber(value))
        return { text: DASH, title: t('unknown') };
    const text = format(value);
    if (pending === undefined || pending <= 0)
        return { text, title: '' };
    return { text: `≥ ${text}`, title: t('partial', { count: pending }) };
}
/** Reading of one numeric column; turn and step rows share it. */
const COLUMN_READ = {
    context: value => value.context,
    output: value => value.output,
    cache: value => value.cacheHit,
    ttft: value => value.ttft,
    model: value => value.model,
    tps: value => value.tps,
    tool: value => value.tool,
};
/** Formatting of one numeric column. */
const COLUMN_FORMAT = {
    context: formatTokensShort,
    output: formatTokensShort,
    cache: formatPercent,
    ttft: formatMs,
    model: formatMs,
    tps: formatTps,
    tool: formatMs,
};
/** Unsettled calls that make a measured duration a lower bound. */
const COLUMN_PARTIAL = {
    ttft: value => value.ttftPending,
    model: value => value.modelPending,
    tool: value => value.toolPending,
};
/** Source breakdown of a cell that has one, replacing the formula tooltip. */
const COLUMN_DETAIL = {
    cache: (value, t) => {
        if (!isNumber(value.cacheHit))
            return '';
        // A row without a recorded breakdown keeps the column's formula explanation.
        if (!isNumber(value.cacheRead) && !isNumber(value.cacheWrite))
            return t('column.cache.title');
        const read = value.cacheRead ?? 0;
        const write = value.cacheWrite ?? 0;
        const context = isNumber(value.cacheContext)
            ? value.cacheContext
            : isNumber(value.context) ? value.context : read + write;
        const input = Math.max(0, context - read - write);
        return t('cache.detail', {
            read: formatTokens(read),
            input: formatTokens(input),
            write: formatTokens(write),
        });
    },
};
/** All numeric cells of one row, in table order. */
function metricsCells(value, t) {
    return COLUMNS.map((name) => {
        const partial = COLUMN_PARTIAL[name];
        const cell = metricCell(COLUMN_READ[name](value), COLUMN_FORMAT[name], t, partial === undefined ? undefined : partial(value));
        const detail = COLUMN_DETAIL[name];
        if (detail === undefined)
            return { name, ...cell };
        const title = detail(value, t);
        return { name, text: cell.text, title: title === '' ? cell.title : title };
    });
}
/** Numeric cells after the context column. */
function MetricCells({ cells, className }) {
    return (_jsx(Fragment, { children: cells.slice(1).map(cell => (_jsx("td", { className: className, title: cell.title === '' ? undefined : cell.title, children: cell.text }, cell.name))) }));
}
/** Context column: the last measured prompt size of the row. */
function ContextCell({ value, className, delta = null }) {
    return (_jsxs("td", { className: className, children: [_jsx("span", { className: css.num, children: formatTokensShort(value) }), isNumber(delta) && delta !== 0
                ? (_jsx("span", { className: cx(css.numDelta, delta > 0 ? css.deltaUp : css.deltaDown), children: formatTokensDelta(delta) }))
                : null] }));
}
/** Time-composition cell: four stacked segments plus the measured total. */
function TimeCell({ value, scale, gap, className, trackClass, now, t }) {
    const total = totalSpan(value, now);
    if (total === null || total <= 0) {
        return (_jsx("td", { className: className, title: t('unknown'), children: _jsx("span", { className: css.timeValue, children: DASH }) }));
    }
    const running = isTimeRunning(value);
    const ttft = isNumber(value.ttft) ? Math.min(value.ttft, total) : 0;
    const model = isNumber(value.model) ? Math.min(value.model, total) : ttft;
    // The bar shows the non-overlapping tool span, not the sum the tool column shows.
    const toolSpan = isNumber(value.toolWall) ? value.toolWall : value.tool;
    const tool = isNumber(toolSpan) ? Math.min(toolSpan, total) : 0;
    const decode = Math.max(0, model - ttft);
    const rest = Math.max(0, total - model - tool);
    const share = barShare(total, scale);
    const segments = [];
    if (ttft > 0) {
        segments.push(_jsx("span", { className: cx(css.barSegment, css.barTtft), style: { flexGrow: ttft } }, "ttft"));
    }
    if (decode > 0) {
        segments.push(_jsx("span", { className: cx(css.barSegment, css.barDecode), style: { flexGrow: decode } }, "decode"));
    }
    if (tool > 0) {
        segments.push(_jsx("span", { className: cx(css.barSegment, css.barTool), style: { flexGrow: tool } }, "tool"));
    }
    if (rest > 0) {
        segments.push(_jsx("span", { className: cx(css.barSegment, css.barRest), style: { flexGrow: rest } }, "rest"));
    }
    const parts = [
        t('bar.ttft', { value: formatMs(ttft) }),
        t('bar.gen', { value: formatMs(decode) }),
        t('bar.tool', { value: formatMs(tool) }),
        t('bar.rest', { value: formatMs(rest) }),
        t('bar.wall', { value: formatMs(total) }),
    ];
    if (isNumber(value.startTime)) {
        parts.unshift(t('bar.start', { clock: formatClock(value.startTime) }));
    }
    if (gap !== undefined && gap > 0)
        parts.push(t('bar.gap', { value: formatMs(gap) }));
    if (running)
        parts.push(t('bar.running'));
    return (_jsx("td", { className: className, title: parts.join(' · '), children: _jsxs("div", { className: css.timeWrap, children: [_jsx("div", { className: trackClass, children: _jsx("div", { className: css.barFill, style: { width: `${Math.round(share * 100)}%` }, children: segments }) }), _jsx("span", { className: running ? css.timeRunning : css.timeValue, children: running ? `≥ ${formatMs(total)}` : formatMs(total) })] }) }));
}
/** Bottom row summing the turns loaded in the current window. */
export function TotalsRow({ totals, full, t, now }) {
    const cells = metricsCells(totals, t);
    const value = {
        running: false,
        startTime: null,
        wall: totals.wall,
        ttft: totals.ttft,
        model: totals.model,
        tool: totals.tool,
        toolWall: totals.toolWall,
    };
    return (_jsxs("tr", { className: css.totalsRow, title: full ? t('totals.full.title') : t('totals.window.title'), children: [_jsxs("td", { colSpan: 2, className: css.totalsLabel, children: [_jsx("span", { className: css.totalsTitle, children: full ? t('totals.full') : t('totals.window') }), _jsx("span", { className: css.totalsMeta, children: ` · ${t('summary', { turns: totals.turnCount, steps: totals.stepCount })}` })] }), _jsx("td", { className: css.turnMetric }), _jsx(ContextCell, { value: totals.context, className: css.turnMetric }), _jsx(MetricCells, { cells: cells, className: css.turnMetric }), _jsx(TimeCell, { value: value, scale: totals.wall ?? 0, gap: undefined, className: css.turnMetric, trackClass: css.barTurn, now: now, t: t })] }));
}
/** Display name of one prompt image: its recorded name, otherwise its position. */
function imageName(attachment, index, count, t) {
    return attachment.name ?? t('imagePreview.alt', { index, count });
}
/** One prompt-image thumbnail: loads while the preview is open and opens the full image on click. */
function PromptImageThumb({ attachment, index, count, loadImage, t, onOpen, }) {
    const [image, setImage] = useState({ status: 'loading' });
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        let live = true;
        void loadImage(attachment).then((src) => { if (live)
            setImage({ status: 'ready', src }); }, () => { if (live)
            setImage({ status: 'failed' }); });
        return () => { live = false; };
    }, [attachment, loadImage, attempt]);
    if (image.status === 'ready') {
        const name = imageName(attachment, index, count, t);
        return (_jsx("button", { type: "button", className: css.imageThumb, "aria-label": t('imagePreview.open', { index, count }), title: t('imagePreview.open', { index, count }), onClick: (event) => {
                // A portalled preview click still bubbles through the row that toggles the turn.
                event.stopPropagation();
                onOpen({ src: image.src, alt: name });
            }, children: _jsx("img", { src: image.src, alt: name }) }));
    }
    return (_jsxs("span", { className: css.imageThumbStatus, "data-state": image.status, children: [_jsx("span", { children: image.status === 'loading' ? t('imagePreview.loading') : t('imagePreview.failed') }), image.status === 'failed' ? (_jsx("button", { type: "button", className: css.chip, onClick: (event) => {
                    event.stopPropagation();
                    setImage({ status: 'loading' });
                    setAttempt(value => value + 1);
                }, children: t('imagePreview.retry') })) : null] }));
}
/**
 * Image-count pill for one turn's prompt: hovering or focusing it previews the
 * images, and clicking it loads the first one full size. URLs come from the
 * shared Conversation image cache, which owns their lifetime per Session.
 */
function ImagePromptPill({ first, images, loadImage, t }) {
    const [lightbox, setLightbox] = useState(null);
    const [status, setStatus] = useState('idle');
    const count = images.length;
    const closeLightbox = useCallback(() => { setLightbox(null); }, []);
    const label = status === 'idle'
        ? t('turn.images', { count })
        : status === 'loading' ? t('imagePreview.loading') : t('imagePreview.failed');
    const preview = (_jsx("div", { className: css.imagePreview, role: "group", "aria-label": t('imagePreview.dialog'), "data-single": count === 1 || undefined, children: images.map((attachment, offset) => (_jsx(PromptImageThumb, { attachment: attachment, index: offset + 1, count: count, loadImage: loadImage, t: t, onOpen: setLightbox }, `${attachment.attachmentId}:${offset}`))) }));
    return (_jsxs(Fragment, { children: [_jsx(HoverCard, { inline: true, openDelayMs: IMAGE_PREVIEW_DELAY_MS, anchor: (_jsx("button", { type: "button", className: cx(css.triggerPill, css.imagePill), "data-state": status, title: t('imagePreview.hint'), onClick: (event) => {
                        // The row toggles its steps on click; the pill opens the image instead.
                        event.stopPropagation();
                        setStatus('loading');
                        void loadImage(first).then((src) => {
                            setStatus('idle');
                            setLightbox({ src, alt: imageName(first, 1, count, t) });
                        }, () => { setStatus('failed'); });
                    }, children: label })), content: preview }), lightbox === null ? null : (_jsx("span", { onClick: (event) => { event.stopPropagation(); }, children: _jsx(ImageLightbox, { src: lightbox.src, alt: lightbox.alt, labels: { dialog: t('imagePreview.dialog'), close: t('imagePreview.close') }, onClose: closeLightbox }) }))] }));
}
/** Prompt column: the turn's user question, clipped with the full text in the title. */
function PromptCell({ turn, t, className, loadImage }) {
    const images = turn.promptImages;
    const first = images[0];
    const pill = first === undefined
        ? null
        : _jsx(ImagePromptPill, { first: first, images: images, loadImage: loadImage, t: t });
    const source = turn.promptSource;
    if (source !== null && source !== 'user') {
        // Automated turns show the wake tag, the named sender when known, and the
        // body with its transport framing removed.
        const raw = turn.prompt ?? '';
        const base = triggerLabelOf(raw, source, t);
        const sender = turn.promptSender;
        const label = sender === null ? base : `${base} · ${sender}`;
        const text = triggerBodyOf(raw);
        return (_jsx("td", { className: className, title: raw === '' ? label : raw, children: _jsxs("span", { className: css.promptClip, children: [_jsx("span", { className: css.triggerPill, children: label }), pill, text === '' ? null : _jsx("span", { className: css.promptText, children: text })] }) }));
    }
    if (turn.prompt === null || turn.prompt === '') {
        // An image-only prompt still says how many images opened the turn.
        if (first === undefined)
            return _jsx("td", { className: className });
        return (_jsx("td", { className: className, title: t('turn.images', { count: images.length }), children: pill }));
    }
    return (_jsxs("td", { className: className, title: turn.prompt, children: [_jsx("span", { className: css.promptText, children: turn.prompt }), pill] }));
}
const TEAM_FRAME = /^Team message from /u;
const AGENT_FRAME = /^Agent \S+ sent a message:/u;
const SUBAGENT_FRAME = /^Background subagent \S+ finished/u;
/** Label of the concrete wake frame, falling back to the producer source kind. */
function triggerLabelOf(text, source, t) {
    if (TEAM_FRAME.test(text))
        return t('trigger.team-message');
    if (source === 'subagent-settled' && SUBAGENT_FRAME.test(text))
        return t('trigger.subagent-settled');
    if (source === 'agent-message' && AGENT_FRAME.test(text))
        return t('trigger.agent-message');
    return triggerLabel(source, t);
}
/** Remove the transport framing so only the message body is previewed. */
function triggerBodyOf(text) {
    return text
        .replace(/^Team message from [^:]+:\s*/u, '')
        .replace(/^Agent \S+ sent a message:\s*/u, '')
        .replace(/^Background subagent \S+ finished\s*/u, '');
}
/** Localized label for one automated turn trigger. */
function triggerLabel(source, t) {
    switch (source) {
        case 'agent-message': return t('trigger.agent-message');
        case 'team-message': return t('trigger.team-message');
        case 'subagent-settled': return t('trigger.subagent-settled');
        case 'schedule': return t('trigger.schedule');
        case 'webhook': return t('trigger.webhook');
        case 'tool-jobs': return t('trigger.tool-jobs');
        case 'cordis-host-runner': return t('trigger.cordis-host-runner');
        case 'goal': return t('trigger.goal');
        case 'runtime-context':
        case 'time-context': return t('trigger.context');
        default: return t('trigger.other');
    }
}
/** Step did column: tool calls grouped by name and target, with output sizes. */
/** One-line answer preview appended beside the answer label. */
function answerPreview(answer) {
    if (answer === null)
        return null;
    const line = answer.split('\n').find(part => part.trim() !== '') ?? '';
    if (line.trim() === '')
        return null;
    return _jsx("span", { className: css.answerPreview, title: answer, children: ` · ${line.trim()}` });
}
function stepDidCell(step, t) {
    const nodes = [];
    if (step.toolErrors > 0) {
        nodes.push(_jsx("span", { className: css.failPill, title: t('tool.failed.title', { count: step.toolErrors }), children: t('tool.failed', { count: step.toolErrors }) }, "failed"));
    }
    if (step.tools.length === 0) {
        const label = step.running ? t('did.working') : step.aborted ? t('did.aborted') : t('did.answer');
        nodes.push(_jsx("span", { children: label }, "text"));
        nodes.push(_jsx(Fragment, { children: answerPreview(step.answer) }, "answer"));
        return (_jsx("td", { className: css.stepDid, children: _jsx("span", { className: css.didClip, children: nodes }) }));
    }
    const groups = callGroups(step.calls);
    const shown = groups.slice(0, 3);
    let shownCalls = 0;
    shown.forEach((group, index) => {
        shownCalls += group.calls.length;
        if (index > 0)
            nodes.push(_jsx("span", { className: css.didSep, children: "\u00B7" }, `sep:${group.key}`));
        nodes.push(_jsx("span", { className: cx(css.toolName, toneClass(group.name)), children: group.name ?? '?' }, `name:${group.key}`));
        if (group.calls.length > 1) {
            nodes.push(_jsx("span", { className: css.countBadge, children: `×${group.calls.length}` }, `count:${group.key}`));
        }
        if (group.hint !== null) {
            nodes.push(_jsx("span", { className: css.didHint, children: ` ${group.hint}` }, `hint:${group.key}`));
        }
        if (group.name !== null) {
            nodes.push(_jsx(Fragment, { children: toolStat(group.name, group.calls, t) }, `stat:${group.key}`));
        }
    });
    const totalCalls = step.tools.reduce((sum, item) => sum + item.count, 0);
    if (totalCalls > shownCalls) {
        nodes.push(_jsx("span", { className: css.didHint, children: ` ${t('did.rest', { count: totalCalls - shownCalls })}` }, "more"));
    }
    return (_jsx("td", { className: css.stepDid, children: _jsx("span", { className: css.didClip, children: nodes }) }));
}
/** Turn did column: tool pills, composition bar, and total tool output. */
function turnDidCell(turn, t) {
    if (turn.tools.length === 0) {
        const label = turn.running ? t('did.working') : turn.aborted ? t('did.aborted') : t('did.answer');
        return (_jsx("td", { className: css.turnDid, title: turn.answer ?? undefined, children: _jsxs("span", { className: css.didClip, children: [label, answerPreview(turn.answer)] }) }));
    }
    const totalCalls = turn.tools.reduce((sum, item) => sum + item.count, 0);
    const shown = turn.tools.slice(0, 3);
    const title = t('did.title', {
        calls: totalCalls,
        tools: turn.tools.map(item => `${item.name} ×${item.count}`).join(' · '),
    });
    return (_jsxs("td", { className: css.turnDid, title: title, children: [_jsxs("div", { className: css.pills, children: [turn.toolErrors > 0 ? (_jsx("span", { className: css.failPill, title: t('tool.failed.title', { count: turn.toolErrors }), children: t('tool.failed', { count: turn.toolErrors }) })) : null, shown.map(item => _jsx(ToolPill, { item: item, t: t }, item.name)), turn.tools.length > shown.length ? (_jsx("span", { className: cx(css.pill, css.pillMuted), children: t('did.more', { count: turn.tools.length - shown.length }) })) : null, turn.toolOutput > 0 ? (_jsx("span", { className: cx(css.pill, css.pillMuted), title: t('did.total', { chars: formatTokens(turn.toolOutput) }), children: t('did.output', { chars: formatChars(turn.toolOutput) }) })) : null] }), _jsx(MixBar, { tools: turn.tools })] }));
}
/** One step's detail row: every listed call as an accordion block. */
/** Full model answer rendered with the shared Chat Markdown primitive. */
function AnswerBody({ text, t }) {
    const labels = useMemo(() => ({
        code: {
            copyLabel: t('detail.copy'),
            copiedLabel: t('detail.copied'),
            toolbarLabels: {
                codeLabel: t('detail.code.title'),
                wrapLabel: t('detail.code.wrap'),
                unwrapLabel: t('detail.code.unwrap'),
            },
        },
        footnotes: t('detail.footnotes'),
    }), [t]);
    return _jsx("div", { className: css.answerBody, children: _jsx(MarkdownText, { text: text, labels: labels, variant: "compact" }) });
}
function stepDetailRow(step, t, state, onControl) {
    const calls = step.calls;
    const total = calls.reduce((sum, call) => sum + (isNumber(call.chars) ? call.chars : 0), 0);
    const wrap = state.wrap ?? false;
    const raw = state.raw ?? {};
    const allCalls = step.tools.length > 0
        ? step.tools.reduce((sum, item) => sum + item.count, 0)
        : calls.length;
    const hidden = Math.max(0, allCalls - calls.length);
    const answerBody = step.answerBody ?? null;
    const hasCalls = calls.length > 0 || hidden > 0;
    return (_jsx("tr", { children: _jsxs("td", { colSpan: TOTAL_COLUMNS, className: css.detailCell, children: [answerBody === null
                    ? null
                    : (_jsxs("section", { className: css.answerSection, children: [_jsxs("div", { className: css.detailHead, children: [_jsx("span", { className: css.detailTitle, children: t('detail.answer') }), _jsx("span", { className: css.blockMeta, children: ` · ${t('detail.chars', { chars: formatTokens(answerBody.length) })}` })] }), _jsx(AnswerBody, { text: answerBody, t: t }), step.answerTruncated
                                ? _jsx("div", { className: css.blockEmpty, children: t('detail.answer.truncated') })
                                : null] })), hasCalls
                    ? (_jsxs(_Fragment, { children: [_jsxs("div", { className: css.detailHead, children: [_jsx("span", { className: css.detailTitle, children: t('detail.calls', { count: allCalls }) }), total > 0
                                        ? _jsx("span", { className: css.blockMeta, children: ` · ${t('detail.chars', { chars: formatTokens(total) })}` })
                                        : null, _jsx("span", { className: css.detailActions, children: _jsx("button", { type: "button", className: wrap ? css.chipOn : css.chip, title: t('detail.wrap.title'), "aria-pressed": wrap, onClick: () => { onControl({ wrap: !wrap }); }, children: t('detail.wrap') }) })] }), calls.map(call => (_jsx(CallBlock, { call: call, t: t, wrap: wrap, raw: raw[call.callId] === true, onToggleRaw: () => { onControl({ raw: { ...raw, [call.callId]: raw[call.callId] !== true } }); } }, call.callId))), hidden > 0
                                ? _jsx("div", { className: css.blockEmpty, children: t('detail.hidden', { count: hidden, limit: CALL_LIMIT }) })
                                : null] }))
                    : null] }) }, `detail:${step.turn}:${step.step}`));
}
/** Step-list controls of a long turn: tool filters and tail/all switching. */
function moreRows(turn, t, state, onControl) {
    const total = turn.steps.length;
    const filter = state.filter ?? null;
    if (total <= STEP_LIMIT && filter === null)
        return null;
    const { pool, shown } = stepsOf(turn, state);
    const parts = [
        _jsx("span", { className: css.moreText, children: t('steps.total', { total }) }, "total"),
    ];
    turn.tools.forEach((item) => {
        parts.push(_jsxs("button", { type: "button", className: filter === item.name ? css.chipOn : css.chip, title: t('steps.filter', { tool: item.name }), "aria-pressed": filter === item.name, onClick: () => { onControl({ filter: filter === item.name ? null : item.name }); }, children: [_jsx("span", { className: cx(css.dot, toneClass(item.name)) }), `${item.name} ×${item.count}`] }, `tool:${item.name}`));
    });
    if (filter !== null) {
        parts.push(_jsx("span", { className: css.moreText, children: t('steps.matched', { count: pool.length, tool: filter }) }, "matched"));
        parts.push(_jsx("button", { type: "button", className: css.button, onClick: () => { onControl({ filter: null }); }, children: t('steps.clear') }, "clear"));
    }
    if (state.mode === 'all' && pool.length > STEP_LIMIT) {
        parts.push(_jsx("button", { type: "button", className: css.button, onClick: () => { onControl({ mode: 'tail' }); }, children: t('steps.tail', { limit: STEP_LIMIT }) }, "tail"));
    }
    else if (shown.length < pool.length) {
        parts.push(_jsx("button", { type: "button", className: css.button, onClick: () => { onControl({ mode: 'all' }); }, children: t('steps.all', { total: pool.length }) }, "all"));
    }
    return (_jsx("tr", { children: _jsx("td", { colSpan: TOTAL_COLUMNS, className: css.moreCell, children: parts }) }, `more:${turn.turn}`));
}
/** Localized label of one non-step event kind. */
function eventLabel(kind, t) {
    switch (kind) {
        case 'request-header': return t('event.request-header');
        case 'system-prompt': return t('event.system-prompt');
        case 'tool-set': return t('event.tool-set');
        case 'context-prune': return t('event.context-prune');
        case 'request-context': return t('event.request-context');
        case 'model-retry': return t('event.model-retry');
        case 'model-attempt': return t('event.model-attempt');
        case 'context-refresh': return t('event.context-refresh');
        case 'approval': return t('event.approval');
        /* v8 ignore next -- StatsEventKind is exhaustive. */
        default: return '';
    }
}
/** Localized request-header reason. */
function eventReason(reason, t) {
    switch (reason) {
        case 'initial': return t('event.reason.initial');
        case 'resume': return t('event.reason.resume');
        case 'change': return t('event.reason.change');
        case 'series': return t('event.reason.series');
        default: return reason ?? '';
    }
}
/** Localized system-message operation. */
function eventAction(action, t) {
    switch (action) {
        case 'append': return t('event.system.append');
        case 'replace': return t('event.system.replace');
        case 'clear': return t('event.system.clear');
        /* v8 ignore next -- surfaceOp is null or one of the three actions. */
        default: return '';
    }
}
/** Localized Context refresh source. */
function eventSource(source, t) {
    switch (source) {
        case 'runtime-context': return t('event.source.runtime');
        case 'time-context': return t('event.source.time');
        default: return source ?? '';
    }
}
/** Localized approval state or outcome. */
function eventApproval(status, t) {
    switch (status) {
        case 'asked': return t('event.approval.asked');
        case 'allowed-once': return t('event.approval.allowed');
        case 'rejected': return t('event.approval.rejected');
        case 'cancelled': return t('event.approval.cancelled');
        case 'unavailable': return t('event.approval.unavailable');
        default: return status ?? '';
    }
}
/** One-line explanation of a non-step event. */
function eventDetail(event, t) {
    switch (event.kind) {
        case 'request-header': {
            const detail = t('event.header.detail', {
                reason: eventReason(event.reason, t),
                tools: String(event.toolCount ?? 0),
            });
            return event.series ? `${detail} · ${t('event.series')}` : detail;
        }
        case 'system-prompt':
            return t('event.system.detail', {
                action: eventAction(event.surfaceOp, t),
                chars: formatChars(event.chars),
            });
        case 'tool-set': {
            const parts = [];
            if (event.added.length > 0)
                parts.push(t('event.tools.added', { tools: event.added.join(', ') }));
            if (event.removed.length > 0)
                parts.push(t('event.tools.removed', { tools: event.removed.join(', ') }));
            return parts.join(' · ');
        }
        case 'context-prune':
            return t('event.prune.detail', { tokens: formatTokens(event.shadowedTokens) });
        case 'request-context':
            return t('event.context.detail', {
                provider: event.provider ?? '',
                model: event.model ?? '',
                mode: event.status ?? '',
            });
        case 'model-retry':
            return t('event.retry.detail', {
                retry: String(event.retry ?? 0),
                delay: formatMs(event.delayMs),
            });
        case 'model-attempt':
            return t('event.attempt.detail');
        case 'context-refresh':
            return t('event.refresh.detail', {
                source: eventSource(event.status, t),
                chars: formatChars(event.chars),
            });
        case 'approval':
            return t('event.approval.detail', {
                status: eventApproval(event.status, t),
                tool: event.label ?? '',
            });
    }
}
/** One synthetic non-step event row. */
function eventRow(event, t) {
    const metrics = {
        context: null,
        output: null,
        cacheHit: null,
        ttft: null,
        model: null,
        tps: null,
        tool: null,
        cacheRead: null,
        cacheWrite: null,
    };
    const detail = eventDetail(event, t);
    const side = event.provider !== null && event.model !== null
        ? `${event.provider} / ${event.model}`
        : event.kind === 'system-prompt'
            ? eventAction(event.surfaceOp, t)
            : event.kind === 'tool-set'
                ? t('event.tool-set')
                : event.kind === 'context-refresh'
                    ? eventSource(event.status, t)
                    : event.kind === 'approval' ? eventApproval(event.status, t) : '';
    const title = event.error === null ? t('event.title') : `${t('event.title')}\n${event.error}`;
    return (_jsxs("tr", { className: css.eventRow, title: title, children: [_jsx("td", { className: css.stepCell, children: _jsxs("span", { className: css.rowTagWhen, children: [_jsx("span", { className: css.compactionTag, children: eventLabel(event.kind, t) }), _jsx("span", { className: css.stepClock, children: formatClock(event.time) })] }) }), _jsx("td", { className: css.promptCell, children: _jsx("span", { className: css.stepWhen, children: side }) }), _jsx("td", { className: css.stepDid, children: detail }), _jsx(ContextCell, { value: null, className: css.stepMetric }), _jsx(MetricCells, { cells: metricsCells(metrics, t), className: css.stepMetric }), _jsx("td", { className: css.stepMetric, title: t('event.title'), children: DASH })] }));
}
/**
 * One synthetic compaction row: the summary model call's cost, shown between
 * the steps it ran between but excluded from the turn's step totals.
 * @param compaction - folded compaction metrics.
 * @param t - dictionary.
 * @param now - current time for a running row.
 * @param scale - step bar scale, widened to this call's wall.
 * @returns the row.
 */
function compactionRow(compaction, t, now, scale) {
    const metrics = {
        context: compaction.context,
        output: compaction.output,
        cacheHit: compaction.cacheHit,
        ttft: null,
        model: null,
        tps: null,
        tool: null,
        cacheRead: compaction.cacheRead,
        cacheWrite: compaction.cacheWrite,
    };
    const cells = metricsCells(metrics, t);
    const value = {
        running: compaction.running,
        startTime: compaction.startTime,
        wall: compaction.wall,
        ttft: null,
        model: null,
        tool: null,
        toolWall: null,
    };
    const range = `${formatClock(compaction.startTime)}${compaction.endTime === null ? '' : `–${formatClock(compaction.endTime)}`}`;
    const parts = [];
    if (compaction.shadowedTokens !== null) {
        parts.push(t('compaction.shadowed', { tokens: formatTokens(compaction.shadowedTokens) }));
    }
    if (compaction.summaryChars !== null) {
        parts.push(t('compaction.summary', { chars: formatChars(compaction.summaryChars) }));
    }
    if (parts.length === 0)
        parts.push(t('compaction.running'));
    const model = compaction.provider !== null && compaction.model !== null
        ? `${compaction.provider} / ${compaction.model}`
        : t('compaction.running');
    return (_jsxs("tr", { className: css.compactionRow, title: t('compaction.title'), children: [_jsx("td", { className: css.stepCell, children: _jsxs("span", { className: css.rowTagWhen, children: [_jsx("span", { className: css.compactionTag, children: t('compaction.label') }), _jsx("span", { className: css.stepClock, children: range })] }) }), _jsx("td", { className: cx(css.promptCell, css.stepWhen), title: model, children: model }), _jsx("td", { className: css.stepDid, children: parts.join(' · ') }), _jsx(ContextCell, { value: compaction.context, className: css.stepMetric }), _jsx(MetricCells, { cells: cells, className: css.stepMetric }), _jsx(TimeCell, { value: value, scale: Math.max(scale, compaction.wall ?? 0), gap: undefined, className: css.stepMetric, trackClass: css.barStep, now: now, t: t })] }));
}
/** Rendered rows of one turn: header, step-list controls, and step rows. */
function stepRows(options) {
    const { turn, t, now, state, showEvents, showContextDelta, onToggleDetail, onControl } = options;
    const gaps = stepGaps(turn);
    const deltas = showContextDelta ? contextDeltas(turn) : null;
    const open = state.open ?? {};
    // Steps compare only with steps of the same turn.
    const stepScale = turn.steps.reduce((max, step) => {
        const span = totalSpan(step, now);
        return span !== null && span > max ? span : max;
    }, 0);
    const { shown } = stepsOf(turn, state);
    const compactions = showEvents ? turn.compactions : [];
    const events = showEvents ? turn.events : [];
    let nextCompaction = 0;
    let nextEvent = 0;
    const rows = [];
    const emitCompactionsUntil = (startTime) => {
        while (nextCompaction < compactions.length) {
            const compaction = compactions[nextCompaction];
            if (compaction === undefined || compaction.startTime > (startTime ?? Number.POSITIVE_INFINITY))
                break;
            rows.push(compactionRow(compaction, t, now, stepScale));
            nextCompaction += 1;
        }
    };
    const emitEventsUntil = (startTime) => {
        while (nextEvent < events.length) {
            const event = events[nextEvent];
            if (event === undefined || event.time > (startTime ?? Number.POSITIVE_INFINITY))
                break;
            rows.push(eventRow(event, t));
            nextEvent += 1;
        }
    };
    for (const step of shown) {
        emitCompactionsUntil(step.startTime);
        emitEventsUntil(step.startTime);
        const cells = metricsCells(step, t);
        const gap = gaps.get(step.step);
        const visibleGap = gap !== undefined && gap >= STEP_GAP_MIN_MS ? gap : undefined;
        const expanded = open[step.step] === true;
        const hasAnswer = step.answerBody !== null;
        const hasDetail = step.calls.length > 0 || hasAnswer;
        const rowClass = [];
        if (hasDetail)
            rowClass.push(css.stepRowClickable);
        if (step.toolErrors > 0)
            rowClass.push(css.stepRowError);
        rows.push(_jsxs("tr", { className: cx(...rowClass), onClick: hasDetail ? () => { onToggleDetail(step.step); } : undefined, title: hasDetail ? t('detail.title') : undefined, children: [_jsxs("td", { className: css.stepCell, children: [hasDetail
                            ? (_jsx("button", { type: "button", className: css.rowToggle, "aria-expanded": expanded, "aria-label": t('step.toggle.aria', { step: step.step }), title: t('detail.title'), onClick: (event) => {
                                    event.stopPropagation();
                                    onToggleDetail(step.step);
                                }, children: t('step.label', { step: step.step }) }))
                            : t('step.label', { step: step.step }), scopeMarkers(step, t), isNumber(step.startTime)
                            ? null
                            : (_jsx("span", { className: css.partialHint, title: t('step.partial.title'), children: ` · ${t('step.partial')}` })), hasDetail ? (_jsx("span", { className: css.detailHint, children: ` · ${expanded ? t('detail.hide') : t('detail.show')}` })) : null] }), _jsx("td", { className: css.promptCell, title: isNumber(step.startTime)
                        ? [
                            t('step.started.title', { time: formatDateTimeMs(step.startTime) }),
                            ...visibleGap === undefined ? [] : [t('bar.gap', { value: formatMs(visibleGap) })],
                        ].join('\n')
                        : undefined, children: _jsx("span", { className: css.stepWhen, children: isNumber(step.startTime)
                            ? (_jsxs(_Fragment, { children: [_jsx("span", { className: css.stepClock, children: formatStepClock(step.startTime) }), visibleGap === undefined
                                        ? null
                                        : (_jsx("span", { className: css.stepGap, children: t('bar.gap', { value: formatMs(visibleGap) }) }))] }))
                            : null }) }), stepDidCell(step, t), _jsx(ContextCell, { value: step.context, className: css.stepMetric, delta: deltas === null ? null : deltas.get(step.step) ?? null }), _jsx(MetricCells, { cells: cells, className: css.stepMetric }), _jsx(TimeCell, { value: step, scale: stepScale, gap: gaps.get(step.step), className: css.stepMetric, trackClass: css.barStep, now: now, t: t })] }, `step:${turn.turn}:${step.step}`));
        if (expanded)
            rows.push(stepDetailRow(step, t, state, onControl));
    }
    emitCompactionsUntil(null);
    emitEventsUntil(null);
    return rows;
}
/** All rows of one turn: the clickable header, then the expanded body. */
export function turnRows(options) {
    const { turn, t, loadImage, now, open, state, turnScale, contextMode, showEvents, showContextDelta, contextDelta, onToggle, onToggleDetail, onControl, } = options;
    const cells = metricsCells(turn, t);
    const rows = [
        _jsxs("tr", { "data-turn": turn.turn, className: css.turnRow, onClick: onToggle, title: t('turn.toggle.title'), children: [_jsxs("td", { className: css.turnCell, children: [_jsx("button", { type: "button", className: css.rowToggle, "aria-expanded": open, "aria-label": t('turn.toggle.aria', { turn: turn.turn }), title: t('turn.toggle.title'), onClick: (event) => {
                                event.stopPropagation();
                                onToggle();
                            }, children: t('turn.label', { turn: turn.turn }) }), isNumber(turn.startTime) ? (_jsx("span", { className: css.turnClock, title: t('turn.started', { time: formatDateTime(turn.startTime) }), children: ` · ${formatDateTimeShort(turn.startTime)}` })) : null, scopeMarkers(turn, t)] }), _jsx(PromptCell, { turn: turn, t: t, className: css.promptCellTurn, loadImage: loadImage }), turnDidCell(turn, t), _jsx(ContextCell, { value: turnContext(turn, contextMode), className: css.turnMetric, delta: contextDelta }), _jsx(MetricCells, { cells: cells, className: css.turnMetric }), _jsx(TimeCell, { value: turn, scale: turnScale, gap: undefined, className: css.turnMetric, trackClass: css.barTurn, now: now, t: t })] }, `turn:${turn.turn}`),
    ];
    if (!open)
        return rows;
    const controls = moreRows(turn, t, state, onControl);
    if (controls !== null)
        rows.push(controls);
    rows.push(...stepRows({ turn, t, now, state, showEvents, showContextDelta, onToggleDetail, onControl }));
    return rows;
}
/** Footer button that switches between enabled and disabled styling. */
export function TableButton({ caption, enabled, onClick }) {
    return (_jsx("button", { type: "button", className: enabled ? css.button : css.buttonOff, disabled: !enabled, onClick: enabled ? onClick : undefined, children: caption }));
}
//# sourceMappingURL=StatsTable.js.map