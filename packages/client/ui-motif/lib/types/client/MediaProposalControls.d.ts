import type { ReviewedMediaPlan } from './MediaWorkbench.tsx';
/** Uses the existing Brand Session sender. No alternate provider and no automatic render. */
export declare function MediaProposalControls({ brand, file, send, apply }: {
    brand: string;
    file: File | undefined;
    send: ((prompt: string, signal: AbortSignal) => Promise<{
        ok: boolean;
        message: string;
    }>) | undefined;
    apply: (clips: ReviewedMediaPlan['clips']) => void;
}): import("react").JSX.Element;
//# sourceMappingURL=MediaProposalControls.d.ts.map