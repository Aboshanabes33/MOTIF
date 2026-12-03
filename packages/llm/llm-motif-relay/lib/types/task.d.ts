/**
 * Pure composition of the one self-contained task text a relay send gives a
 * command-line agent. Every run is fresh, so the text must carry the Brand
 * definition, the timeline read from disk, the earlier conversation, and the
 * Edit Request; nothing else reaches the child.
 *
 * @module @deepseek-ai/dsh-llm-motif-relay/task
 */
/** Brand definition text read from the Brand folder, absent when the Brand has none. */
export interface BrandDefinition {
    /** Exact file text, including whitespace the user wrote. */
    readonly text: string;
}
/** One timeline file read from the Brand folder. */
export interface TimelineFile {
    /** Repository-independent path relative to the Brand folder, using `/` separators. */
    readonly path: string;
    /** Exact file text. */
    readonly text: string;
}
/** Deterministic digest of the conversation that precedes the Edit Request. */
export interface ConversationSummary {
    /** Digest lines, oldest first; empty when no earlier message remains in budget. */
    readonly text: string;
    /** Earlier messages the digest budget dropped. */
    readonly omittedMessages: number;
}
/** Everything one relay task text is built from. */
export interface RelayTaskInput {
    /** Latest user message in the Session, taken verbatim. */
    readonly editRequest: string;
    /** Brand definition, or undefined when the Brand folder has no definition file. */
    readonly brand: BrandDefinition | undefined;
    /** Timeline files in deterministic filename order. */
    readonly timelineFiles: readonly TimelineFile[];
    /** Digest of the earlier conversation. */
    readonly conversation: ConversationSummary;
}
/**
 * Build the exact task text for one fresh command-line agent run.
 *
 * The result depends only on its input: no clock, environment, or path outside
 * the Brand folder reaches it, so a replayed input yields byte-identical text.
 * @param input - Edit Request, Brand definition, timeline files, and conversation digest.
 * @returns the complete task text, ending with exactly one newline.
 */
export declare function buildRelayTask(input: RelayTaskInput): string;
//# sourceMappingURL=task.d.ts.map