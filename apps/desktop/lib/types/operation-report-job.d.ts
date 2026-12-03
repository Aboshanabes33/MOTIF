import type { OperationReportLimits } from './operation-report.ts';
import type { OperationJournalStatus } from './operation-journal.ts';
/** Facts passed to the isolated collector after the basic report is saved. */
export interface OperationReportJobInput {
    readonly reportPath: string;
    readonly directory: string;
    readonly limits: OperationReportLimits;
    readonly journal: OperationJournalStatus | null;
}
/** Collection and cooperative shutdown share one total budget. */
export interface OperationReportJobOptions {
    /** Deadline for requesting forced termination, including Worker startup. */
    readonly timeoutMs: number;
    /** Reserved part of timeoutMs for cancellation and resource cleanup. */
    readonly cancellationGraceMs: number;
}
/** Cancellation can leave a partial append; the independently saved basic report remains valid. */
export interface OperationReportJobResult {
    readonly appended: boolean;
    readonly timedOut: boolean;
    readonly cancelled: boolean;
}
/**
 * Collect history, request cooperative cancellation, then force termination if cleanup exceeds its budget.
 * @param input - Bounded collection request for an existing basic report.
 * @param options - Total deadline and the cleanup window reserved within it.
 * @param signal - Application shutdown or recovery cancellation; an already-aborted signal prevents startup.
 * @returns Append outcome only after Worker exit; cancellation or termination requests alone do not confirm exit.
 */
export declare function runOperationReportJob(input: OperationReportJobInput, options: OperationReportJobOptions, signal: AbortSignal): Promise<OperationReportJobResult>;
//# sourceMappingURL=operation-report-job.d.ts.map