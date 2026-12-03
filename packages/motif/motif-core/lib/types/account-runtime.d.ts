/** Identity returned by a trusted token verifier, not renderer-provided claims. */
export interface VerifiedAccount {
    readonly issuer: string;
    readonly subject: string;
    readonly expiresAt: number;
}
/** Isolation facts attested by the future deployment provisioner. Folders alone do not qualify. */
export interface IsolatedAccountRuntime {
    readonly owner: string;
    readonly id: string;
    readonly isolation: 'container' | 'vm' | 'os-user';
    readonly privateHome: true;
    readonly privateCredentials: true;
    readonly privateProcesses: true;
    stop(): Promise<void>;
}
/** Opaque, issuer-bound namespace. Never use an email or an unverified owner argument. */
export declare function accountNamespace(identity: VerifiedAccount): string;
/** An operation-local lease fences requests after expiry, sign-out or runtime replacement. */
export interface AccountRuntimeLease {
    readonly runtimeId: string;
    readonly signal: AbortSignal;
    assertCurrent(): void;
    release(): void;
}
/**
 * Trusted control-plane scaffold. It accepts tokens only via its verifier and
 * denies all access until an isolated runtime is attached by trusted Host code.
 * This is not a JWT verifier or a production tenancy implementation.
 */
export declare class AccountRuntimes {
    private readonly verify;
    private readonly clock;
    private readonly runtimes;
    private readonly leases;
    private readonly stopping;
    private disposed;
    private generation;
    constructor(verify: (token: string) => Promise<VerifiedAccount>, clock?: () => number);
    /** Trusted provisioning path only; never expose attach through a user Remote. */
    attach(runtime: IsolatedAccountRuntime): Promise<void>;
    /** Verify anew on every operation. No caller-supplied account id or runtime id is accepted. */
    acquire(token: string): Promise<AccountRuntimeLease>;
    /** Fence leases synchronously, then await complete runtime teardown before reuse. */
    revoke(owner: string): Promise<void>;
    /** Stop all provisioned runtimes and await already-running teardown. */
    dispose(): Promise<void>;
}
//# sourceMappingURL=account-runtime.d.ts.map