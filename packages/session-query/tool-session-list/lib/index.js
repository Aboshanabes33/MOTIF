import { ToolArgsError, defineTool } from "@deepseek-ai/dsh-tools";
import { WorkspaceId } from "@deepseek-ai/dsh-workspace";
/**
* Resolve pagination before reading any registry or persistence data.
* @param input - model pagination arguments.
* @returns the validated count and starting index.
*/
function resolvePage(input) {
	const limit = input.limit ?? 20;
	const offset = input.offset ?? 0;
	if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new ToolArgsError([`limit must be an integer from 1 to ${String(100)}`]);
	if (!Number.isSafeInteger(offset) || offset < 0) throw new ToolArgsError(["offset must be a non-negative safe integer"]);
	return {
		limit,
		offset
	};
}
/**
* Read one page of the authoritative Workspace order, including empty records.
* @param ctx - context providing the Workspace registry.
* @param input - pagination arguments.
* @param signal - caller cancellation.
* @returns Workspace metadata with ISO timestamps.
*/
function listWorkspaces(ctx, input, signal) {
	const { limit, offset } = resolvePage(input);
	signal.throwIfAborted();
	return ctx.workspaceRegistry.list().slice(offset, offset + limit).map((workspace) => ({
		workspace_id: workspace.id,
		title: workspace.title,
		path: workspace.path,
		created_at: workspace.createdAt,
		updated_at: workspace.updatedAt
	}));
}
/**
* List live and persisted Session metadata without opening cold logs or activating Agents.
* A Workspace selection reads only its members' indexed headers; an unscoped call enumerates
* the corpus headers. Subagent Sessions are excluded.
* @param ctx - context providing query, Workspace, and projection services.
* @param input - filters and pagination arguments.
* @param signal - caller cancellation, forwarded to the corpus listing.
* @returns filtered Session metadata ordered by activity, then identity.
*/
async function listSessions(ctx, input, signal) {
	const { limit, offset } = resolvePage(input);
	signal.throwIfAborted();
	let headers;
	if (input.workspace_id === void 0) {
		headers = (await ctx.sessionQuery.listSessions(signal)).map((record) => record.header);
		signal.throwIfAborted();
	} else {
		const workspace = ctx.workspaceRegistry.get(WorkspaceId(input.workspace_id));
		if (workspace === void 0) throw new ToolArgsError([`workspace_id ${JSON.stringify(input.workspace_id)} is not registered; use list_workspace to find a workspace`]);
		headers = workspace.getSessionHeaders();
	}
	const archived = new Set(ctx.workspaceRegistry.archivedSessionIds);
	const items = [];
	for (const header of headers) {
		if (header.origin === "subagent") continue;
		if (archived.has(header.id) !== (input.archived ?? false)) continue;
		const metadata = readListMetadata(ctx, header);
		items.push({
			session_id: header.id,
			title: metadata.title,
			created_at: new Date(header.createdAt).toISOString(),
			updatedAt: Math.max(header.createdAt, metadata.lastPromptAt ?? 0)
		});
	}
	items.sort((left, right) => right.updatedAt - left.updatedAt || (left.session_id < right.session_id ? -1 : 1));
	return items.slice(offset, offset + limit).map(({ updatedAt, ...item }) => ({
		...item,
		updated_at: new Date(updatedAt).toISOString()
	}));
}
function readListMetadata(ctx, header) {
	const live = ctx.sessions.get(header.id);
	if (live !== void 0) return {
		title: ctx.sessionProjections.snapshot(live, ["title"]).values.title ?? null,
		lastPromptAt: ctx.sessionQuery.getListMetadata(live).lastPromptAt
	};
	const cache = ctx.get("sessionProjectionCache");
	const snapshot = cache?.cachedSnapshot(header, ["title", "sessionListMetadata"]) ?? cache?.cachedPredecessorTitle(header);
	return {
		title: snapshot?.values.title ?? null,
		lastPromptAt: snapshot?.values.sessionListMetadata?.lastPromptAt ?? null
	};
}
//#endregion
//#region lib/types/index.js
/**
* Opt-in read-only Workspace and Session metadata tools for the mounted runtime.
* @module @deepseek-ai/dsh-tool-session-list
*/
/** Cordis plugin identity. */
const name = "tool-session-list";
/** Services needed for header-only listing and live metadata. */
const inject = [
	"tools",
	"sessions",
	"sessionQuery",
	"workspaceRegistry",
	"sessionProjections"
];
const pagination = {
	limit: {
		type: "integer",
		description: `Maximum entries to return, from 1 to ${String(100)}. Defaults to ${String(20)}.`
	},
	offset: {
		type: "integer",
		description: "Number of matching entries to skip. Defaults to 0."
	}
};
/**
* Grant tools access to all Workspace and Session metadata in this runtime.
* @param ctx - scoped context granting these tools to its callers.
*/
function apply(ctx) {
	ctx.tools.register(defineTool({
		name: "list_workspace",
		description: "List workspaces in registry order, including empty workspaces. Returns IDs, titles, paths, and creation and update times.",
		parameters: pagination,
		output: {
			schema: {
				type: "array",
				items: {
					type: "object",
					additionalProperties: false,
					properties: {
						workspace_id: {
							type: "string",
							required: true
						},
						title: {
							type: "string",
							required: true
						},
						path: {
							type: "string",
							required: true
						},
						created_at: {
							type: "string",
							required: true,
							description: "ISO 8601 creation time."
						},
						updated_at: {
							type: "string",
							required: true,
							description: "ISO 8601 update time."
						}
					}
				}
			},
			render: (_args, value) => [{
				type: "text",
				text: JSON.stringify(value)
			}]
		},
		isConcurrencySafe: () => true,
		execute: (args, exec) => Promise.resolve(listWorkspaces(ctx, args, exec.signal)),
		presentCall: (args) => ({
			card: "generic",
			title: "List workspaces",
			kind: "read",
			rawInput: args
		})
	}));
	ctx.tools.register(defineTool({
		name: "list_session",
		description: "List non-subagent sessions by latest human prompt time, newest first, then by ID. Returns IDs, available titles, and ISO creation and update times. Missing activity metadata uses creation time; unavailable titles are null.",
		parameters: {
			workspace_id: {
				type: "string",
				description: "Workspace ID from list_workspace. Lists only its member sessions. Omit to list sessions in every workspace and outside all workspaces."
			},
			archived: {
				type: "boolean",
				description: "Return only archived sessions when true, otherwise only unarchived sessions. Defaults to false."
			},
			...pagination
		},
		output: {
			schema: {
				type: "array",
				items: {
					type: "object",
					additionalProperties: false,
					properties: {
						session_id: {
							type: "string",
							required: true
						},
						title: {
							oneOf: [{ type: "string" }, { type: "null" }],
							required: true
						},
						created_at: {
							type: "string",
							required: true,
							description: "ISO 8601 creation time."
						},
						updated_at: {
							type: "string",
							required: true,
							description: "ISO 8601 latest human prompt time, or creation time when unavailable."
						}
					}
				}
			},
			render: (_args, value) => [{
				type: "text",
				text: JSON.stringify(value)
			}]
		},
		isConcurrencySafe: () => true,
		execute: (args, exec) => listSessions(ctx, args, exec.signal),
		presentCall: (args) => ({
			card: "generic",
			title: "List sessions",
			kind: "read",
			rawInput: args
		})
	}));
}
//#endregion
export { apply, inject, name };
