/**
 * Render a provider directory or one exact query.
 * @param args - Optional query target.
 * @returns replay-safe generic call presentation.
 */
export function presentInspectCall(args) {
    return { card: 'generic', kind: 'read', title: args.query === undefined
            ? 'List Cordis Inspect Providers'
            : `Query Cordis ${args.query.platform} ${args.query.provider}.${args.query.method}` };
}
//# sourceMappingURL=present.js.map