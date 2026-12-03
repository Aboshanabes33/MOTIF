import type { ProductEvent } from '@deepseek-ai/dsh-client-product-analytics/types';
import { type DesktopAccountBackend } from './account-backend.ts';
/** Metadata needed before the native entry or workspace becomes visible. */
export interface WelcomeState {
    readonly loggedIn: boolean;
    readonly hasApiKey: boolean;
    readonly writable: boolean;
    readonly localePreference: string | null;
    /** Effective Host theme preference; absent or invalid optional theme settings use system appearance. */
    readonly themePreference: 'light' | 'dark' | 'system';
}
/** Narrow operations available to the native welcome flow. */
export interface DesktopWelcomeBackend {
    /** @returns the current Host policy; every read observes live configuration. */
    analyticsEnabled(): Promise<boolean>;
    readonly account: DesktopAccountBackend;
    /** @param event - desktop-owned fields. @returns after local Host intake. */
    report(event: ProductEvent): Promise<void>;
    /** @returns Configured-key presence and the shared language and theme preferences, without credential values. */
    read(): Promise<WelcomeState>;
    /** @returns The saved UI language without account or provider requests. */
    readLocalePreference(): Promise<string | null>;
    /**
     * @param apiKey - User-entered official provider key.
     * @returns A safe write outcome without provider diagnostics.
     */
    save(apiKey: string): Promise<{
        ok: boolean;
    }>;
}
/**
 * Connect the native HTTP client to the Desktop Host; every request sends `cookie` explicitly and uses no cookie jar.
 * @param hostUrl - URL of the running Desktop Host; only its origin is used.
 * @param cookie - Desktop-private authentication header for this owned Host.
 * @param send - HTTP client for Host requests.
 * @returns metadata reads and write-only credential operations over standard RPC.
 */
export declare function connectDesktopWelcome(hostUrl: string, cookie: string, send?: (input: string, init?: RequestInit) => Promise<Response>): DesktopWelcomeBackend;
//# sourceMappingURL=welcome-backend.d.ts.map