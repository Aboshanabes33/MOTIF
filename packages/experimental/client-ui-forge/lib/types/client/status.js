/** Status derivations shared by the header entry, the change request cards, and the changes view. */
/** Dictionary key of each tone's state name. */
export const TONE_LABEL = {
    open: 'change.state.open',
    blocked: 'change.state.blocked',
    draft: 'change.state.draft',
    merged: 'change.state.merged',
    closed: 'change.state.closed',
    unknown: 'change.state.unknown',
};
const SETTLED = {
    none: 'none',
    pending: 'running',
    success: 'passed',
};
/**
 * Pick the glyph tone of a change request: an open draft is always `draft`;
 * any other open one is `blocked` while its checks failed, changes were
 * requested, or it conflicts with its base, and running checks, a pending
 * review, and an unknown mergeability only wait and keep it `open`.
 * @param snapshot - latest snapshot or listed state, or null before the first one.
 * @returns the tone.
 */
export function toneOf(snapshot) {
    if (snapshot === null)
        return 'unknown';
    if (snapshot.state !== 'open')
        return snapshot.state;
    if (snapshot.draft)
        return 'draft';
    if (snapshot.checksRollup === 'failure' || snapshot.reviewDecision === 'changes-requested' || snapshot.mergeability === 'conflicting') {
        return 'blocked';
    }
    return 'open';
}
/**
 * Count the listed checks by outcome.
 * @param checks - checks of the head commit.
 * @returns the counts.
 */
export function checkCounts(checks) {
    let failed = 0;
    let running = 0;
    let passed = 0;
    let cancelled = 0;
    for (const check of checks) {
        if (check.state === 'failure')
            failed++;
        else if (check.state === 'pending')
            running++;
        else if (check.state === 'success')
            passed++;
        else if (check.state === 'cancelled')
            cancelled++;
    }
    return { failed, running, passed, cancelled, other: checks.length - failed - running - passed - cancelled };
}
/**
 * Summarize the checks of a change request from the host's combined outcome.
 * @param snapshot - change request status.
 * @returns the combined outcome with its failure or cancellation count.
 */
export function ciSummary(snapshot) {
    if (snapshot.checksRollup === 'failure') {
        if (snapshot.checksTruncated)
            return { kind: 'failed', count: 0 };
        const counts = checkCounts(snapshot.checks);
        return counts.failed === 0 && counts.cancelled > 0
            ? { kind: 'cancelled', count: counts.cancelled }
            : { kind: 'failed', count: counts.failed };
    }
    return { kind: SETTLED[snapshot.checksRollup] };
}
/**
 * Pick the flag a collapsed card names: requested changes before merge
 * conflicts before draft state; only open change requests carry one.
 * @param snapshot - change request status.
 * @returns the flag, or undefined when none applies.
 */
export function flagOf(snapshot) {
    if (snapshot.state !== 'open')
        return undefined;
    if (snapshot.reviewDecision === 'changes-requested')
        return 'changesRequested';
    if (snapshot.mergeability === 'conflicting')
        return 'conflicting';
    return snapshot.draft ? 'draft' : undefined;
}
/**
 * Whether a change request needs the user, the condition its card draws as `blocked`.
 * @param entry - bound change request.
 * @returns whether the header marks it.
 */
export function needsAttention(entry) {
    return toneOf(entry.snapshot) === 'blocked';
}
/**
 * Pick the cards a Session's panel opens before the user expands or collapses
 * one: the card of the only bound change request, whatever its state; none
 * while the Session binds several.
 * @param entries - bound change requests.
 * @returns the URLs of the cards that start expanded.
 */
export function defaultExpanded(entries) {
    return new Set(entries.length === 1 ? entries.map(entry => entry.url) : []);
}
/**
 * Find the open change request, drafts included, whose head is the checked-out branch.
 * @param state - panel state of the Session.
 * @returns the change request, or undefined without one or while HEAD is detached.
 */
export function openChangeRequestOf(state) {
    const branch = state.checkout.state === 'ready' ? state.checkout.checkout.branch : null;
    if (branch === null)
        return undefined;
    return state.changeRequests.find(entry => entry.snapshot?.state === 'open' && entry.snapshot.headBranch === branch);
}
/**
 * Read the change request number: the provider's reference, else the number at the end of the URL path.
 * @param entry - bound change request.
 * @returns the number, or null when neither names one.
 */
export function numberOf(entry) {
    if (entry.ref !== null)
        return entry.ref.number;
    const [, digits = ''] = /\/(\d+)\/?(?:[?#].*)?$/s.exec(entry.url) ?? [];
    const number = Number(digits);
    return digits.length > 0 && Number.isSafeInteger(number) ? number : null;
}
/**
 * Measure how long a completed check ran.
 * @param check - one check.
 * @returns elapsed milliseconds, or undefined when either time is unknown or they are out of order.
 */
export function checkDuration(check) {
    if (check.startedAt === null || check.completedAt === null)
        return undefined;
    const elapsed = Date.parse(check.completedAt) - Date.parse(check.startedAt);
    return Number.isFinite(elapsed) && elapsed >= 0 ? elapsed : undefined;
}
//# sourceMappingURL=status.js.map