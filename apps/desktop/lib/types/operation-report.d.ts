import { type OperationHistoryReadLimits } from './operation-history.ts';
import type { OperationJournalStatus } from './operation-journal.ts';
/** Read budgets and the complete appended section's UTF-8 byte budget. */
export interface OperationReportLimits extends OperationHistoryReadLimits {
    readonly outputBytes: number;
}
/**
 * Append a bounded summary without rewriting the basic report's bytes.
 * A missing completion marker means the auxiliary section is unavailable or incomplete.
 * @param reportPath - Successfully saved basic report.
 * @param directory - Owned operation history directory.
 * @param limits - Read and parse budgets.
 * @param signal - Collection deadline or shutdown cancellation; already-issued OS I/O must settle.
 * @param journal - Current writer status, or null when this shell has not received operation records.
 * @returns Whether the complete auxiliary section was appended.
 */
export declare function appendOperationReport(reportPath: string, directory: string, limits: OperationReportLimits, signal: AbortSignal, journal: OperationJournalStatus | null): Promise<boolean>;
//# sourceMappingURL=operation-report.d.ts.map