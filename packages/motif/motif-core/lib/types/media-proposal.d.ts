import { type EditPlan } from './media-pipeline.ts';
export declare class MediaProposals {
    private readonly proposals;
    create(root: string, source: string, instruction: string): Promise<{
        id: string;
        prompt: string;
    }>;
    read(root: string, id: string): Promise<EditPlan | undefined>;
}
//# sourceMappingURL=media-proposal.d.ts.map