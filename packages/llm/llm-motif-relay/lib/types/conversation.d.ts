/**
 * Deterministic conversation digest and Edit Request selection for a relay
 * send. The command-line agent never sees the Session, so the earlier turns
 * enter the task only through this fixed-budget text.
 *
 * @module @deepseek-ai/dsh-llm-motif-relay/conversation
 */
import type { RequestMessage } from '@deepseek-ai/dsh-llm';
import type { ConversationSummary } from './task.ts';
/** Budget applied to the earlier conversation carried into one relay task. */
export interface ConversationBudget {
    /** Earlier messages kept, newest last; the current Edit Request never counts. */
    readonly maxMessages: number;
    /** Characters kept across the retained messages; the oldest text is removed first. */
    readonly maxChars: number;
}
/**
 * Locate the Edit Request that started this relay call.
 * @param messages - assembled conversation messages, oldest first.
 * @returns the last non-blank user text, or undefined when the request carries no user text.
 */
export declare function latestEditRequest(messages: readonly RequestMessage[]): string | undefined;
/**
 * Summarize the conversation that precedes the Edit Request within fixed budgets.
 *
 * The newest messages survive first, so a follow-up keeps the answer it
 * depends on. Messages dropped by either budget are counted, never silently
 * lost from the report.
 * @param messages - assembled conversation messages, oldest first.
 * @param budget - retained message count and character budget.
 * @returns digest lines plus the number of earlier messages the budget dropped.
 */
export declare function conversationSummary(messages: readonly RequestMessage[], budget: ConversationBudget): ConversationSummary;
//# sourceMappingURL=conversation.d.ts.map