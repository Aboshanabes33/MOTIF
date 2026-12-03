import { createIFrameScriptRealmFactory } from "./iframe.js";
/** Provider plugin identity. */
export const name = 'script-realm-iframe';
/** Provider registry supplied by the kernel Client plugin. */
export const inject = ['scriptRealms'];
/**
 * Register the iframe implementation using this provider's page document.
 * @param ctx - Registry-bearing provider context.
 */
export function apply(ctx) {
    ctx.scriptRealms.register('iframe', createIFrameScriptRealmFactory({ document }));
}
//# sourceMappingURL=index.js.map