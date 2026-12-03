/**
 * Motif relay: a model route that hands the user's Edit Request to a
 * command-line agent (Claude Code or Codex) running in the Brand folder and
 * returns only that agent's final answer to the same conversation.
 *
 * The route composes the existing subagent providers; it starts no agent until
 * a Session sends a message, streams no progress, and never switches backend on
 * its own.
 *
 * @module @deepseek-ai/dsh-llm-motif-relay
 */
import type { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import type { RelayModel } from './adapter.ts';
import type { RelayStatusEvent } from './status.ts';
export declare const name = "motif-relay";
export declare const inject: string[];
/** One model a relay route offers, mapped to its own subagent provider instance. */
export interface RelayModelConfig {
    /** Model id the Session stores and the request carries. Defaults to the provider name. */
    id?: string;
    /** Registered subagent provider instance that runs this model. Defaults to the route backend. */
    provider?: string;
    /** Selector label. Defaults to the model id. */
    name?: string;
    /** Optional user-facing distinction between otherwise similar models. */
    description?: string;
    /** Command-line backend behind the provider, for sign-in instructions and status. Defaults to the route backend. */
    backend?: string;
}
/**
 * Deployment-owned relay settings. Permission mode and every other
 * command-line option belong to the subagent provider instance; this plugin
 * fixes only the route, the backends and models it offers, the Brand files, and
 * the budgets.
 */
export interface Config {
    /** Model-route name registered on `ctx.llm` (default `motif-relay`). */
    providerName?: string;
    /** Registered subagent backend that runs each send when `models` is omitted (default `claude-code`). */
    backend?: string;
    /** Model id selected by default (default: the first offered model). */
    model?: string;
    /**
     * Models this route offers. Each entry names a registered subagent provider
     * instance, so one provider row per native model is what makes a real
     * selector possible. Omitted means one model: the route backend itself.
     */
    models?: RelayModelConfig[];
    /** Selector label for this route (default: the backend name). */
    displayName?: string;
    /** Brand definition file relative to the Brand folder (default `brand.md`). */
    brandFile?: string;
    /** Timeline directory relative to the Brand folder (default `timeline`). */
    timelineDir?: string;
    /** Timeline file extensions carried into the task (default `['.md', '.json']`). */
    timelineExtensions?: string[];
    /** Timeline files carried by one task (default `20`). */
    maxTimelineFiles?: number;
    /** Timeline text bytes carried by one task (default `64000`). */
    maxTimelineBytes?: number;
    /** Earlier conversation messages carried into the task (default `6`). */
    conversationMessages?: number;
    /** Earlier conversation characters carried into the task (default `4000`). */
    conversationChars?: number;
    /** Deadline for one send in milliseconds (default `900000`, fifteen minutes). */
    timeoutMs?: number;
    /**
     * Native sign-in preflight (default `auto`). `skip` assumes a sign-in the Host
     * cannot see — for example credentials supplied through the provider row's `env`.
     */
    /** Enable Motif stored-key preflight only for routes wired to credential records. */
    storedCredentials?: boolean;
    signInCheck?: 'auto' | 'skip';
}
/** Schemastery declaration of every accepted relay setting. */
export declare const Config: z<Config>;
/** Every optional field with its default materialized. */
type ResolvedConfig = Required<Omit<Config, 'models'>> & {
    models: RelayModel[];
};
/**
 * Resolve one configuration generation, failing loud on an unusable value.
 * @param config - accepted plugin configuration.
 * @returns every field with its default materialized.
 */
export declare function resolveConfig(config: Config): ResolvedConfig;
declare module '@deepseek-ai/cordis' {
    interface Events {
        /**
         * One relay send reached a coarse state. `finished` and `failed` are terminal;
         * a cancelled send emits no terminal state because the turn itself reports it.
         * @mode emit
         * @param event - Session, backend, and state reached.
         */
        'motif-relay/status'(event: RelayStatusEvent): void;
    }
}
/**
 * Register the relay model route over the configured subagent providers.
 * @param ctx - context carrying the LLM, Agent, and subagent seams.
 * @param config - route, offered models, Brand-file rules, and budgets.
 */
export declare function apply(ctx: Context, config: Config): void;
export type * from './adapter.ts';
export type * from './brand.ts';
export type * from './conversation.ts';
export type * from './failure.ts';
export type * from './status.ts';
export type * from './task.ts';
export { buildRelayTask } from './task.ts';
export { conversationSummary, latestEditRequest } from './conversation.ts';
export { readBrandSnapshot } from './brand.ts';
export { cancelledFailure, classifyDiagnostic, detectSignInState, failureFromError, failureFromResult, missingSignInFailure, timeoutFailureFor, } from './failure.ts';
//# sourceMappingURL=index.d.ts.map