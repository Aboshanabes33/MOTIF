import { type CaptionCue } from './media-captions.ts';
export interface EditPlan {
    version: 1;
    source: string;
    clips: {
        start: number;
        end: number;
        title?: string;
    }[];
}
export interface MediaTools {
    ffmpeg: string;
    ffprobe: string;
    whisper: string;
    hyperframes: string;
}
export type MediaStage = 'probe' | 'transcribe' | 'cut' | 'compose' | 'render' | 'verify' | 'completed' | 'failed' | 'cancelled';
export interface ProcessRequest {
    file: string;
    args: string[];
    cwd: string;
    signal: AbortSignal;
    timeout: number;
    env?: NodeJS.ProcessEnv;
}
export type ProcessRunner = (request: ProcessRequest) => Promise<{
    stdout: string;
    stderr: string;
}>;
/** Reject arbitrary operations and enforce resource budgets before any process starts. */
export declare function validateEditPlan(value: EditPlan): void;
/** Resolve symlinks before checking containment; never pass remote URLs to FFmpeg. */
export declare function mediaSource(root: string, input: string): Promise<string>;
/** Build only controlled finite HTML; instructions cannot introduce scripts or remote media. */
export declare function compositionHtml(clips: EditPlan['clips'], captions?: CaptionCue[]): string;
export interface TranscriptSegment {
    start: number;
    end: number;
    text: string;
    words?: {
        start: number;
        end: number;
        word: string;
    }[];
}
export interface Transcript {
    language?: string;
    segments: TranscriptSegment[];
}
export declare function validateTranscript(value: unknown): Transcript;
/** Run a structured plan with exact output verification. No model or provider selection occurs here. */
export declare function renderEdit(root: string, plan: EditPlan, options: {
    tools: MediaTools;
    signal: AbortSignal;
    onStage?(stage: MediaStage): void;
    run: ProcessRunner;
    /** Whole-job deadline, including transcription and every render stage. */
    timeoutMs?: number;
    /** Maximum workspace bytes retained by this job. */
    maxBytes?: number;
    /** Bind the private execution snapshot to the bytes approved at review. */
    sourceHash?: string;
}): Promise<{
    jobId: string;
    output: string;
    transcript: Transcript;
}>;
//# sourceMappingURL=media-pipeline.d.ts.map