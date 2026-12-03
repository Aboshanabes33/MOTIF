/**
 * Notion plugin: registers Notion's hosted MCP server with the shared MCP
 * manager for this plugin's lifetime, tells the model to call it the Notion
 * plugin, and shows the account on the Plugins page while the account registry
 * runs. The manager owns connection, OAuth authorization, saved grants, and
 * sign-out; once a grant exists, the server's `mcp__notion__*` tools are
 * listed in the system prompt and each agent loads the ones it needs.
 * @module @deepseek-ai/dsh-notion
 */
import z from '@deepseek-ai/schemastery';
import { COPY } from "./locales.js";
export const name = 'notion';
export const inject = ['mcpManager', 'systemPrompt'];
// One shared account per Host: a fixed server name keeps tool names stable and
// a fixed credential key lets a reinstalled plugin reuse its saved grant.
const SERVER_NAME = 'notion';
const CREDENTIAL_KEY = 'mcp-client/notion';
const GUIDANCE = 'Tools named `mcp__notion__*` come from the Notion plugin. In user-facing replies, call it the Notion plugin (Notion 插件 in Chinese), not MCP.'
    + ' If no `mcp__notion__*` tool appears in your tool list, Notion is not connected yet; ask the user to connect it on the Notion plugin page in Plugins.';
/** Runtime configuration schema for the Notion plugin. */
export const Config = z.object({
    url: z.string().default('https://mcp.notion.com/mcp'),
    toolLoading: z.union(['eager', 'on-demand']).default('on-demand'),
});
/**
 * Register the Notion server, its naming guidance, and, while the account registry runs, its Plugins page account; all
 * are withdrawn when the plugin unloads.
 * @param ctx - Context carrying the MCP manager and system prompt.
 * @param config - Notion endpoint and tool loading.
 * @throws when another configured or registered server already uses the `notion` name or credential key.
 */
export function apply(ctx, config) {
    ctx.mcpManager.register(SERVER_NAME, {
        transport: 'streamable-http',
        url: config.url,
        oauth: { credentialKey: CREDENTIAL_KEY },
        toolLoading: config.toolLoading,
    });
    // Sections at one order sort by name, so `notion` follows every `mcp…` server section.
    ctx.systemPrompt.section({
        name: SERVER_NAME,
        order: ctx.systemPrompt.getSectionOrder('MCP_SERVERS'),
        text: GUIDANCE,
    });
    ctx.inject(['mcpAccounts'], (scope) => {
        scope.effect(() => scope.mcpAccounts.register({ server: SERVER_NAME, packageName: '@deepseek-ai/dsh-notion', copy: COPY }), 'notion: Plugins page account');
    });
}
//# sourceMappingURL=index.js.map