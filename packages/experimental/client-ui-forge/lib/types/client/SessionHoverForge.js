import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { IconBranchOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives';
import { branchLabel } from "../branch-name.js";
import { ChangeRequestGlyph } from "./glyphs.js";
import { useSessionForgeFacts } from "./session-list.js";
import { CHECKS_LABEL, rowChecks, stateLine } from "./SessionRowForge.js";
import { TONE_LABEL } from "./status.js";
import css from './SessionList.module.css';
/** Change requests the hover card lists before naming how many more there are. */
export const HOVER_CHANGE_REQUEST_LIMIT = 3;
/**
 * Render the forge section of a Session's hover card.
 * @param props - the row's Session, the shared hooks, and copy.
 * @returns the section, or null for a Session without a worktree or change requests.
 */
export function SessionHoverForge({ sessionId, useSessions, useStates, t }) {
    const facts = useSessionForgeFacts(useSessions, useStates, sessionId);
    if (facts.worktree === null && facts.changeRequests.length === 0)
        return null;
    const shown = facts.changeRequests.slice(0, HOVER_CHANGE_REQUEST_LIMIT);
    const omitted = facts.changeRequests.length - shown.length;
    const worktree = facts.worktree;
    return (_jsxs("div", { className: css.hover, "data-forge-session-hover": "", children: [worktree !== null && (_jsxs("div", { className: css.hoverItem, children: [_jsx("span", { className: css.hoverIcon, "aria-hidden": "true", children: _jsx(IconBranchOutlineRegular, { size: 12 }) }), _jsxs("span", { className: css.hoverBody, children: [_jsx("span", { className: css.hoverBranch, children: worktree.branch }), _jsx("span", { className: css.hoverNote, children: t('checkout.worktreeFrom', { base: worktree.from === null ? worktree.baseCommit.slice(0, 7) : branchLabel(worktree.from) }) })] })] })), shown.map((entry) => {
                const checks = rowChecks(entry);
                return (_jsxs("div", { className: css.hoverItem, "data-forge-session-hover-change": entry.tone, children: [_jsx("span", { className: css.hoverIcon, "data-tone": entry.tone, "aria-hidden": "true", children: _jsx(ChangeRequestGlyph, { tone: entry.tone, tinted: false, size: 12 }) }), _jsxs("span", { className: css.hoverBody, children: [_jsx("span", { className: css.hoverTitle, children: entry.state === undefined ? entry.url : `#${entry.state.number} ${entry.state.title}` }), _jsxs("span", { className: css.hoverNote, children: [_jsxs("span", { "aria-hidden": "true", children: [t(TONE_LABEL[entry.tone]), checks !== 'none' && _jsx("span", { className: css.hoverSeparator, children: "\u00B7" }), checks !== 'none' && _jsx("span", { "data-checks": checks, children: t(CHECKS_LABEL[checks]) })] }), _jsx("span", { className: css.visuallyHidden, children: stateLine(entry, t) })] })] })] }, entry.url));
            }), omitted > 0 && _jsx("div", { className: css.hoverMore, children: t('list.more', { count: omitted }) })] }));
}
//# sourceMappingURL=SessionHoverForge.js.map