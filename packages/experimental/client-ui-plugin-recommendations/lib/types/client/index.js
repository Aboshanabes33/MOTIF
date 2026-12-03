import remote from '@deepseek-ai/dsh-plugin-recommendations/remote';
import { mountRecommendations } from "./mount.js";
export { inject } from "./mount.js";
/** Mount recommendation UI and its optional Remote.
 * @param ctx - Client plugin context.
 * @returns disposer for both contributions.
 */
export async function apply(ctx) {
    return await mountRecommendations(ctx, remote);
}
//# sourceMappingURL=index.js.map