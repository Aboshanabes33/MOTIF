/** The forge facts a Session row shows, from the Session list and the change request states every row shares. */
import { useMemo } from 'react';
import { toneOf } from "./status.js";
const URGENCY = { blocked: 0, open: 1, draft: 2, unknown: 3, merged: 4, closed: 5 };
const NO_FACTS = { worktree: null, changeRequests: [] };
/**
 * Derive a Session's facts from its listed projection values.
 * @param values - the Session's projection values in the Session list, undefined before it is listed.
 * @param states - change request states by URL.
 * @returns the facts; a Session without a worktree or change requests shares one empty value.
 */
export function sessionForgeFacts(values, states) {
    const worktree = values?.forgeWorktree ?? null;
    const changeRequests = (values?.forgeChangeRequests ?? [])
        .filter(binding => !binding.dismissed)
        .map((binding) => {
        const state = states.get(binding.url);
        return { url: binding.url, state, tone: toneOf(state ?? null) };
    })
        .sort((left, right) => URGENCY[left.tone] - URGENCY[right.tone]);
    return worktree === null && changeRequests.length === 0 ? NO_FACTS : { worktree, changeRequests };
}
/**
 * Read one Session's facts, recomputed only when its listed values or the shared states change.
 * @param useSessions - selector hook over the Session list.
 * @param useStates - selector hook over the change request states.
 * @param sessionId - the row's Session.
 * @returns the facts.
 */
export function useSessionForgeFacts(useSessions, useStates, sessionId) {
    const values = useSessions(state => state.byId[sessionId]?.projectionValues);
    const states = useStates(snapshot => snapshot.state);
    return useMemo(() => sessionForgeFacts(values, states), [values, states]);
}
//# sourceMappingURL=session-list.js.map