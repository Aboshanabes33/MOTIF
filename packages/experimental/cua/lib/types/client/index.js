import cuaRemote from '@deepseek-ai/dsh-cua/remote';
import { mountCuaPermissions } from "./mount.js";
export { inject } from "./mount.js";
/**
 * Activate the optional Computer Use permission controls.
 * @param ctx Browser plugin context.
 * @returns Cleanup of the UI and Remote contribution.
 */
export async function apply(ctx) {
    return mountCuaPermissions(ctx, cuaRemote);
}
//# sourceMappingURL=index.js.map