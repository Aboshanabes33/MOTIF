/**
 * Registers the GitHub provider of `ctx.forge`, which reads pull requests through the GitHub CLI on the host, and, while
 * forge-session runs, the `gh` commands that bind pull requests to a Session.
 */
import z from '@deepseek-ai/schemastery';
import { MAX_TIMER_DELAY_MS } from '@deepseek-ai/dsh-timeout';
import { GH_COMMANDS } from "./commands.js";
import { ghRunner } from "./gh.js";
import { GitHubProvider } from "./provider.js";
export const name = 'forge-github';
export const inject = ['forge'];
export const Config = z.object({
    ghCommand: z.string().default('gh'),
    hosts: z.array(z.string()).default(['github.com']),
    timeoutMs: z.number().default(30_000),
    maxOutputBytes: z.number().default(8_388_608),
    maxReviewThreads: z.number().default(1_000),
    maxCommits: z.number().default(250),
    maxViewedFiles: z.number().default(3_000),
    maxViewerItems: z.number().default(50),
});
/** Most results one GitHub search page returns. */
const SEARCH_PAGE = 100;
const HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:\d+)?$/i;
export function apply(ctx, config) {
    const resolved = config;
    if (resolved.ghCommand.trim().length === 0)
        throw new Error('forge-github: ghCommand must not be empty');
    if (resolved.hosts.length === 0)
        throw new Error('forge-github: hosts must list at least one host');
    for (const host of resolved.hosts) {
        if (!HOST.test(host))
            throw new Error(`forge-github: invalid host ${JSON.stringify(host)}`);
    }
    if (!Number.isSafeInteger(resolved.timeoutMs) || resolved.timeoutMs <= 0 || resolved.timeoutMs > MAX_TIMER_DELAY_MS) {
        throw new Error(`forge-github: timeoutMs must be a positive integer no greater than ${MAX_TIMER_DELAY_MS}`);
    }
    for (const key of ['maxOutputBytes', 'maxReviewThreads', 'maxCommits', 'maxViewedFiles', 'maxViewerItems']) {
        if (!Number.isSafeInteger(resolved[key]) || resolved[key] <= 0)
            throw new Error(`forge-github: ${key} must be a positive safe integer`);
    }
    if (resolved.maxViewerItems > SEARCH_PAGE)
        throw new Error(`forge-github: maxViewerItems must be no greater than ${SEARCH_PAGE}`);
    ctx.forge.register(new GitHubProvider(ghRunner(resolved), resolved.hosts, resolved));
    ctx.inject(['forgeSession'], (scope) => {
        scope.forgeSession.registerCommands(GH_COMMANDS);
    });
}
//# sourceMappingURL=index.js.map