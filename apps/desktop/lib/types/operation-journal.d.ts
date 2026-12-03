/** Budgets include serialized JSON and its line delimiter. */
export interface OperationJournalLimits {
    readonly segmentBytes: number;
    readonly recordBytes: number;
    readonly queuedBytes: number;
}
/** In-memory omissions for the current shell lifetime; missing records never imply no operations occurred. */
export interface OperationJournalStatus {
    readonly dropped: number;
    readonly failed: number;
    readonly queuedBytes: number;
    readonly disabled: boolean;
    /** Damaged or oversized segments repaired; their lost record count is unknown. */
    readonly repairedSegments: number;
}
/** Owns two known files and one serial writer; the owning shell must exclude other writers. */
export declare class OperationJournal {
    private readonly directory;
    private readonly limits;
    private readonly queue;
    private queuedBytes;
    private dropped;
    private failed;
    private repairedSegments;
    private disabled;
    private closed;
    private writing;
    private initialized;
    private readonly abort;
    /**
     * @param directory - Directory reserved for the shell's operation journal.
     * @param limits - Positive byte budgets, with recordBytes no greater than either other budget.
     */
    constructor(directory: string, limits: OperationJournalLimits);
    /**
     * Queue one prevalidated, whitelisted JSON record without awaiting disk I/O.
     * @param record - An already serialized JSON object without literal line delimiters.
     * @returns Whether the record was accepted; disk failures are reported separately by status().
     */
    enqueue(record: string): boolean;
    /** @returns Current queue occupancy and omission counters. */
    status(): OperationJournalStatus;
    /** Stop accepting records and await completion of the owned writer. */
    close(): Promise<void>;
    /**
     * Wait for queued records during shutdown or installer handoff without holding the application indefinitely.
     * @param timeoutMs - Waiting budget before disabling the writer and cancelling subsequent I/O.
     * @returns True after the queue settles successfully; false immediately when disabled, or on failure or deadline.
     * False does not confirm that an issued OS request has settled.
     */
    drain(timeoutMs: number): Promise<boolean>;
    private startWriter;
    private writeQueue;
    private prepareSegments;
}
//# sourceMappingURL=operation-journal.d.ts.map