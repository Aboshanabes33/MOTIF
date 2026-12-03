import { type PluginOperationRecord } from '@deepseek-ai/dsh-plugin-manager/diagnostic';
/** Resource budgets for auxiliary history collection, independent of basic crash report writing. */
export interface OperationHistoryReadLimits {
    readonly bytes: number;
    readonly recordBytes: number;
    readonly records: number;
}
/** Collection facts; incomplete history must not be interpreted as absence of plugin changes. */
export interface OperationHistoryReadResult {
    readonly records: readonly PluginOperationRecord[];
    readonly bytesRead: number;
    /** Owned history segments from which at least one byte was read. */
    readonly filesRead: number;
    readonly truncated: boolean;
    readonly invalidRecords: number;
    readonly unavailableFiles: number;
    readonly cancelled: boolean;
}
/**
 * Read only the bounded tails of the two owned history files, newest segment first.
 * Cancellation is observed between bounded records after yielding to Worker messages and stops subsequent I/O and parsing.
 * A segment is deduplicated as already read when its handle reports the exact bigint identity of
 * the segment already read; the predecessor is skipped, so its records are not collected twice and
 * records appended to it after the read are not collected.
 * An already-issued OS read must settle before its handle closes.
 * @param directory - Desktop's operation history directory; unrelated files are never enumerated.
 * @param limits - Positive byte, record-size and record-count budgets.
 * @param signal - Caller-owned collection deadline or shutdown cancellation.
 * @returns Partial records and explicit omissions; filesystem failures never reject the collection.
 */
export declare function readOperationHistory(directory: string, limits: OperationHistoryReadLimits, signal: AbortSignal): Promise<OperationHistoryReadResult>;
//# sourceMappingURL=operation-history.d.ts.map