/**
 * Which AI the shell actually routes to: a per-backend fold of relay status
 * events. This is observed fact, not a guess from sign-in state: an entry
 * exists only after the relay really sent work to that backend and model.
 *
 * @module @deepseek-ai/dsh-motif-core/activity
 */
/**
 * Fold one relay status event into the activity list: one row per backend,
 * newest activity first.
 * @param current - previous rows.
 * @param event - observed relay status.
 * @param at - ISO instant the event was observed.
 * @returns the next rows.
 */
export function reduceActivity(current, event, at) {
    const state = event.status === 'started' || event.status === 'working' ? 'running' : event.status;
    const next = { backend: event.backend, model: event.model, state, at };
    return [next, ...current.filter(row => row.backend !== event.backend)];
}
//# sourceMappingURL=activity.js.map