import type { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import type { MotifActionResult, MotifApiKeyRequest, MotifApiKeySaveRequest, MotifApiKeySaveResult, MotifApiKeyStatus, MotifApiKeyTestRequest, MotifApiKeyTestResult, MotifBackendRequest, MotifBrandCreateRequest, MotifBrandCreateResult, MotifSnapshot, MotifTimelineEntry, MotifTimelineRequest, MotifWebsiteAnalysisRequest, MotifWebsiteSuggestion } from './types.ts';
export type * from './types.ts';
export { createBrand, listBrands, listBrandsDetailed, listTimeline, brandMarkdown, normalizeIdentity, slugify, MotifBrandError, MotifBrandCorruptError, removeCreatedBrand } from './brand-store.ts';
export type { MotifBrandList } from './brand-store.ts';
export { createBrandWithWorkspace } from './create-brand-workspace.ts';
export type { BrandWorkspaceRegistry } from './create-brand-workspace.ts';
export { analyzeWebsite, parseWebsiteUrl } from './website-analysis.ts';
export type { WebsiteAnalysisInternals } from './website-analysis.ts';
export { reduceActivity } from './activity.ts';
export type { MotifActivity, MotifActivityEvent } from './activity.ts';
export { DEFAULT_COMMANDS, inspectConnections, installBackend, platformExecutable, signInBackend, testBackend, } from './connection.ts';
export type { ConnectionInternals, MotifCommands } from './connection.ts';
export { API_PROVIDERS, MOTIF_API_PROVIDERS, apiKeyStatus, credentialRecordKey, deleteApiKey, maskApiKey, saveApiKey, storedApiKey, testApiKey, validateApiKey, } from './credentials.ts';
export type { ApiKeyInternals, MotifApiProviderFacts, MotifCredentialStore } from './credentials.ts';
/** Deployment overrides. */
export interface Config {
    /** Directory holding every Brand folder (default `$DSH_HOME/data/motif-brands`). */
    root?: string;
    /** Claude Code executable name or absolute path (default `claude`). */
    claudeCommand?: string;
    /** Codex executable name or absolute path (default `codex`). */
    codexCommand?: string;
}
/** Schema declaration of every accepted setting. */
export declare const Config: z<Config>;
declare module '@deepseek-ai/cordis' {
    interface Context {
        /** Motif host services behind `ctx.remote.motif`. */
        motif: MotifController;
    }
}
/** Host owner of the `motif` Remote namespace. */
export declare class MotifController extends TypertRemoteService {
    static inject: string[];
    private readonly config;
    private readonly commands;
    private activity;
    private readonly diagnostics;
    private readonly telemetry;
    /**
     * @param ctx - Host context carrying Workspace registration and Remote access.
     * @param config - Brand root and executable overrides.
     */
    constructor(ctx: Context, config?: Config);
    /**
     * Read both backend cards and every Brand folder.
     * @returns the shell's one snapshot.
     */
    snapshot(): Promise<MotifSnapshot>;
    /**
     * Create a Brand folder, write its definition, and register it as a Workspace.
     * @param request - name, identity, and optional logo.
     * @returns the saved Brand and its Workspace id.
     * @throws {MotifBrandError} when the form or folder is unusable.
     */
    createBrand(request: MotifBrandCreateRequest): Promise<MotifBrandCreateResult>;
    /**
     * Analyze one public web page into a Brand identity suggestion for the form.
     * @param request - user-entered address.
     * @returns the suggested name and identity, plus the final page URL.
     * @throws {MotifBrandError} on an unusable address, unreachable page, or non-HTML answer.
     */
    analyzeWebsite(request: MotifWebsiteAnalysisRequest): Promise<MotifWebsiteSuggestion>;
    /**
     * Read one Brand's timeline files for the editor surface.
     * @param request - Brand folder slug.
     * @returns timeline entries, most recently modified first.
     * @throws {MotifBrandError} when the id is not a folder slug.
     */
    timeline(request: MotifTimelineRequest): Promise<MotifTimelineEntry[]>;
    /**
     * Install the official tool when it is missing.
     * @param request - backend to install.
     * @returns the outcome and one display sentence.
     */
    installBackend(request: MotifBackendRequest): Promise<MotifActionResult>;
    /**
     * Start the provider's own sign-in flow.
     * @param request - backend to sign in.
     * @returns the outcome and one display sentence.
     */
    signIn(request: MotifBackendRequest): Promise<MotifActionResult>;
    /**
     * Send one short request through the official tool.
     * @param request - backend to test.
     * @returns the outcome and one display sentence.
     */
    test(request: MotifBackendRequest): Promise<MotifActionResult>;
    /**
     * Record-half view of the Host credential seam, keyed for this plugin.
     * @returns the store Motif's credential helpers write through.
     * @throws when the composition mounts no credential store.
     */
    private credentialStore;
    /**
     * Judge one requested provider against the supported set.
     * @param raw - provider the request named.
     * @returns the supported provider.
     * @throws when the provider is not supported.
     */
    private static providerOf;
    /**
     * Validate, store, and verify one provider API key. The key replaces any
     * previous one; a failed verification keeps the stored key and says so.
     * @param request - provider and the pasted key.
     * @returns the stored fact, the verification result, and the new status.
     * @throws when the provider or key is invalid, or no credential store exists.
     */
    saveApiKey(request: MotifApiKeySaveRequest): Promise<MotifApiKeySaveResult>;
    /**
     * Verify one supplied key without storing it, or the stored key when the
     * request carries none.
     * @param request - provider and an optional draft key.
     * @returns the provider's verdict, truthfully.
     * @throws when the draft key is invalid or no key is stored.
     */
    testApiKey(request: MotifApiKeyTestRequest): Promise<MotifApiKeyTestResult>;
    /**
     * Remove one provider's stored key.
     * @param request - provider whose key is removed.
     * @returns the outcome and one display sentence.
     */
    deleteApiKey(request: MotifApiKeyRequest): Promise<MotifActionResult>;
    /**
     * UI-safe status of one provider's stored key; never the value.
     * @param request - provider to describe.
     * @returns configured state, masked preview, and backend wiring facts.
     */
    apiKeyStatus(request: MotifApiKeyRequest): Promise<MotifApiKeyStatus>;
}
/**
 * Mount the Motif host service.
 * @param ctx - Host context.
 * @param config - Brand root and executable overrides.
 */
export declare function apply(ctx: Context, config: Config): void;
//# sourceMappingURL=index.d.ts.map