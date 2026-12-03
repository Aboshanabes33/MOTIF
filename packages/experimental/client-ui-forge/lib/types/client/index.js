/**
 * Browser entry of the forge panel: the Session panel's change requests
 * section, Environment rows, and attention indicator, the changes view, the
 * worktree option and creation card, and their Remote.
 */
import remote from '@deepseek-ai/dsh-experimental-client-ui-forge/remote';
import { mountForgePanel } from "./mount.js";
export { inject } from "./mount.js";
/**
 * Mount the forge panel Remote and its UI.
 * @param ctx - browser plugin context.
 * @returns the disposer that withdraws the UI, then the Remote.
 */
export async function apply(ctx) {
    return await mountForgePanel(ctx, remote);
}
//# sourceMappingURL=index.js.map