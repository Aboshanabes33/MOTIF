/**
 * Provider API-key credentials for the no-subscription path. Keys are
 * validated, verified with one real provider request, and kept in the Host
 * credential seam — never in the renderer, localStorage, or Brand files.
 *
 * @module @deepseek-ai/dsh-motif-core/credentials
 */
import type { CredentialRecord } from '@deepseek-ai/dsh-credentials/types';
import type { MotifApiKeyStatus, MotifApiKeyTestResult, MotifApiProvider, MotifBackend } from './types.ts';
/** Every provider a user can authenticate with an API key instead of a subscription. */
export declare const MOTIF_API_PROVIDERS: readonly MotifApiProvider[];
/** Static facts about one supported provider. */
export interface MotifApiProviderFacts {
    /** CLI backend the key authenticates. */
    readonly backend: MotifBackend;
    /** Environment variable the backend reads the key from. */
    readonly env: string;
    /** Product label for diagnostics. */
    readonly label: string;
    /** Cheap authenticated endpoint that proves a key. */
    readonly endpoint: string;
    /** Headers authenticating one verification request. */
    readonly headers: (key: string) => Record<string, string>;
}
/** Supported providers and how each one is verified. */
export declare const API_PROVIDERS: Readonly<Record<MotifApiProvider, MotifApiProviderFacts>>;
/** The record half of the Host credential seam, keyed for this plugin. */
export interface MotifCredentialStore {
    /** Read one stored record, or `undefined` while none is stored. */
    readRecord(key: string): Promise<CredentialRecord | undefined>;
    /** Serialized read-modify-write over one record. */
    modifyRecord(key: string, mutate: (current: CredentialRecord | undefined) => Promise<CredentialRecord | undefined>): Promise<CredentialRecord | undefined>;
    /** Remove one record; removing an absent record is a no-op. */
    deleteRecord(key: string): Promise<void>;
}
/** Record key addressing one provider's key inside Motif's scope. */
export declare function credentialRecordKey(provider: MotifApiProvider): string;
/** Test seams for the network call. */
export interface ApiKeyInternals {
    /** Override the verification request. */
    readonly fetch?: typeof fetch;
}
/** Judge one supplied key, trimming first; the detail is safe to show beside the card. */
export declare function validateApiKey(raw: string): {
    ok: true;
    value: string;
} | {
    ok: false;
    detail: string;
};
/** Mask one stored key: never more than its last four characters. */
export declare function maskApiKey(key: string): string;
/** Read one provider's stored key value, or `undefined` while none is stored. */
export declare function storedApiKey(store: MotifCredentialStore, provider: MotifApiProvider): Promise<string | undefined>;
/** Store one validated key, replacing any previous one for the provider. */
export declare function saveApiKey(store: MotifCredentialStore, provider: MotifApiProvider, key: string): Promise<void>;
/** Remove one provider's stored key; removing an absent key is a no-op. */
export declare function deleteApiKey(store: MotifCredentialStore, provider: MotifApiProvider): Promise<void>;
/** UI-safe status of one provider's stored key; never the value. */
export declare function apiKeyStatus(store: MotifCredentialStore, provider: MotifApiProvider): Promise<MotifApiKeyStatus>;
/**
 * Prove one key with a single authenticated provider request.
 * @param provider - provider the key belongs to.
 * @param key - the key value itself; it leaves the Host only toward its own provider.
 * @param internals - test seams.
 * @returns acceptance, or one truthful sentence about the refusal or failure.
 */
export declare function testApiKey(provider: MotifApiProvider, key: string, internals?: ApiKeyInternals): Promise<MotifApiKeyTestResult>;
//# sourceMappingURL=credentials.d.ts.map