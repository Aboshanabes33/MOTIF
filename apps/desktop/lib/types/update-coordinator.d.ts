/** User-authorized downloads and separate installation of one version-bound Desktop release. */
import { type AppUpdater } from 'electron-updater';
import type { DesktopUpdateState } from './ipc.ts';
import type { DesktopUpdateChannel } from './update-channel.ts';
/** Owns one updater target until its download and installation settle. */
export declare class DesktopUpdateCoordinator {
    private readonly publish;
    private readonly beforeRestart;
    private readonly updater;
    private readonly enabled;
    private readonly currentVersion;
    private readonly downloadResult?;
    private channel;
    private readonly discard;
    private current;
    private release;
    private disposed;
    private generation;
    private switching;
    private downloadGeneration;
    private switchTail;
    private cancellation;
    private configurationError;
    private checkOperation;
    private downloadOperation;
    private installOperation;
    private readonly onProgress;
    private readonly onDownloaded;
    private readonly onError;
    /**
     * @param publish - Receives observable states for every Desktop window.
     * @param beforeRestart - Completes task authorization, admission locking, and owned-process shutdown.
     * @param updater - Process-owned Electron updater, replaceable at the network/platform test boundary.
     * @param enabled - Whether this process has a packaged update source.
     * @param currentVersion - Actual installed application version.
     * @param channel - Installed package channel; omitted test/local callers retain nightly.
     * @param discard - Clears settled library targets and platform resources before another channel is used.
     * @param downloadResult - Once per completed download attempt, including platform preparation failures.
     */
    constructor(publish: (state: DesktopUpdateState) => DesktopUpdateState, beforeRestart: () => Promise<boolean>, updater?: AppUpdater, enabled?: () => boolean, currentVersion?: () => string, downloadResult?: ((success: boolean, reason?: string) => void) | undefined, channel?: DesktopUpdateChannel, discard?: (updater: AppUpdater) => Promise<void>);
    /** Latest observable state; complete download identity remains main-process-owned. */
    get state(): DesktopUpdateState;
    /** Reason ordinary updates are suspended, independently of the last operation result. */
    get configurationFailure(): 'startup' | 'cleanup' | undefined;
    /** Selected runtime channel, including while a new feed is being checked. */
    get selectedChannel(): DesktopUpdateChannel;
    /** Revision captured by confirmations so channel changes invalidate old user actions. */
    get revision(): number;
    /**
     * Suspend ordinary updates when settings or previous-target cleanup are invalid.
     * @param detail - File path and safe diagnostic, without document contents.
     * @param reason - Startup validation or retirement of a previous target.
     */
    suspendConfiguration(detail: string, reason?: 'startup' | 'cleanup'): void;
    /**
     * Persist a UI choice, retire the old target, and check the selected feed.
     * Accepted choices serialize; installation cannot start while any choice is pending.
     * Persistence failure leaves the previous channel and target intact. Cleanup failure
     * suspends updates until another explicit switch successfully retires the target.
     * @param channel - Validated UI choice.
     * @param persist - Atomic settings save; rejects before a choice is applied on failure.
     * @returns Whether the selection changed; healthy repeated choices preserve the current operation.
     */
    switchChannel(channel: DesktopUpdateChannel, persist: () => Promise<void>): Promise<'applied' | 'unchanged'>;
    /**
     * Check metadata without downloading, joining any current check.
     * @param manual - Whether a failed check must remain visible in the status indicator.
     * @returns The check result, including a silent automatic failure when applicable.
     */
    check(manual?: boolean): Promise<DesktopUpdateState>;
    /**
     * @param version - Version shown in the user's download confirmation.
     * @param revision - Revision captured by the download confirmation; omitted uses the current target.
     * @returns Download readiness or failure, without authorizing installation.
     */
    download(version: string, revision?: number): Promise<DesktopUpdateState>;
    /**
     * Install a prepared target after a separate user confirmation.
     * @param version - Exact version displayed in the confirmation, never a renderer-selected URL.
     * @param revision - Revision captured when the confirmation began; omitted uses the current target.
     * @returns Installation handoff or a recoverable preparation error.
     */
    install(version: string, revision?: number): Promise<DesktopUpdateState>;
    /** Remove owned listeners and prevent pending library operations from publishing into closed UI. */
    dispose(): void;
    private get candidate();
    private get downloaded();
    private assertLive;
    private setState;
    private failure;
    private target;
    private doCheck;
}
//# sourceMappingURL=update-coordinator.d.ts.map