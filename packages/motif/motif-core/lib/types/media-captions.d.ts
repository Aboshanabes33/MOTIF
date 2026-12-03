/** Transcript timestamps are data. Retiming follows the reviewed cut order, including repeated source ranges. */
import type { EditPlan, Transcript } from './media-pipeline.ts';
export interface CaptionCue {
    start: number;
    end: number;
    text: string;
}
export declare function cutCaptions(transcript: Transcript, clips: EditPlan['clips']): CaptionCue[];
export declare function captionsVtt(cues: CaptionCue[]): string;
//# sourceMappingURL=media-captions.d.ts.map