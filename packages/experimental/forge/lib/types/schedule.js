/** Poll cadence for watched change requests. */
/**
 * Choose the delay before the next poll of one change request. Failures back
 * off exponentially from the active interval; merged change requests stop
 * polling, while closed ones use the idle cadence to detect reopening.
 * @param result - latest snapshot or failure.
 * @param failures - consecutive failures, counting `result` when it is one.
 * @param intervals - configured cadence.
 * @returns the delay in milliseconds, or undefined after a terminal state.
 */
export function nextPollDelay(result, failures, intervals) {
    if ('code' in result)
        return Math.min(intervals.maxBackoffMs, intervals.activeIntervalMs * 2 ** failures);
    if (result.state === 'merged')
        return undefined;
    if (result.state === 'closed')
        return intervals.idleIntervalMs;
    return result.checksRollup === 'pending' || result.mergeability === 'unknown' ? intervals.activeIntervalMs : intervals.idleIntervalMs;
}
//# sourceMappingURL=schedule.js.map