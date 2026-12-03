/** Native window preparation before an update confirmation can stop the Host. */
import type { BrowserWindow } from 'electron';
type UpdateWindow = Pick<BrowserWindow, 'isDestroyed' | 'isFullScreen' | 'setFullScreen'> & Pick<NodeJS.EventEmitter, 'once' | 'off'>;
/**
 * Leave macOS fullscreen before displaying installation confirmation.
 * @param window - Product window that owns the update confirmation.
 * @param timeoutMessage - Locale-owned guidance to exit fullscreen and retry.
 * @returns Whether the window survived the completed native transition; destruction cancels installation.
 * @throws {DesktopUpdatePreparationError} If macOS does not report completion within five seconds.
 */
export declare function prepareDesktopUpdateWindow(window: UpdateWindow, timeoutMessage: string): Promise<boolean>;
export {};
//# sourceMappingURL=update-window.d.ts.map