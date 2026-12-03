import remote from '@deepseek-ai/dsh-deepseek-chat-import/remote';
import { mountImport } from "./mount.js";
export { inject } from "./mount.js";
/**
 * Mount the import action and its Remote methods.
 * @param ctx - browser plugin context.
 * @returns disposer joining UI and Remote withdrawal.
 */
export async function apply(ctx) {
    return await mountImport(ctx, remote);
}
//# sourceMappingURL=index.js.map