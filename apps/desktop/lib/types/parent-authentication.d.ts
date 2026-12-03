import type { ChildProcess } from 'node:child_process';
/** One credential and one delivery operation for an owned Host process. */
export declare class DesktopParentAuthentication {
    #private;
    /**
     * Deliver the private credential once after the Host announces startup.
     * @param channel - IPC channel of the owned Host process.
     * @returns delivery completion; failures omit the credential and underlying IPC error.
     */
    deliver(channel: Pick<ChildProcess, 'send'>): Promise<void>;
    /**
     * Return the main-process credential after successful delivery.
     * @returns Cookie header for this owned Host; rejects readiness before a handoff.
     */
    readyCookie(): Promise<string>;
}
//# sourceMappingURL=parent-authentication.d.ts.map