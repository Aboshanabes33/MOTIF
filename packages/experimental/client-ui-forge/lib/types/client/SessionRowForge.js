import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { IconBranchOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives';
import { ChangeRequestGlyph } from "./glyphs.js";
import { useSessionForgeFacts } from "./session-list.js";
import { TONE_LABEL } from "./status.js";
import css from './SessionList.module.css';
/** Copy of each checks outcome a row and its hover card name. */
export const CHECKS_LABEL = {
    pending: 'change.ci.running',
    success: 'change.ci.passed',
    failure: 'change.ci.failedUnlisted',
};
/**
 * The checks outcome a row shows for a change request: none for a merged,
 * closed, or not yet polled one.
 * @param entry - the change request.
 * @returns the outcome.
 */
export function rowChecks(entry) {
    if (entry.state === undefined || entry.tone === 'merged' || entry.tone === 'closed')
        return 'none';
    return entry.state.checksRollup;
}
/**
 * Name a change request's state and checks, as one line.
 * @param entry - the change request.
 * @param t - forge panel copy.
 * @returns the line.
 */
export function stateLine(entry, t) {
    const state = t(TONE_LABEL[entry.tone]);
    const checks = rowChecks(entry);
    return checks === 'none' ? state : t('list.stateChecks', { state, checks: t(CHECKS_LABEL[checks]) });
}
/**
 * Render a Session row's forge icons.
 * @param props - the row's Session, the shared hooks, and copy.
 * @returns the icons, or nothing for a Session without a worktree or change requests.
 */
export function SessionRowForge({ sessionId, useSessions, useStates, t }) {
    const facts = useSessionForgeFacts(useSessions, useStates, sessionId);
    const top = facts.changeRequests[0];
    const checks = top === undefined ? 'none' : rowChecks(top);
    return (_jsxs(_Fragment, { children: [facts.worktree !== null && (_jsx("span", { className: css.icon, role: "img", "aria-label": t('list.worktree'), "data-forge-row-worktree": "", children: _jsx(IconBranchOutlineRegular, { size: 13 }) })), top !== undefined && (_jsx("span", { className: css.icon, role: "img", "aria-label": t('change.stateAria', { state: stateLine(top, t) }), "data-forge-row-change": top.tone, children: _jsx(ChangeRequestGlyph, { tone: top.tone, tinted: top.tone === 'merged' || top.tone === 'closed', size: 14, checks: checks === 'none' ? undefined : checks }) }))] }));
}
//# sourceMappingURL=SessionRowForge.js.map