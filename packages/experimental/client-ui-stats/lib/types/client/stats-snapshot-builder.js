/** View target builder turning published nodes into turn rows. */
import { buildTurns } from "./stats-aggregate.js";
import { TARGET } from "./stats-definition.js";
const EMPTY_LIST = [];
/** Stable snapshot used before a Session assembled any performance node. */
export const EMPTY_STATS_SNAPSHOT = { turns: EMPTY_LIST, stepCount: 0 };
/** Incremental builder over the target's materialized nodes. */
class StatsSnapshotBuilder {
    nodes = new Map();
    current = EMPTY_STATS_SNAPSHOT;
    empty = EMPTY_STATS_SNAPSHOT;
    replace(input) {
        this.nodes.clear();
        for (const node of input.nodes)
            this.nodes.set(node.key, node);
        return this.snapshot();
    }
    apply(input) {
        if (input.upserts.length === 0)
            return this.current;
        for (const node of input.upserts)
            this.nodes.set(node.key, node);
        return this.snapshot();
    }
    snapshot() {
        const turns = buildTurns(this.nodes.values());
        this.current = {
            turns,
            stepCount: turns.reduce((sum, turn) => sum + turn.steps.length, 0),
        };
        return this.current;
    }
}
/** The `stats` target every Definition publishes into. */
export const statsViewDefinition = {
    target: TARGET,
    create: () => new StatsSnapshotBuilder(),
};
/**
 * Register the target builder. The registration rides the caller's fiber
 * effect, so unloading the plugin drops the target with it.
 * @param ctx - client root context.
 */
export function registerStatsConversationView(ctx) {
    ctx.uiConversation.views.register(statsViewDefinition);
}
//# sourceMappingURL=stats-snapshot-builder.js.map