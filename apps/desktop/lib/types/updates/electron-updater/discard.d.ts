import type { AppUpdater } from 'electron-updater';
/**
 * Revoke the library's pending target and await macOS's local feed server closure.
 * This adapter depends on private electron-updater 6.x fields, covered by real-library tests.
 * autoInstallOnAppQuit must be false and quitAndInstall must not have been called.
 * @param updater - Settled updater owned by the Desktop coordinator.
 * @returns After old in-memory targets and the local feed server are retired; residual files only produce durable warnings.
 */
export declare function discardDesktopUpdate(updater: AppUpdater): Promise<void>;
//# sourceMappingURL=discard.d.ts.map