/**
 * Model-route adapter that delegates every request to one configured
 * command-line backend and returns only its final answer as the assistant
 * message. The Session, its log, and its turns stay ordinary; only the model
 * call leaves the Host.
 *
 * @module @deepseek-ai/dsh-llm-motif-relay/adapter
 */
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { ContentBlock, GenerateOptions, LlmModelInfo, LlmProviderInfo, LlmResolvedModelInfo, StreamChunk } from '@deepseek-ai/dsh-llm';
import { LlmAdapter } from '@deepseek-ai/dsh-llm';
import type { SessionId } from '@deepseek-ai/dsh-session';
import type { SubagentActivation } from '@deepseek-ai/dsh-subagent';
import type { BrandSnapshot, BrandFileConfig } from './brand.ts';
import type { ConversationBudget } from './conversation.ts';
import type { SignInFacts } from './failure.ts';
import type { RelayStatus } from './status.ts';
/** Live Session target of one relay send. */
export interface RelayTarget {
    /** Exact live Agent the command-line child is created under. */
    readonly agent: Agent;
    /** Absolute Brand folder holding the definition and timeline files. */
    readonly brandRoot: string;
}
/** One model a relay route offers; each maps to its own subagent provider instance. */
export interface RelayModel {
    /** Model id the Session stores and the request carries. */
    readonly id: string;
    /** Registered subagent provider instance that runs this model. */
    readonly provider: string;
    /** Selector label. */
    readonly name: string;
    /** Optional user-facing distinction between otherwise similar models. */
    readonly description?: string;
    /** Command-line backend the provider runs (`claude-code` or `codex`), for sign-in instructions and status. */
    readonly backend: string;
}
/** One delegation accepted by the configured backend. */
export interface RelayStartSpec {
    /** Delegating parent Agent, used for origin, directory, and depth. */
    readonly parent: Agent;
    /** Subagent provider instance selected for this send. */
    readonly provider: string;
    /** The single composed task text. */
    readonly prompt: readonly ContentBlock[];
    /** Cancellation owned by this send; it aborts before publication only. */
    readonly signal: AbortSignal;
}
/** Host capabilities one relay send needs. */
export interface RelayHost {
    /** Host-only key presence check; no secret enters this adapter. */
    hasApiKey?(backend: string): Promise<boolean>;
    /**
     * Resolve the live Session this request belongs to.
     * @param sessionId - Session identity stamped on the model request.
     * @returns the Agent and its Brand folder, or undefined when no Agent owns it.
     */
    resolve(sessionId: SessionId): RelayTarget | undefined;
    /**
     * Start one caller-delivered child under the selected provider instance.
     * @param spec - parent, provider, task text, and cancellation.
     * @returns the accepted activation.
     */
    start(spec: RelayStartSpec): Promise<SubagentActivation>;
    /**
     * Read the Brand folder for this send.
     * @param brandRoot - absolute Brand folder path.
     * @returns the definition and timeline within the configured budget.
     */
    readBrand(brandRoot: string): Promise<BrandSnapshot>;
    /**
     * Publish one coarse status fact.
     * @param sessionId - Session whose turn is delegating.
     * @param backend - command-line backend that ran the send.
     * @param model - relay model selected for the send.
     * @param status - state reached.
     */
    status(sessionId: SessionId, backend: string, model: string, status: RelayStatus): void;
}
/** Fixed budgets applied to every relay send. */
export interface RelayAdapterLimits {
    /** Brand definition and timeline file rules. */
    readonly brand: BrandFileConfig;
    /** Earlier-conversation budget. */
    readonly conversation: ConversationBudget;
    /** Deadline for one send, after which the child is disposed. */
    readonly timeoutMs: number;
}
/** Construction inputs for {@link RelayAdapter}. */
export interface RelayAdapterOptions {
    /** Models this route offers, each backed by its own subagent provider instance. */
    readonly models: readonly RelayModel[];
    /** Model id selected when the request carries none. */
    readonly defaultModel: string;
    /** Human-readable route name for selectors and diagnostics. */
    readonly displayName: string;
    /** Host capabilities the adapter delegates through. */
    readonly host: RelayHost;
    /** Fixed budgets. */
    readonly limits: RelayAdapterLimits;
    /** Local sign-in facts used to report a missing login instead of a generic startup failure. */
    readonly signIn: SignInFacts;
}
/**
 * Stream one relay send as text chunks.
 *
 * The request's `sessionId` selects the live Agent and Brand folder; the last
 * user text becomes the Edit Request; earlier messages become the conversation
 * digest. Nothing else from the assembled request reaches the child.
 */
export declare class RelayAdapter extends LlmAdapter {
    private readonly options;
    constructor(options: RelayAdapterOptions);
    /**
     * Describe this route for selectors and diagnostics.
     * @param provider - route this adapter registered.
     * @returns the route id and its display label.
     */
    providerInfo(provider: string): LlmProviderInfo;
    /**
     * Advertise every model this route was configured with.
     * @param provider - route this adapter registered.
     * @returns the configured models in declaration order.
     */
    listModels(provider: string): Promise<readonly LlmModelInfo[]>;
    /**
     * Resolve the relay model without network I/O.
     * @param provider - route this adapter registered.
     * @param model - exact model id.
     * @returns provider/model identity only.
     */
    resolveModel(provider: string, model: string): Promise<LlmResolvedModelInfo>;
    /**
     * Delegate one assembled model request and stream the child's final answer.
     * @param options - assembled request; `sessionId` selects the Session and `messages` supply the task.
     * @returns one text block and a terminal `stop` finish, or a thrown `LlmError` for a classified failure.
     */
    stream(options: GenerateOptions): AsyncIterable<StreamChunk>;
}
//# sourceMappingURL=adapter.d.ts.map