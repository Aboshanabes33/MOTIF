/**
 * Per-installation UUID owned by `llm-pi-ai` for third-party pi-ai sign-in flows
 * (such as OpenAI's Sign in with ChatGPT `LoginOptions.getDeviceId`).
 *
 * Persisted at `$DSH_HOME/state/llm-pi-ai/installation-id` via {@link dshPath}
 * rather than in the credentials seam (`ctx.credentials`): `.credentials.yaml`
 * stores user secrets and authorization grants, and {@link credentialStoreFrom}
 * maps every record in scope `llm-pi-ai` to a signed-in provider entry, whereas
 * this identifier is non-secret installation state that must survive provider
 * sign-outs and credential resets. It is also independent of
 * `deepseekAccount.getDeviceIdentity()`, which identifies the user to DeepSeek
 * and must not be sent to OpenAI.
 *
 * @module dsh-llm-pi-ai/installation-id
 */
/** Options for resolving or creating the persisted installation ID. */
export interface InstallationIdOptions {
    /** Override the target path; defaults to `dshPath('state', 'llm-pi-ai', 'installation-id')`. */
    path?: string;
    /** Aborts lock acquisition and file setup before persistence completes. */
    signal?: AbortSignal;
    /** UUID generator override for tests; defaults to `crypto.randomUUID`. */
    randomUUID?: () => string;
}
/** Default file holding the per-installation UUID under the Motif home. */
export declare function defaultInstallationIdPath(): string;
/**
 * Return the installation's persisted UUID, generating and atomically saving one
 * under a cross-process file lock on first use.
 *
 * Reads stay lock-free because writes replace the file atomically via
 * {@link writeFileAtomic}. When the file is absent, {@link withFileLock}
 * serializes creation and re-reads inside the lock so concurrent first runs
 * converge on the same UUID. Read errors (other than `ENOENT`), malformed
 * file contents, and write or lock failures reject with {@link LlmError}
 * (`AUTH`) rather than falling back to a throwaway UUID.
 * @param options - optional path, cancellation signal, and UUID generator overrides.
 * @returns the persisted UUID string.
 */
export declare function resolveOrCreateInstallationId(options?: InstallationIdOptions): Promise<string>;
//# sourceMappingURL=installation-id.d.ts.map