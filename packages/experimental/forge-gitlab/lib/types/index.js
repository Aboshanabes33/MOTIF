/**
 * Registers the GitLab provider of `ctx.forge`, which reads merge requests through the GitLab CLI on the host, and,
 * while forge-session runs, the `glab` commands that bind merge requests to a Session.
 */
import z from '@deepseek-ai/schemastery';
import { MAX_TIMER_DELAY_MS } from '@deepseek-ai/dsh-timeout';
import { GLAB_COMMANDS } from "./commands.js";
import { glabRunner } from "./glab.js";
import { GitLabProvider } from "./provider.js";
export const name = 'forge-gitlab';
export const inject = ['forge'];
export const Config = z.object({
    glabCommand: z.string().default('glab'),
    hosts: z.array(z.string()).default(['gitlab.com']),
    timeoutMs: z.number().default(30_000),
    maxOutputBytes: z.number().default(8_388_608),
    maxReviewThreads: z.number().default(1_000),
    maxCommits: z.number().default(250),
    statusBatchSize: z.number().default(2),
    maxConcurrentRequests: z.number().default(4),
    maxCachedVersionBytes: z.number().default(16_777_216),
});
const HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:\d+)?$/i;
export function apply(ctx, config) {
    const resolved = config;
    if (resolved.glabCommand.trim().length === 0)
        throw new Error('forge-gitlab: glabCommand must not be empty');
    if (resolved.hosts.length === 0)
        throw new Error('forge-gitlab: hosts must list at least one host');
    for (const host of resolved.hosts) {
        if (!HOST.test(host))
            throw new Error(`forge-gitlab: invalid host ${JSON.stringify(host)}`);
    }
    if (!Number.isSafeInteger(resolved.timeoutMs) || resolved.timeoutMs <= 0 || resolved.timeoutMs > MAX_TIMER_DELAY_MS) {
        throw new Error(`forge-gitlab: timeoutMs must be a positive integer no greater than ${MAX_TIMER_DELAY_MS}`);
    }
    for (const key of ['maxOutputBytes', 'maxReviewThreads', 'maxCommits', 'statusBatchSize', 'maxConcurrentRequests', 'maxCachedVersionBytes']) {
        if (!Number.isSafeInteger(resolved[key]) || resolved[key] <= 0)
            throw new Error(`forge-gitlab: ${key} must be a positive safe integer`);
    }
    ctx.forge.register(new GitLabProvider(glabRunner(resolved), resolved.hosts, resolved));
    ctx.inject(['forgeSession'], (scope) => {
        scope.forgeSession.registerCommands(GLAB_COMMANDS);
    });
}
//# sourceMappingURL=index.js.map