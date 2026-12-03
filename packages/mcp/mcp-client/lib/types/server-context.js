/**
 * Publish connection-owned MCP resources, literal server instructions, and an
 * on-demand server's tool catalog.
 *
 * @module @deepseek-ai/dsh-mcp-client
 */
/**
 * Contribute server context to the services enabled by this composition.
 * @param ctx - server plugin's registration scope and effect owner.
 * @param server - configured server identity.
 * @param connection - live resource operations, successful instruction snapshot, and an on-demand server's tool catalog.
 */
export function registerServerContext(ctx, server, connection) {
    ctx.inject(['mcpResources'], (inner) => {
        inner.mcpResources.register(server, connection.resources);
    });
    ctx.inject(['systemPrompt'], (inner) => {
        inner.systemPrompt.section({
            name: `mcp:${server}`,
            order: inner.systemPrompt.getSectionOrder('MCP_SERVERS'),
            interpolate: false,
            text: () => connection.instructions(),
        });
        const { catalog } = connection;
        if (catalog !== undefined) {
            inner.systemPrompt.section({
                name: `mcp:${server}:tools`,
                order: inner.systemPrompt.getSectionOrder('MCP_SERVERS'),
                interpolate: false,
                text: ({ scope }) => catalog(scope),
            });
        }
    });
}
//# sourceMappingURL=server-context.js.map