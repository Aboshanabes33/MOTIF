import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import clsx from 'clsx';
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives';
import { pathPartsOf } from '@deepseek-ai/dsh-util-workspace-path';
import css from './FileLabel.module.css';
/** Characters at the end of a name or directory that stay whole while its start shortens. */
const KEPT_END = 12;
/** Shortest start worth shortening; a text this much longer than its kept end is split. */
const MIN_START = 4;
/** Hover delay before the complete path shows, so moving across a list does not flash it. */
const TOOLTIP_DELAY_MS = 500;
/** Split off the end that stays whole, by characters so a surrogate pair is never cut. */
function partsOf(text) {
    const characters = Array.from(text);
    if (characters.length <= KEPT_END + MIN_START)
        return { start: text, end: '' };
    return { start: characters.slice(0, -KEPT_END).join(''), end: characters.slice(-KEPT_END).join('') };
}
/** One text whose start ends in an ellipsis when space runs out, while its end stays whole. */
function Shortened({ text, className }) {
    const { start, end } = partsOf(text);
    return (_jsxs("span", { className: clsx(css.shortened, className), children: [_jsx("span", { className: css.head, children: start }), end !== '' && _jsx("span", { className: css.tail, children: end })] }));
}
/**
 * Render a changed file's name and directory. The directory gives up its space
 * before the name does; assistive technology reads the complete path.
 * @param props.path - the file's path in the repository.
 * @param props.tooltip - the hover text, such as both paths of a renamed file; defaults to the path.
 * @param props.className - class of the outer element, which callers size within their row.
 * @returns the label.
 */
export function FileLabel({ path, tooltip, className }) {
    const { directory, name } = pathPartsOf(path);
    const folder = directory.replace(/[/\\]$/, '');
    return (_jsx(Tooltip, { label: tooltip ?? path, side: "bottom", portal: true, delayMs: TOOLTIP_DELAY_MS, maxWidth: 360, children: _jsxs("span", { className: clsx(css.label, className), "data-forge-file-label": "", children: [_jsxs("span", { className: css.parts, "aria-hidden": "true", children: [_jsx(Shortened, { text: name, className: css.name }), folder !== '' && _jsx(Shortened, { text: folder, className: css.directory })] }), _jsx("span", { className: css.visuallyHidden, children: path })] }) }));
}
//# sourceMappingURL=FileLabel.js.map