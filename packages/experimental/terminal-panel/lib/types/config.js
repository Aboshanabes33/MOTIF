/** Validated configuration for sidebar-backed Agent terminals and the user-terminal tools. */
import z from '@deepseek-ai/schemastery';
/** Largest delay a Node timer honors; longer delays fire at once. */
const MAX_TIMER_MS = 2 ** 31 - 1;
/** Schemastery config exposed by the plugin. */
export const Config = z.object({
    backendType: z.string().min(1).default('shell'),
    cols: z.number().step(1).min(2).default(160),
    rows: z.number().step(1).min(1).default(40),
    preferredShells: z.array(z.string().min(1)).default([]),
    environment: z.dict(z.string()).default({ PAGER: 'cat', GIT_PAGER: 'cat' }),
    startupSilenceMs: z.number().step(1).min(1).max(MAX_TIMER_MS).default(300),
    startupTimeoutMs: z.number().step(1).min(1).max(MAX_TIMER_MS).default(15_000),
    promptSilenceMs: z.number().step(1).min(1).max(MAX_TIMER_MS).default(300),
    probeIntervalMs: z.number().step(1).min(1).max(MAX_TIMER_MS).default(1_000),
    idleSilenceMs: z.number().step(1).min(1).max(MAX_TIMER_MS).default(3_000),
    timeoutMs: z.number().step(1).min(1).max(MAX_TIMER_MS).default(30_000),
    maxReadBytes: z.number().step(1).min(64).max(Number.MAX_SAFE_INTEGER).default(256 * 1024),
    readUserTerminals: z.boolean().default(true),
});
/**
 * Reject timing values that cannot produce the documented wait reasons.
 * @param config - Schemastery-resolved configuration.
 */
export function validateConfig(config) {
    if (config.promptSilenceMs > config.idleSilenceMs) {
        throw new Error('terminal-panel: promptSilenceMs must not exceed idleSilenceMs');
    }
    if (config.idleSilenceMs > config.timeoutMs) {
        throw new Error('terminal-panel: idleSilenceMs must not exceed timeoutMs');
    }
    if (config.startupSilenceMs > config.startupTimeoutMs) {
        throw new Error('terminal-panel: startupSilenceMs must not exceed startupTimeoutMs');
    }
}
//# sourceMappingURL=config.js.map