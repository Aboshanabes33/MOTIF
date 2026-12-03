/**
 * One Session's scheduled-task state for its header, Sidebar row mark, and hover card.
 *
 * These views project the Host catalog the page already owns — `schedule/catalog()`
 * returns every Host task with its delivery target — so N
 * visible rows share one Remote read and follow one `schedule/changed`
 * invalidation instead of issuing a query per row or header.
 */
const NO_RECORDS = [];
/**
 * Select active tasks whose fixed delivery target is this Session.
 * A Session with only paused or ended tasks has an empty list.
 *
 * Refreshes use the last successful catalog so the clock stays visible
 * while a delivery-triggered read is pending.
 * @param snapshot - shared Host catalog snapshot.
 * @param sessionId - Session whose facts are selected.
 * @returns this Session's active-task facts.
 */
export function selectSessionScheduleFacts(snapshot, sessionId) {
    if (!snapshot.settled)
        return { hasActive: false, records: NO_RECORDS };
    const records = snapshot.records.filter(record => record.status === 'active' && record.target.kind !== 'new' && record.target.sessionId === sessionId);
    return { hasActive: records.length > 0, records };
}
/**
 * Compare two projections so a row keeps its previous render while its own
 * active tasks are unchanged, even when another Session's tasks move.
 * @param left - current projection.
 * @param right - previously selected projection.
 * @returns whether both projections describe the same active tasks.
 */
function sameSessionScheduleFacts(left, right) {
    return left.hasActive === right.hasActive
        && left.records.length === right.records.length
        && left.records.every((record, index) => record === right.records[index]);
}
/**
 * Select one Session's active-task facts from the shared Host catalog.
 * @param useCatalog - selector hook bound to the shared Host catalog observable.
 * @param sessionId - Session whose row is observed; reading activates nothing.
 * @returns this Session's facts, stable across other Sessions' updates.
 */
export function useSessionScheduleFacts(useCatalog, sessionId) {
    return useCatalog(snapshot => selectSessionScheduleFacts(snapshot, sessionId), sameSessionScheduleFacts);
}
//# sourceMappingURL=session-schedule-state.js.map