import { createSnapshotStore } from '@deepseek-ai/dsh-client-store';
/** Serializes actions, pauses reads during management operations, and drops superseded or disposed results. */
export class PermissionController {
    remote;
    locale;
    windowsProvider;
    /** Last observed permissions and the lifetime of the current refresh/action. */
    state = createSnapshotStore({
        windowsProvider: { value: null, busy: false, error: null },
        runtime: { value: null, busy: false, error: null },
        system: { value: null, busy: false, error: null },
        applications: { value: null, busy: false, error: null },
        icons: { value: null, busy: false, error: null },
        busy: false, changing: false, toast: null,
    });
    tail = Promise.resolve();
    reads = Promise.resolve();
    closed = false;
    epoch = 0;
    sequence = 0;
    /**
     * @param remote Generated CUA Remote namespace; failed results follow the query and action paths.
     * @param locale Current Client language, read when a permission action starts.
     * @param windowsProvider Read the enabled Host provider when native setup fails before reporting its platform.
     */
    constructor(remote, locale, windowsProvider) {
        this.remote = remote;
        this.locale = locale;
        this.windowsProvider = windowsProvider;
    }
    /**
     * Bind the permission projection to its user actions.
     * @returns Reactive state and controls shared by the page, prompt, and toast host.
     */
    face() {
        return {
            hooks: { cuaPermissions: this.state },
            refresh: () => { this.enqueue(); },
            request: (permission) => {
                this.enqueue(() => this.remote.requestPermission(permission, this.locale()), 'requested');
            },
            openSettings: (permission) => {
                this.enqueue(() => this.remote.openSettings(permission, this.locale()), 'opened');
            },
            revoke: (id) => { this.enqueue(() => this.remote.revoke(id), 'revoked'); },
            retryApproval: (id) => { this.enqueue(() => this.remote.retryApproval(id), 'retryAllowed'); },
            dismissToast: () => { if (!this.closed)
                this.state.update((state) => { state.toast = null; }); },
        };
    }
    /**
     * Update query admission from the management operation's synchronous notification.
     * @param changing Whether a bundle or row operation is pending; settlement refreshes observations.
     */
    setChanging(changing) {
        if (this.closed || changing === this.state.getSnapshot().changing)
            return;
        this.epoch++;
        this.state.update((state) => {
            state.changing = changing;
            state.busy = true;
            state.windowsProvider.busy = false;
            for (const key of ['runtime', 'system', 'applications', 'icons'])
                state[key].busy = true;
        });
        if (!changing)
            this.enqueue();
    }
    /** Prevent publication after UI withdrawal and join the accepted Remote work. */
    async dispose() { this.closed = true; await this.tail; await this.reads; }
    enqueue(action, kind) {
        if (this.closed || this.state.getSnapshot().changing)
            return;
        const epoch = this.epoch;
        const current = () => !this.closed && epoch === this.epoch;
        const sequence = ++this.sequence;
        this.state.update((state) => {
            state.busy = true;
            state.windowsProvider.busy = false;
            for (const key of ['runtime', 'system', 'applications', 'icons'])
                state[key].busy = true;
        });
        this.tail = this.tail.then(async () => {
            if (!current())
                return;
            try {
                if (action) {
                    const result = await action();
                    if (!result.ok)
                        throw result.error;
                }
                if (!current())
                    return;
                if (kind)
                    this.state.update((state) => { state.toast = { id: sequence, kind }; });
            }
            catch (error) {
                if (!current())
                    return;
                const message = error instanceof Error ? error.message : String(error);
                this.state.update((state) => { state.toast = { id: sequence, kind: 'failed', message }; });
            }
            const latest = () => current() && this.sequence === sequence;
            const refresh = Promise.all([
                this.read('runtime', this.remote.ptcConfiguration, latest),
                this.read('system', this.remote.systemStatus, latest).then(async () => {
                    // The Windows helper can be missing before its first permission response.
                    if (latest() && this.state.getSnapshot().system.value === null) {
                        this.state.update((state) => { state.windowsProvider.busy = true; });
                        await this.read('windowsProvider', this.windowsProvider, latest);
                    }
                }),
                this.read('applications', this.remote.applications, latest),
                this.read('icons', this.remote.applicationIcons, latest),
            ]).then(() => {
                if (latest())
                    this.state.update((state) => { state.busy = false; });
            });
            this.reads = Promise.all([this.reads, refresh]).then(() => { });
        });
    }
    async read(key, read, current) {
        if (!current())
            return;
        try {
            const result = await read();
            if (!current())
                return;
            if (!result.ok)
                throw result.error;
            this.state.update((state) => { state[key].value = result.value; state[key].error = null; state[key].busy = false; });
        }
        catch (error) {
            if (!current())
                return;
            this.state.update((state) => {
                state[key].error = error instanceof Error ? error.message : String(error);
                state[key].busy = false;
            });
        }
    }
}
//# sourceMappingURL=controller.js.map