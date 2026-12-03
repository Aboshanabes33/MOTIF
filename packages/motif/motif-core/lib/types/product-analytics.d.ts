/** Privacy-first event boundary. Production SDK wiring is deliberately separate. */
export declare const PRODUCT_EVENTS: {
    readonly onboarding_completed: readonly ["method"];
    readonly mode_changed: readonly ["mode"];
    readonly brand_created: readonly ["method"];
    readonly workspace_opened: readonly [];
    readonly edit_requested: readonly [];
    readonly provider_selected: readonly ["provider"];
    readonly job_started: readonly [];
    readonly job_completed: readonly ["durationBucket"];
    readonly job_failed: readonly ["code"];
};
export type ProductEventName = keyof typeof PRODUCT_EVENTS;
export interface AnalyticsSink {
    capture(input: {
        distinctId: string;
        event: string;
        properties: Record<string, string>;
    }): void;
    identify(input: {
        distinctId: string;
    }): void;
    shutdown?(): Promise<void>;
    revoke?(): void;
}
export interface AnalyticsPolicy {
    environment: 'development' | 'production';
    consent: boolean;
    configured: boolean;
}
/** Allowlist values, not a denylist that can miss a prompt or a secret under a new key. */
export declare function productProperties(event: ProductEventName, input: Record<string, unknown>): Record<string, string>;
export declare class MotifAnalytics {
    private readonly sink;
    private policy;
    private identity;
    private revoked;
    constructor(sink: AnalyticsSink | undefined, policy: AnalyticsPolicy);
    setPolicy(policy: AnalyticsPolicy): void;
    get enabled(): boolean;
    /** Transport must also gate queued work on current authentication. */
    get authenticated(): boolean;
    /** Only a backend-verified opaque account ID may enter this method; never email/name/token. */
    signIn(verifiedAccountId: string): void;
    /** No queued pre-auth events and no identity survives sign-out. */
    signOut(): void;
    track(event: ProductEventName, properties?: Record<string, unknown>): void;
}
//# sourceMappingURL=product-analytics.d.ts.map