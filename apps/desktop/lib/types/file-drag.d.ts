import { type BrowserWindow, type IpcMainInvokeEvent } from 'electron';
interface LocalResource {
    readonly path: string;
    readonly size: number;
    readonly sha256: string;
}
/**
 * Register file preparation and native dragging.
 * @param owner - shared product sender authorization, returning its window.
 * @param resolveResource - cancellable private Host authorization; renderer paths are never used directly.
 * @returns cleanup aborting resource reads and awaiting tracked writes/removals without waiting for the system icon service.
 */
export declare function installDesktopFileDrag(owner: (event: IpcMainInvokeEvent) => BrowserWindow, resolveResource: (address: string, signal: AbortSignal) => Promise<LocalResource | null>): () => Promise<void>;
export {};
//# sourceMappingURL=file-drag.d.ts.map