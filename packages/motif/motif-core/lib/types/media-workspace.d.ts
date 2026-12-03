import { type EditPlan } from './media-pipeline.ts';
interface ImportedSource {
    id: string;
    root: string;
    source: string;
    bytes: number;
    hash: string;
}
export interface ReviewedRevision {
    id: string;
    sourceId: string;
    hash: string;
    plan: EditPlan;
}
/** Imports are immutable random-name snapshots; wire callers never select an output path. */
export declare class MediaWorkspace {
    private readonly maxSourceBytes;
    private readonly maxRuntimeBytes;
    private readonly sources;
    private readonly revisions;
    private importing;
    constructor(maxSourceBytes?: number, maxRuntimeBytes?: number);
    /** Recount retained imports/jobs from disk, including previous Host lifetimes. Fail closed on unsafe entries. */
    ensureBudget(runtimeRoot: string, reservation: number): Promise<void>;
    /** Resolve the actual Brand directory and reject sibling/escaping links. */
    brandRoot(root: string, brandId: string): Promise<string>;
    /** One bounded upload at a time, no overwrite, no filename-derived disk paths. */
    import(root: string, filename: string, content: AsyncIterable<Uint8Array>, signal: AbortSignal): Promise<{
        id: string;
        source: string;
        bytes: number;
    }>;
    /** The source belongs to the selected Brand, not a path supplied by the renderer. */
    source(root: string, id: string): ImportedSource;
    /** Review returns a server revision; submission later uses only this id. */
    review(root: string, sourceId: string, clips: EditPlan['clips']): ReviewedRevision;
    /** Consume once, fail closed across Host restart, verify immutable imported bytes again. */
    consume(root: string, id: string, signal: AbortSignal): Promise<{
        plan: EditPlan;
        sourceHash: string;
    }>;
}
export {};
//# sourceMappingURL=media-workspace.d.ts.map