import { jsx as _jsx } from "react/jsx-runtime";
import { IconInfoOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './Forge.module.css';
/**
 * Render an info button that shows why a status row failed: after 500ms of
 * hover, at once on keyboard focus, and on a press, which touch screens need
 * because they cannot hover.
 * @param props.reason - the failure's reason, such as the host's error message.
 * @param props.label - accessible name of the button.
 * @returns the button.
 */
export function ReasonButton({ reason, label }) {
    return (_jsx(Tooltip, { label: reason, side: "bottom", align: "end", delayMs: 500, maxWidth: 320, openOnClick: true, portal: true, children: _jsx("button", { type: "button", className: css.reason, "aria-label": label, "data-forge-reason": "", children: _jsx(IconInfoOutlineRegular, { size: 16 }) }) }));
}
//# sourceMappingURL=ReasonButton.js.map