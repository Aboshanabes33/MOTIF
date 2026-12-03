/** macOS native CUA provider using the shared application and window API. */
import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Schema from '@deepseek-ai/schemastery';
import { installCua } from '@deepseek-ai/dsh-cua';
import { CuaConfigFields } from '@deepseek-ai/dsh-cua/config';
import { createPermissionParameters } from "./permission-guide.js";
import { nativeHostArchitecture, prepareNativeExecutable } from "./native-build.js";
import { createSharedNativeChannel } from "./shared-native.js";
import { installHeldKeys } from "./held-keys.js";
import { AX_TRAVERSAL_MAX } from "./ax-limits.js";
import { GUIDANCE, PROGRAM_GUIDANCE } from "./guidance.js";
export { GUIDANCE } from "./guidance.js";
const CAPABILITIES = {
    platform: 'macos', systemPointer: true,
    methods: [
        'activate', 'click', 'drag', 'findApps', 'getApp', 'getCapabilities', 'getState', 'invoke',
        'listActions', 'listApps', 'listWindows', 'mouseMove', 'paste', 'performAction', 'pressKey', 'screenshot', 'scroll',
        'selectText', 'sendKeyEvent', 'setValue', 'show', 'toggleMouse', 'typeText',
    ],
    appLevelAccessibility: true,
    keyboard: ['app'],
    browser: false,
    coordinateSpace: 'screenshot-pixels',
};
/** Loader plugin identity. */
export const name = 'cua-macos';
/** Services required by the shared CUA executor and the native launcher. */
export const inject = ['computerUse', 'tools', 'systemPrompt', 'subprocess', 'agents'];
/** Validate shared operation bounds and macOS source signing before preparing the helper. */
export const Config = Schema.object({
    ...CuaConfigFields,
    maxElements: CuaConfigFields.maxElements.max(AX_TRAVERSAL_MAX.maxElements).default(5000),
    maxDepth: CuaConfigFields.maxDepth.max(AX_TRAVERSAL_MAX.maxDepth).default(50),
    permissionPollIntervalMs: Schema.number().step(1).min(100).max(2 ** 31 - 1).default(1000),
    sourceSigning: Schema.union([
        Schema.const('ad-hoc'),
        Schema.object({
            identity: Schema.string().pattern(/^[^-\s]/).required(),
            keychain: Schema.string().pattern(/^\/.+/).required(),
        }),
    ]).default('ad-hoc'),
});
/**
 * Mount logged native operations with separate Agent connections to the shared helper.
 * @param ctx - Host context with computer-use, subprocess and tool services.
 * @param config - Validated native preparation and operation bounds.
 * @returns Completion after native preparation and tool registration.
 */
export async function apply(ctx, config) {
    const backend = { createChannel: createSharedNativeChannel, sendKeyEvent: installHeldKeys(ctx),
        getGuidance: (kind) => kind === 'raw' ? GUIDANCE : PROGRAM_GUIDANCE, capabilities: CAPABILITIES,
        acceptsPidSelector: true, permissionParameters: createPermissionParameters(config.permissionPollIntervalMs) };
    if (config.helperPath !== undefined) {
        if (!isAbsolute(config.helperPath))
            throw new Error('macOS CUA helperPath must be absolute');
        installCua(ctx, config, { helperPath: config.helperPath, ...backend });
        return;
    }
    const architecture = nativeHostArchitecture(process.platform, process.arch);
    const controller = new AbortController();
    const prepared = prepareNativeExecutable({
        packageRoot: resolve(fileURLToPath(new URL('..', import.meta.url))),
        architecture, sourceSigning: config.sourceSigning, subprocess: ctx.subprocess,
        timeoutMs: config.buildTimeoutMs, graceMs: config.graceMs, signal: controller.signal,
    });
    ctx.effect(() => async () => {
        controller.abort();
        // The Loader receives preparation failures through apply; disposal only awaits quiescence.
        await prepared.catch(() => { });
    }, 'cua-macos.native-preparation');
    const helperPath = await prepared;
    controller.signal.throwIfAborted();
    installCua(ctx, config, { helperPath, ...backend });
}
//# sourceMappingURL=index.js.map