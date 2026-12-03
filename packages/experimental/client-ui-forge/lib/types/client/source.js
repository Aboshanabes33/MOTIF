/**
 * Host stream sources (per-Session panel states and the change request states
 * of the Session list) and the store behind action notices.
 */
/**
 * Create a source that folds a Host stream into one value. The first
 * subscriber opens the stream and the last one closes it; the value stays
 * readable for the next subscriber. A stream that ends or fails while
 * subscribed marks the snapshot disconnected until `reconnect` or a transport
 * reset reopens it.
 * @param deps - stream opener and reset subscription.
 * @param initial - value before the first frame.
 * @param fold - the value after one frame.
 * @returns the source.
 */
export function createStreamSource(deps, initial, fold) {
    let snapshot = { state: initial, disconnected: false };
    const listeners = new Set();
    let running;
    let stopReset;
    const publish = (next) => {
        snapshot = next;
        for (const listener of [...listeners])
            listener();
    };
    const stop = () => {
        const stopped = running;
        running = undefined;
        stopped?.controller.abort();
        stopped?.stream.dispose();
    };
    const start = () => {
        const controller = new AbortController();
        const opened = { controller, stream: deps.open(controller.signal) };
        running = opened;
        if (snapshot.disconnected)
            publish({ ...snapshot, disconnected: false });
        void (async () => {
            try {
                for await (const frame of opened.stream) {
                    if (running !== opened)
                        return;
                    publish({ state: fold(snapshot.state, frame), disconnected: false });
                }
            }
            catch (error) {
                void error; // A failed stream is reported as the disconnection below.
            }
            if (running !== opened)
                return;
            running = undefined;
            publish({ ...snapshot, disconnected: true });
        })();
    };
    const reconnect = () => {
        if (listeners.size === 0 || running !== undefined)
            return;
        start();
    };
    const close = () => {
        listeners.clear();
        stopReset?.();
        stopReset = undefined;
        stop();
    };
    return {
        observable: {
            getSnapshot: () => snapshot,
            subscribe(listener) {
                listeners.add(listener);
                if (listeners.size === 1) {
                    stopReset = deps.subscribeReset(() => {
                        stop();
                        reconnect();
                    });
                    start();
                }
                return () => {
                    listeners.delete(listener);
                    if (listeners.size === 0)
                        close();
                };
            },
        },
        reconnect,
        close,
    };
}
/**
 * Create the panel source of one Session: the latest state the Host streamed.
 * @param deps - stream opener and reset subscription.
 * @returns the source.
 */
export function createPanelSource(deps) {
    const source = createStreamSource(deps, null, (_previous, state) => state);
    return { hooks: { panel: source.observable }, reconnect: source.reconnect, close: source.close };
}
/**
 * The known change request states after one `changeRequestStates` frame: a
 * baseline replaces them, and a change replaces the states it carries.
 * @param states - states by URL before the frame.
 * @param frame - the frame.
 * @returns states by URL after the frame.
 */
export function foldStates(states, frame) {
    const next = frame.type === 'baseline' ? new Map() : new Map(states);
    for (const state of frame.states)
        next.set(state.url, state);
    return next;
}
/**
 * Create the action notice store.
 * @returns the store.
 */
export function createNoticeSource() {
    let notice = null;
    let seq = 0;
    const listeners = new Set();
    const publish = (next) => {
        notice = next;
        for (const listener of [...listeners])
            listener();
    };
    return {
        hooks: {
            notice: {
                getSnapshot: () => notice,
                subscribe(listener) {
                    listeners.add(listener);
                    return () => { listeners.delete(listener); };
                },
            },
        },
        report: (key, options = {}) => {
            publish({ key, params: options.params ?? {}, tone: options.tone ?? 'failure', undo: options.undo, seq: ++seq });
        },
        dismiss: () => { publish(null); },
    };
}
//# sourceMappingURL=source.js.map