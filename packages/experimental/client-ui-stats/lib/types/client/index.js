/**
 * Browser performance plugin contributing one entry to the conversation view
 * slot: per-turn and per-step context, timing, cache, and tool-cost columns.
 */
import { de, en, es, fr, ja, NS, pt, ru, zh } from "./locales.js";
import { registerStatsDefinitions } from "./stats-definition.js";
import { EMPTY_STATS_SNAPSHOT, registerStatsConversationView } from "./stats-snapshot-builder.js";
import { StatsView } from "./StatsView.js";
/** Required services: the conversation slot and view registries, Session paging, and the locale service. */
export const inject = ['slots', 'sessions', 'uiConversation', 'locale'];
/** Resolve once the Session window has opened or failed, or the caller cancels. */
async function whenOpened(session, signal) {
    const settled = () => {
        const state = session.getSnapshot().openState;
        return state === 'open' || state === 'error';
    };
    if (settled() || signal.aborted)
        return;
    await new Promise((resolve) => {
        const subscription = {};
        const stop = () => {
            signal.removeEventListener('abort', stop);
            subscription.cleanup?.();
            resolve();
        };
        subscription.cleanup = session.subscribe(() => {
            if (settled())
                stop();
        });
        signal.addEventListener('abort', stop, { once: true });
        if (settled() || signal.aborted)
            stop();
    });
}
/** Snapshot hook name; `InjectFace` turns it into the component's `useStats` prop. */
const HOOK = 'stats';
/**
 * Client plugin body: register the locale dictionaries, the event Definitions,
 * the view target, and the tab itself. Every registration rides the caller's
 * fiber effect, so unloading the plugin removes the tab with it.
 * @param ctx - client root context.
 */
export function apply(ctx) {
    // Per-plugin-instance source cache; unloading the plugin drops the map with it.
    const sources = new WeakMap();
    // One page request per Session binding; Chat/Trajectory may still own the
    // Session's in-flight page, which loadOlder observes through loadingOlder.
    const pages = new WeakMap();
    ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, de, es, fr, pt, ru }), 'client-ui-stats: dictionaries');
    // Registration-time text (the tab label) reads through the bound translate as
    // a thunk, so it follows the active locale without re-registration.
    const t = ctx.locale.bind(NS);
    registerStatsDefinitions(ctx);
    registerStatsConversationView(ctx);
    ctx.slots.inject('conversation.view', () => ctx.slots.register({
        name: 'conversation.view',
        id: 'stats',
        order: 40,
        locale: NS,
        label: () => t('view.stats'),
        inject: (sessionId) => {
            const binding = ctx.sessions.binding(sessionId);
            const session = binding?.session;
            if (binding === undefined || session === undefined) {
                throw new Error(`client-ui-stats: session "${sessionId}" is unavailable`);
            }
            const target = ctx.uiConversation.binding(sessionId).target('stats');
            const lifecycle = new AbortController();
            let source = sources.get(binding);
            if (source === undefined) {
                source = {
                    getSnapshot: () => target.getSnapshot() ?? EMPTY_STATS_SNAPSHOT,
                    subscribe: listener => target.subscribe(listener),
                };
                sources.set(binding, source);
            }
            return {
                hooks: { [HOOK]: source },
                cancel: () => { lifecycle.abort(); },
                loadOlder: () => {
                    const pending = pages.get(binding);
                    if (pending !== undefined)
                        return pending;
                    const task = (async () => {
                        const before = source.getSnapshot();
                        // A view can mount before the Session finishes opening; paging before
                        // that is a no-op, so wait for open unless the view is gone.
                        await whenOpened(session, lifecycle.signal);
                        if (lifecycle.signal.aborted)
                            return 'retry';
                        if (session.getSnapshot().loadingOlder)
                            return 'retry';
                        await session.loadOlder();
                        if (source.getSnapshot() !== before)
                            return 'grew';
                        const after = session.getSnapshot();
                        // A page can grow the Session window without adding a stats node. Only
                        // an exhausted Session may hide the trigger; otherwise keep it retryable.
                        return after.hasMore ? 'retry' : 'exhausted';
                    })();
                    const promise = task.finally(() => { pages.delete(binding); });
                    pages.set(binding, promise);
                    return promise;
                },
                // The shared Conversation cache reads the durable bytes once per Session
                // and owns the resulting browser URL until its binding is released.
                loadImage: (attachment) => ctx.uiConversation.imageUrl(sessionId, attachment),
            };
        },
    }, StatsView));
}
//# sourceMappingURL=index.js.map