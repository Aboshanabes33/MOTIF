/** Internal Host job ownership for reviewed media plans. Not a Remote API. */
import { type EditPlan, type MediaStage, type MediaTools, type ProcessRunner } from './media-pipeline.ts';
/** Snapshot of one local runtime job. Callers receive copies, never controllers. */
export interface MediaJobStatus {
    readonly id: string;
    readonly state: MediaStage | 'queued';
}
/** One job per Brand and a fixed runtime-wide concurrency cap. */
export declare class MediaJobs {
    private readonly concurrency;
    private readonly active;
    private disposed;
    private readonly pending;
    constructor(concurrency?: number);
    /** No auth claim: only trusted Host code may instantiate and call this class. */
    status(brand: string): MediaJobStatus | undefined;
    /** Cancel only the selected Brand's local run. Account authorization belongs to the eventual carrier. */
    cancel(brand: string): void;
    /** Reject excess work instead of silently starting or queuing unbounded renders. */
    start(brand: string, root: string, plan: EditPlan, options: {
        tools: MediaTools;
        run: ProcessRunner;
        signal: AbortSignal;
        timeoutMs?: number;
        sourceHash?: string;
        maxBytes?: number;
    }): Promise<{
        jobId: string;
        output: string;
        transcript: import("./media-pipeline.ts").Transcript;
    }>;
    /** Abort active work on Host shutdown. Use drain to await actual process teardown. */
    dispose(): void;
    /** Abort and wait for every in-flight render and runner cleanup before shutdown completes. */
    drain(): Promise<void>;
}
/** Unverified flows stay disabled, independently of whether binaries happen to exist. */
export declare const MEDIA_EDITOR_READINESS: Readonly<{
    available: false;
    reason: "Media editing is not ready: constrained Session proposals, speech selection, full shell/desktop acceptance and deployment provisioning remain unverified.";
}>;
//# sourceMappingURL=media-jobs.d.ts.map