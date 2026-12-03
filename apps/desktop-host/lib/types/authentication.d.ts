/** Receive the Desktop startup credential over the private parent IPC channel. */
interface AuthenticationChannel {
    readonly connected: boolean;
    on(event: 'message', listener: (message: unknown) => void): unknown;
    on(event: 'disconnect', listener: () => void): unknown;
    off(event: 'message', listener: (message: unknown) => void): unknown;
    off(event: 'disconnect', listener: () => void): unknown;
}
/** Normal parent termination before or after private credential delivery. */
export declare class DesktopAuthenticationEnd extends Error {
    readonly kind: 'shutdown' | 'disconnected';
    constructor(kind: 'shutdown' | 'disconnected');
}
/** One private credential receipt and the lifetime of its parent channel. */
export interface DesktopSecretReceipt {
    readonly secret: Promise<string>;
    readonly signal: AbortSignal;
    /** Remove private IPC listeners and end any pending receipt. */
    dispose(): void;
}
/**
 * Install credential receipt before publishing the Host's starting message.
 * @param channel - owned parent IPC connection.
 * @returns one credential and a signal ended by disconnect, shutdown, invalid input, or duplicate delivery.
 * Pending receipt rejects with DesktopAuthenticationEnd for normal parent termination; malformed or repeated credentials remain failures.
 */
export declare function receiveDesktopSecret(channel: AuthenticationChannel): DesktopSecretReceipt;
export {};
//# sourceMappingURL=authentication.d.ts.map