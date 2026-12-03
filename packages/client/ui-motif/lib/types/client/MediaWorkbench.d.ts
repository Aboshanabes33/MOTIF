export interface ReviewedMediaPlan {
    version: 1;
    source: string;
    clips: {
        start: number;
        end: number;
        title?: string;
    }[];
}
/** Pure review validation mirrors the Host's restricted media-plan contract. */
export declare function reviewMediaPlan(source: string, duration: number, clips: ReviewedMediaPlan['clips']): ReviewedMediaPlan;
/** Local-only review surface. Does not upload footage or execute a renderer. */
export declare function MediaWorkbench({ brand, sendProposal }: {
    brand?: string;
    sendProposal?: ((prompt: string, signal: AbortSignal) => Promise<{
        ok: boolean;
        message: string;
    }>) | undefined;
}): import("react").JSX.Element;
//# sourceMappingURL=MediaWorkbench.d.ts.map