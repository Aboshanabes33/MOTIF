import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import css from './viewer-seat.module.css';
/**
 * Rank at which the viewer's seats register into the composer's single slots.
 *
 * A single slot renders its lowest-ranked live entry and throws when a second registration repeats an
 * occupied rank, so a served page — which mounts the owner's own plugins — must register below their
 * default rank 0 rather than beside it. This is the shadow rank the shipped seats are replaced
 * through; it sits below the default rank every shipped registration of these seats uses.
 */
export const VIEWER_SEAT_PRIORITY = -10;
/**
 * Render one statement about the shared Session.
 * @param props - the fact to state, its explanation, and whether it is selectable.
 * @returns The seat as a label, or as the control the same fact would be chosen with.
 */
export function ViewerSeat({ kind, value, title, note, readOnly, select }) {
    const attribute = { 'data-liveshare-viewer-seat': kind };
    const body = (_jsxs(_Fragment, { children: [_jsx("span", { className: css.value, children: value }), _jsx("span", { className: css.note, children: note })] }));
    if (readOnly) {
        return (_jsx("span", { className: css.seat, "aria-disabled": "true", title: title, ...attribute, children: body }));
    }
    return (_jsx("button", { type: "button", className: css.seat, title: title, onClick: select, ...attribute, children: body }));
}
//# sourceMappingURL=viewer-seat.js.map