import { DesktopUpdatePreparationError } from "./update-error.js";
const FULLSCREEN_EXIT_TIMEOUT_MS = 5000;
/**
 * Leave macOS fullscreen before displaying installation confirmation.
 * @param window - Product window that owns the update confirmation.
 * @param timeoutMessage - Locale-owned guidance to exit fullscreen and retry.
 * @returns Whether the window survived the completed native transition; destruction cancels installation.
 * @throws {DesktopUpdatePreparationError} If macOS does not report completion within five seconds.
 */
export async function prepareDesktopUpdateWindow(window, timeoutMessage) {
    if (window.isDestroyed())
        return false;
    if (process.platform !== 'darwin' || !window.isFullScreen())
        return true;
    return new Promise((resolve, reject) => {
        const cleanup = () => {
            clearTimeout(deadline);
            window.off('leave-full-screen', left);
            window.off('closed', closed);
        };
        const left = () => { cleanup(); resolve(true); };
        const closed = () => { cleanup(); resolve(false); };
        // Bound a missing native completion event; elapsed time never authorizes installation.
        const deadline = setTimeout(() => { cleanup(); reject(new DesktopUpdatePreparationError('fullscreen-timeout', timeoutMessage)); }, FULLSCREEN_EXIT_TIMEOUT_MS);
        window.once('leave-full-screen', left);
        window.once('closed', closed);
        try {
            window.setFullScreen(false);
        }
        catch (error) {
            cleanup();
            throw error;
        }
    });
}
//# sourceMappingURL=update-window.js.map