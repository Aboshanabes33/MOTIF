/** Same-origin owner transport; never accepts an arbitrary API origin or bearer token. */
import type { ReviewedMediaPlan } from './MediaWorkbench.tsx';
export interface ImportedMedia {
    id: string;
    source: string;
    bytes: number;
}
export interface ServerMediaRevision {
    id: string;
    sourceId: string;
    plan: ReviewedMediaPlan;
}
export interface MediaStatus {
    id: string;
    state: string;
    stage?: string;
}
export declare function mediaClient(brand: string, request?: typeof fetch): {
    readiness: (signal?: AbortSignal) => Promise<{
        available: boolean;
        proposalAvailable?: boolean;
        reason?: string;
    }>;
    import(file: File, signal: AbortSignal): Promise<ImportedMedia>;
    proposal: (sourceId: string, instruction: string, signal: AbortSignal) => Promise<{
        id: string;
        prompt: string;
    }>;
    readProposal(proposal: string, signal: AbortSignal): Promise<{
        state: "pending" | "ready";
        plan?: ReviewedMediaPlan;
    }>;
    review: (sourceId: string, clips: ReviewedMediaPlan["clips"], signal: AbortSignal) => Promise<ServerMediaRevision>;
    start: (revision: string, signal: AbortSignal) => Promise<MediaStatus>;
    status(job: string, signal: AbortSignal): Promise<MediaStatus>;
    cancel(job: string, signal: AbortSignal): Promise<void>;
    history: (signal: AbortSignal) => Promise<{
        jobs: MediaStatus[];
    }>;
    output: (job: string) => string;
};
//# sourceMappingURL=media-client.d.ts.map