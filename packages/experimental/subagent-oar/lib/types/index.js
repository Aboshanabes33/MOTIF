/**
 * Named one-shot subagent providers backed by OAR's default runtime registry.
 * OAR owns native processes; installation checks occur on delegation.
 *
 * @module @deepseek-ai/dsh-experimental-subagent-oar
 */
import z from '@deepseek-ai/schemastery';
import { defaultRuntimes } from '@botiverse/oar';
import { assertPositiveFinite, NO_START_CAPABILITIES, } from '@deepseek-ai/dsh-subagent';
import { MAX_TIMER_DELAY_MS } from '@deepseek-ai/dsh-timeout';
import { startOarRun } from "./run.js";
export { OarFailure } from "./run.js";
export const name = 'experimental-subagent-oar';
export const inject = ['subagents'];
const DEFAULT_PROVIDER_NAME = 'oar';
export const Config = z.object({
    runtime: z.string().min(1).required(),
    providerName: z.string().min(1).default(DEFAULT_PROVIDER_NAME),
    model: z.string().min(1),
    effort: z.string().min(1),
    env: z.dict(z.union([z.string(), z.const(null)])).default({}),
    launchArgs: z.array(z.string()).default([]),
    timeoutMs: z.number().min(1).max(MAX_TIMER_DELAY_MS),
});
/**
 * Register one provider using a runtime in OAR's default registry.
 * @param ctx - context carrying the shared subagent service.
 * @param config - runtime, registry name, native settings, and turn deadline.
 */
export function apply(ctx, config) {
    const runtime = defaultRuntimes.require(config.runtime);
    const timeoutMs = config.timeoutMs;
    const providerName = config.providerName ?? DEFAULT_PROVIDER_NAME;
    if (timeoutMs !== undefined) {
        assertPositiveFinite('subagent-oar', 'timeoutMs', timeoutMs);
        if (timeoutMs > MAX_TIMER_DELAY_MS) {
            throw new Error(`subagent-oar: timeoutMs must be no greater than ${MAX_TIMER_DELAY_MS}`);
        }
    }
    const spec = {
        runtime,
        ...config.model === undefined ? {} : { model: config.model },
        ...config.effort === undefined ? {} : { effort: config.effort },
        env: config.env ?? {},
        launchArgs: config.launchArgs ?? [],
        ...timeoutMs === undefined ? {} : { timeoutMs },
        onError: (error) => {
            ctx.logger.warn('subagent-oar "%s": %s', providerName, error.message);
        },
    };
    const provider = {
        name: providerName,
        capabilities: NO_START_CAPABILITIES,
        inheritsParentContext: false,
        start: request => startOarRun(request, spec),
    };
    ctx.subagents.registerProvider(provider);
}
//# sourceMappingURL=index.js.map