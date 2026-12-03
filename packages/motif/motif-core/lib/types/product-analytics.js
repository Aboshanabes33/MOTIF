/** Privacy-first event boundary. Production SDK wiring is deliberately separate. */
export const PRODUCT_EVENTS = {
    onboarding_completed: ['method'], mode_changed: ['mode'], brand_created: ['method'],
    workspace_opened: [], edit_requested: [], provider_selected: ['provider'],
    job_started: [], job_completed: ['durationBucket'], job_failed: ['code'],
};
const allowed = {
    method: ['manual', 'website', 'video', 'skip', 'setup'], mode: ['motif', 'developer'], provider: ['claude-code', 'codex'],
    durationBucket: ['under10s', 'under1m', 'under10m', 'longer'], code: ['cancelled', 'timeout', 'unavailable', 'invalid', 'failed'],
};
/** Allowlist values, not a denylist that can miss a prompt or a secret under a new key. */
export function productProperties(event, input) {
    const output = {};
    for (const key of PRODUCT_EVENTS[event]) {
        const value = input[key];
        if (typeof value === 'string' && allowed[key]?.includes(value))
            output[key] = value;
    }
    return output;
}
export class MotifAnalytics {
    sink;
    policy;
    identity;
    revoked = false;
    constructor(sink, policy) {
        this.sink = sink;
        this.policy = policy;
    }
    setPolicy(policy) {
        this.policy = policy;
        if (!this.enabled)
            this.signOut();
    }
    get enabled() { return !this.revoked && !!this.sink && this.policy.configured && this.policy.consent && this.policy.environment === 'production'; }
    /** Transport must also gate queued work on current authentication. */
    get authenticated() { return this.enabled && this.identity !== undefined; }
    /** Only a backend-verified opaque account ID may enter this method; never email/name/token. */
    signIn(verifiedAccountId) {
        if (this.identity !== undefined && this.identity !== verifiedAccountId) {
            this.signOut();
            return;
        }
        this.identity = undefined;
        if (!this.enabled || !/^account_[a-zA-Z0-9_-]{8,80}$/.test(verifiedAccountId))
            return;
        try {
            this.sink?.identify({ distinctId: verifiedAccountId });
            this.identity = verifiedAccountId;
        }
        catch {
            this.identity = undefined;
        }
    }
    /** No queued pre-auth events and no identity survives sign-out. */
    signOut() {
        this.identity = undefined;
        this.revoked = true;
        try {
            this.sink?.revoke?.();
        }
        catch { /* Local revocation must never fail. */ }
    }
    track(event, properties = {}) {
        if (!this.enabled || !this.identity || !Object.hasOwn(PRODUCT_EVENTS, event))
            return;
        try {
            this.sink?.capture({ distinctId: this.identity, event: `motif_${event}`, properties: productProperties(event, properties) });
        }
        catch { /* Analytics never blocks an action. */ }
    }
}
//# sourceMappingURL=product-analytics.js.map