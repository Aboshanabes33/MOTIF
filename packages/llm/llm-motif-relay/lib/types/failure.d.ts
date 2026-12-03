/**
 * Failure classification for one relay send. Every outcome maps to one fixed,
 * actionable message and one provider-neutral failure code; the relay never
 * retries on another backend and never hides which backend failed.
 *
 * @module @deepseek-ai/dsh-llm-motif-relay/failure
 */
import type { BuiltinLlmFailureCode } from '@deepseek-ai/dsh-llm';
import type { SubagentResult } from '@deepseek-ai/dsh-subagent';
/** Stable reasons a relay send can fail. */
export type RelayFailureKind = 'api-key-failed' | 'not-signed-in' | 'limit-reached' | 'runtime-unavailable' | 'timeout' | 'cancelled' | 'empty-answer';
/** One actionable relay failure. */
export interface RelayFailure {
    /** Stable reason a surface can branch on without reading the message. */
    readonly kind: RelayFailureKind;
    /** Complete, actionable sentence shown to the user. */
    readonly message: string;
    /** Provider-neutral LLM failure code carried by the terminal stream finish. */
    readonly code: BuiltinLlmFailureCode;
}
/** Fixed deployment facts one classification needs. */
export interface RelayFailureContext {
    /** This send selected a stored Host key rather than native login. */
    readonly apiKeyMode?: boolean;
    /** Registered command-line backend name (`claude-code`, `codex`, or a deployment name). */
    readonly backend: string;
    /** Deadline applied to one send. */
    readonly timeoutMs: number;
    /** Whether this computer stores a sign-in for the backend. */
    readonly signIn: SignInState;
}
/** Whether a local sign-in can be observed, cannot be observed, or is absent. */
export type SignInState = 'present' | 'absent' | 'unknown';
/** Inputs for {@link detectSignInState}, all explicit so tests need no real home directory. */
export interface SignInFacts {
    /** Node platform name; the macOS keychain hides Claude Code sign-in from this check. */
    readonly platform: string;
    /** User home directory supplying the default configuration folder. */
    readonly home: string;
    /** Launch environment supplying `CLAUDE_CONFIG_DIR` / `CODEX_HOME`. */
    readonly env: Readonly<Record<string, string | undefined>>;
    /** Synchronous existence check for one absolute path. */
    readonly exists: (path: string) => boolean;
}
/**
 * Decide whether this computer stores a sign-in the backend can read.
 * @param backend - registered command-line backend name.
 * @param facts - platform, home directory, launch environment, and existence check.
 * @returns `present`, `absent`, or `unknown` when the backend or platform hides the answer.
 */
export declare function detectSignInState(backend: string, facts: SignInFacts): SignInState;
/**
 * Build {@link SignInFacts} from the running Host.
 * @param options - optional existence check override for tests.
 * @returns facts describing this computer's native configuration folders.
 */
export declare function hostSignInFacts(options?: {
    readonly exists?: (path: string) => boolean;
}): SignInFacts;
/**
 * The failure reported when this computer stores no sign-in for the backend.
 * @param context - backend identity, deadline, and sign-in state.
 * @returns the actionable sign-in failure.
 */
export declare function missingSignInFailure(context: RelayFailureContext): RelayFailure;
/**
 * Classify one failed command-line diagnostic.
 *
 * Providers publish only fixed, safe facts: product, lifecycle stage, category,
 * and observed process outcome. Classification reads those facts, never raw
 * product text.
 * @param diagnostic - provider diagnostic, when the provider supplied one.
 * @param context - backend identity, deadline, and sign-in state.
 * @returns the matching actionable failure.
 */
export declare function classifyDiagnostic(diagnostic: string | undefined, context: RelayFailureContext): RelayFailure;
/**
 * Classify one settled subagent result.
 * @param result - terminal result returned by the command-line backend.
 * @param context - backend identity, deadline, and sign-in state.
 * @returns the failure to report, or undefined for a successful answer or a local cancellation.
 */
export declare function failureFromResult(result: SubagentResult, context: RelayFailureContext): RelayFailure | undefined;
/**
 * Classify a rejection from the subagent start boundary.
 * @param error - rejection raised before the run published.
 * @param context - backend identity, deadline, and sign-in state.
 * @returns the matching actionable failure.
 */
export declare function failureFromError(error: unknown, context: RelayFailureContext): RelayFailure;
/**
 * The failure reported when the user cancels the send.
 * @param context - backend identity, deadline, and sign-in state.
 * @returns the cancellation failure.
 */
export declare function cancelledFailure(context: RelayFailureContext): RelayFailure;
/**
 * The failure reported when the deadline expires.
 * @param context - backend identity and the deadline that expired.
 * @returns the timeout failure.
 */
export declare function timeoutFailureFor(context: RelayFailureContext): RelayFailure;
//# sourceMappingURL=failure.d.ts.map