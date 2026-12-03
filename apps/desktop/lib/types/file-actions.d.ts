import type { BrowserWindow, IpcMainInvokeEvent } from 'electron';
/**
 * Install trusted-window original-file operations.
 * @param assertOwner - rejects shell pages, subframes, and unowned windows.
 * @param hostUrl - current application Host excluded from image reads.
 */
export declare function installFileActions(assertOwner: (event: IpcMainInvokeEvent) => BrowserWindow, hostUrl?: () => string | undefined): void;
//# sourceMappingURL=file-actions.d.ts.map