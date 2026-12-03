import remote from '@deepseek-ai/dsh-action-cards/remote';
import { mountActionCards } from "./mount.js";
export { inject } from "./mount.js";
/**
 * Mount action cards and their Remote.
 * @param ctx - Client plugin context.
 * @returns disposer for every contribution.
 */
export async function apply(ctx) {
    return await mountActionCards(ctx, remote);
}
//# sourceMappingURL=index.js.map