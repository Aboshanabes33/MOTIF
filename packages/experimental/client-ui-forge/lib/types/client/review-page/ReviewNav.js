import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { ChangeRequestGlyph } from "../glyphs.js";
import css from './ReviewPage.module.css';
/**
 * Draw the change request glyph at the size the sidebar asks for; the sidebar names the row.
 * @param props - the sidebar's icon share.
 * @returns the decorative glyph.
 */
export function ReviewNavIcon({ size }) {
    return _jsx(ChangeRequestGlyph, { tone: "open", tinted: false, size: size });
}
/** Largest count the row spells out; larger counts show as this number followed by `+`. */
const MAX_SHOWN = 99;
/**
 * Render the number of change requests that ask the user for a review, nothing before the first count or at zero.
 * The visible number is decorative; the sentence beside it describes the row's button.
 * @param props - the count hook, the row's width state, and copy.
 * @returns the count, or null.
 */
export function ReviewNavCount({ useCount, wide, t }) {
    const count = useCount(snapshot => snapshot.state);
    if (count === null || count === 0)
        return null;
    return (_jsxs("span", { className: css.navCount, "data-wide": wide ? '' : undefined, children: [_jsx("span", { "aria-hidden": "true", children: count > MAX_SHOWN ? `${MAX_SHOWN}+` : count }), _jsx("span", { className: css.visuallyHidden, children: t('reviewPage.countAria', { count }) })] }));
}
//# sourceMappingURL=ReviewNav.js.map