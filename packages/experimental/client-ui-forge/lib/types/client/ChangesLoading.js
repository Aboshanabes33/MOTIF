import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** The changes view's body while it reads: a status line above file cards drawn as skeletons. */
import clsx from 'clsx';
import css from './ChangesLoading.module.css';
/** Widths, in percent of a line, that the skeleton's code bars cycle through. */
const CODE_WIDTHS = [62, 48, 74, 35, 81, 56, 44, 69, 28, 52, 77, 39];
/**
 * The skeleton cards: a changed file shown in two columns when the view splits sides, an added file, and two
 * collapsed files. `path` is the path bar's width in percent of the header.
 */
const FILES = [
    { path: 46, lines: 7, sides: 2 },
    { path: 34, lines: 4, sides: 1 },
    { path: 52, lines: 0, sides: 1 },
    { path: 28, lines: 0, sides: 1 },
];
function Column({ lines, offset }) {
    return (_jsx("div", { className: css.column, children: Array.from({ length: lines }, (_, index) => (_jsxs("div", { className: css.line, children: [_jsx("span", { className: clsx(css.fill, css.number) }), _jsx("span", { className: clsx(css.fill, css.code), style: { width: `${CODE_WIDTHS[(index + offset) % CODE_WIDTHS.length]}%` } })] }, index))) }));
}
/**
 * Render the reading state of the changes view. The status line is the only text and announces itself politely;
 * the cards are hidden from assistive technology.
 * @param props - whether changed files show their sides in two columns, and copy.
 * @returns the status line and the skeleton cards.
 */
export function ChangesLoading({ split, t }) {
    return (_jsxs(_Fragment, { children: [_jsx("div", { className: css.status, role: "status", children: t('diff.loading') }), _jsx("div", { "aria-hidden": "true", "data-forge-changes-skeleton": "", children: FILES.map((file, index) => {
                    const columns = split && file.sides === 2;
                    return (_jsxs("div", { className: clsx(css.file, file.lines === 0 && css.folded), children: [_jsxs("div", { className: css.header, children: [_jsx("span", { className: clsx(css.fill, css.icon) }), _jsx("span", { className: clsx(css.fill, css.path), style: { width: `${file.path}%` } }), _jsx("span", { className: clsx(css.fill, css.counts) }), _jsx("span", { className: clsx(css.fill, css.box) })] }), file.lines > 0 && (_jsxs("div", { className: clsx(css.lines, columns && css.split), children: [_jsx(Column, { lines: file.lines, offset: index * 5 }), columns && _jsx(Column, { lines: file.lines, offset: index * 5 + 4 })] }))] }, index));
                }) })] }));
}
//# sourceMappingURL=ChangesLoading.js.map