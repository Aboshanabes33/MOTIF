/** Isolated update documents share their owner's native window and input lifetime. */
import { type BrowserWindow, type WebContents, type View } from 'electron';
import type { EventEmitter } from 'node:events';
/** Main-owned document with no independent native window or activation state. */
export interface DesktopUpdateOverlay {
    readonly webContents: WebContents;
    /** Focus the document only while its owner already has focus. */
    focus(): void;
    /** Release the view, input interception, and owner listeners. */
    destroy(): void;
    /** @returns Whether the document has been destroyed. */
    isDestroyed(): boolean;
    /** @param url - Shell-owned document URL. @returns Completion of document loading. */
    loadURL(url: string): Promise<void>;
}
type UpdateOwner = Pick<BrowserWindow, 'getContentBounds' | 'isDestroyed' | 'isFocused'> & Pick<EventEmitter, 'on' | 'once' | 'off'> & {
    readonly webContents: Pick<EventEmitter, 'prependListener' | 'off'> & Pick<WebContents, 'focus'>;
    readonly contentView: Pick<View, 'addChildView' | 'removeChildView'>;
};
/** Tracks isolated update views and each owner's keyboard-blocking revision. */
export declare class DesktopUpdateOverlays {
    private readonly inputs;
    /** @param parent - Product window. @returns Blocking state and attachment/release revision. */
    input(parent: Pick<BrowserWindow, 'isDestroyed'>): {
        readonly revision: number;
        readonly blocked: boolean;
    };
    /**
     * @param parent - Native owner; its caption remains operable.
     * @param preload - Isolated shell preload.
     * @returns Document attached inside the owner, without showing or activating a native window.
     */
    create(parent: UpdateOwner, preload: string): DesktopUpdateOverlay;
}
export {};
//# sourceMappingURL=update-overlay.d.ts.map