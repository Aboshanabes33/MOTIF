/** Main-owned update confirmations; closing or replacing a dialog never grants installation permission. */
import { ipcMain } from 'electron';
/** Channels available only to the isolated update-dialog document. */
export const UPDATE_DIALOG_IPC = { status: 'dsh-update-dialog:status', changed: 'dsh-update-dialog:changed', respond: 'dsh-update-dialog:respond' };
// main.ts's protocol.handle shell route serves this document and its renderer assets; the modal requires that route.
const page = 'dsh-app://shell/update-dialog.html';
/** One fading backdrop with replaceable confirmation content; aborted checks and mandatory policy cancel ordinary prompts. */
export class DesktopUpdateDialog {
    preload;
    locale;
    overlays;
    disposed = false;
    revision = 0;
    view;
    parent;
    closing;
    active;
    /** Focus the current explanation or confirmation without replacing it or granting permission. */
    focus() {
        if (this.active === undefined || this.parent?.isDestroyed() !== false)
            return;
        this.parent.focus();
        this.view?.webContents.focus();
    }
    /** Whether a shell prompt is awaiting a response. */
    get isOpen() { return this.active !== undefined; }
    /**
     * @param preload - Bundled isolated preload.
     * @param locale - Shell-owned copy or a reader of the current UI language.
     * @param overlays - Application-owned view creation and input tracking.
     */
    constructor(preload, locale, overlays) {
        this.preload = preload;
        this.locale = locale;
        this.overlays = overlays;
        ipcMain.handle(UPDATE_DIALOG_IPC.status, (event) => { this.owned(event); return this.active?.view ?? null; });
        ipcMain.handle(UPDATE_DIALOG_IPC.respond, (event, revision, index) => {
            this.owned(event);
            const active = this.active;
            if (active === undefined || revision !== active.view.revision)
                throw new Error('desktop update: stale dialog response');
            if (typeof index !== 'number' || !Number.isInteger(index)
                || (index !== active.view.cancelId && (index < 0 || index >= active.view.buttons.length))) {
                throw new Error('desktop update: invalid dialog response');
            }
            if (active.view.busyButton !== undefined)
                return;
            return active.respond(index);
        });
    }
    /**
     * @param parent - Window blocked by this confirmation.
     * @param options - Main-owned localized content, response choices, and optional cancellation signal.
     * @returns A displayed response, or cancellation on replacement, abort, close, or load failure; backdrop dismissal fades independently.
     */
    show(parent, options) {
        const locale = typeof this.locale === 'function' ? this.locale() : this.locale;
        const buttons = options.buttons ?? [locale.messages.updateAcknowledge];
        const cancelId = options.cancelId ?? buttons.length - 1;
        if (this.disposed || options.signal?.aborted === true || parent.isDestroyed()) {
            return Promise.resolve({ response: cancelId, checkboxChecked: false });
        }
        if (this.parent !== parent) {
            this.cancel();
            this.close();
        }
        this.active?.finish(this.active.view.cancelId, true);
        clearTimeout(this.closing);
        this.closing = undefined;
        const existing = this.view;
        const surface = existing ?? this.overlays.create(parent, this.preload);
        this.view = surface;
        this.parent = parent;
        let view = { revision: ++this.revision, locale: locale.id, title: options.title ?? '', message: options.message,
            detail: options.detail ?? '', buttons, cancelId, closeLabel: locale.messages.updateClose,
            technicalDetails: options.technicalDetails ?? '', technicalDetailsLabel: locale.messages.updateTechnicalDetails };
        return new Promise((resolve) => {
            const abort = () => { finish(cancelId); };
            const finish = (response, retain = false) => {
                if (this.active?.view !== view)
                    return;
                this.active = undefined;
                options.signal?.removeEventListener('abort', abort);
                if (!retain && !surface.webContents.isDestroyed()) {
                    surface.webContents.send(UPDATE_DIALOG_IPC.changed, null);
                    this.closing = setTimeout(() => { this.close(); }, 150);
                }
                resolve({ response, checkboxChecked: false });
            };
            const respond = async (index) => {
                const publish = (busy) => {
                    const { busyButton: _busy, ...rest } = view;
                    view = { ...rest, revision: ++this.revision, ...(busy ? { busyButton: index } : {}) };
                    if (this.active !== undefined)
                        this.active.view = view;
                    surface.webContents.send(UPDATE_DIALOG_IPC.changed, view);
                };
                if (options.keepOpenAction?.index === index) {
                    options.keepOpenAction.run();
                    publish(false);
                    return;
                }
                if (options.action?.index !== index) {
                    finish(index);
                    return;
                }
                publish(true);
                // Keep a fast local read perceptible without delaying the operation itself.
                const held = new Promise((resolveHold) => { setTimeout(resolveHold, 500); });
                try {
                    const close = await options.action.run();
                    await held;
                    if (this.active?.view !== view)
                        return;
                    if (close)
                        finish(index);
                    else
                        publish(false);
                }
                catch (error) {
                    await held;
                    if (this.active?.view === view)
                        publish(false);
                    throw error;
                }
            };
            this.active = { view, finish, respond };
            options.signal?.addEventListener('abort', abort, { once: true });
            if (existing !== undefined) {
                surface.webContents.send(UPDATE_DIALOG_IPC.changed, view);
                return;
            }
            const failed = () => { if (this.view === surface) {
                this.cancel();
                this.close();
            } };
            surface.webContents.once('destroyed', failed);
            surface.webContents.once('render-process-gone', failed);
            surface.webContents.once('preload-error', failed);
            surface.webContents.on('will-navigate', (event, url) => { if (url !== page)
                event.preventDefault(); });
            surface.webContents.on('will-redirect', (event) => { event.preventDefault(); });
            surface.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
            void surface.loadURL(page).catch(failed);
        });
    }
    /** Cancel the displayed prompt without authorizing any operation. */
    cancel() { this.active?.finish(this.active.view.cancelId); }
    /** Close the document and detach its private IPC handlers. */
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        this.cancel();
        this.close();
        ipcMain.removeHandler(UPDATE_DIALOG_IPC.status);
        ipcMain.removeHandler(UPDATE_DIALOG_IPC.respond);
    }
    close() {
        clearTimeout(this.closing);
        this.closing = undefined;
        const surface = this.view;
        this.view = undefined;
        this.parent = undefined;
        surface?.destroy();
    }
    owned(event) {
        const surface = this.view;
        if (surface === undefined || event.sender !== surface.webContents
            || event.senderFrame !== surface.webContents.mainFrame || event.senderFrame.url !== page) {
            throw new Error('desktop update: rejected unowned dialog renderer');
        }
    }
}
//# sourceMappingURL=update-dialog.js.map