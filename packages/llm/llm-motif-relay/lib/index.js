import { parseCredentialKey } from "@deepseek-ai/dsh-credentials";
import z from "@deepseek-ai/schemastery";
import { LlmAdapter, LlmError } from "@deepseek-ai/dsh-llm";
import { extractTextContent } from "@deepseek-ai/dsh-llm/message";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { readFile, readdir } from "node:fs/promises";
//#region lib/types/conversation.js
/**
* Deterministic conversation digest and Edit Request selection for a relay
* send. The command-line agent never sees the Session, so the earlier turns
* enter the task only through this fixed-budget text.
*
* @module @deepseek-ai/dsh-llm-motif-relay/conversation
*/
/**
* Whether one message carries the user's own words rather than a runtime
* reminder injected beside them. Runtime contributions reuse the user role,
* so the source tag is the only reliable distinction.
*/
function isUserAuthored(message) {
	if (message.role !== "user") return false;
	return !("source" in message) || message.source === void 0 || message.source.kind === "user";
}
function conversationLine(message) {
	if (message.role !== "user" && message.role !== "assistant") return void 0;
	if (message.role === "user" && !isUserAuthored(message)) return void 0;
	const text = extractTextContent(message.content).trim();
	if (text.length === 0) return void 0;
	return {
		label: message.role === "user" ? "User" : "Assistant",
		text
	};
}
/**
* Locate the Edit Request that started this relay call.
* @param messages - assembled conversation messages, oldest first.
* @returns the last non-blank user text, or undefined when the request carries no user text.
*/
function latestEditRequest(messages) {
	for (let index = messages.length - 1; index >= 0; index -= 1) {
		const message = messages[index];
		if (message === void 0 || message.role !== "user" || !isUserAuthored(message)) continue;
		const line = conversationLine(message);
		if (line !== void 0) return line.text;
	}
}
/**
* Summarize the conversation that precedes the Edit Request within fixed budgets.
*
* The newest messages survive first, so a follow-up keeps the answer it
* depends on. Messages dropped by either budget are counted, never silently
* lost from the report.
* @param messages - assembled conversation messages, oldest first.
* @param budget - retained message count and character budget.
* @returns digest lines plus the number of earlier messages the budget dropped.
*/
function conversationSummary(messages, budget) {
	const lines = [];
	const editRequest = latestEditRequest(messages);
	let editIndex = -1;
	if (editRequest !== void 0) for (let index = messages.length - 1; index >= 0; index -= 1) {
		const message = messages[index];
		if (message !== void 0 && isUserAuthored(message) && conversationLine(message) !== void 0) {
			editIndex = index;
			break;
		}
	}
	const earlier = editIndex < 0 ? messages : messages.slice(0, editIndex);
	for (const message of earlier) {
		const line = conversationLine(message);
		if (line !== void 0) lines.push(line);
	}
	let omittedMessages = Math.max(0, lines.length - budget.maxMessages);
	let kept = lines.slice(Math.max(0, lines.length - budget.maxMessages));
	const render = () => kept.map((line) => `${line.label}: ${line.text}`).join("\n");
	let text = render();
	while (kept.length > 1 && text.length > budget.maxChars) {
		kept = kept.slice(1);
		omittedMessages += 1;
		text = render();
	}
	if (text.length > budget.maxChars) text = `…${text.slice(text.length - budget.maxChars + 1)}`;
	return {
		text,
		omittedMessages
	};
}
//#endregion
//#region lib/types/failure.js
/**
* Failure classification for one relay send. Every outcome maps to one fixed,
* actionable message and one provider-neutral failure code; the relay never
* retries on another backend and never hides which backend failed.
*
* @module @deepseek-ai/dsh-llm-motif-relay/failure
*/
const DISPLAY_NAMES = {
	"claude-code": "Claude Code",
	"codex": "Codex"
};
const SIGN_IN_COMMANDS = {
	"claude-code": "claude login",
	"codex": "codex login"
};
function displayName(backend) {
	return DISPLAY_NAMES[backend] ?? backend;
}
function signInCommand(backend) {
	return SIGN_IN_COMMANDS[backend];
}
function configurationFile(backend, facts) {
	switch (backend) {
		case "claude-code": {
			const configured = facts.env["CLAUDE_CONFIG_DIR"];
			const directory = configured ?? join(facts.home, ".claude");
			const hidden = configured === void 0 && facts.platform === "darwin";
			return {
				path: join(directory, ".credentials.json"),
				hidden
			};
		}
		case "codex": return {
			path: join(facts.env["CODEX_HOME"] ?? join(facts.home, ".codex"), "auth.json"),
			hidden: false
		};
		default: return;
	}
}
/**
* Decide whether this computer stores a sign-in the backend can read.
* @param backend - registered command-line backend name.
* @param facts - platform, home directory, launch environment, and existence check.
* @returns `present`, `absent`, or `unknown` when the backend or platform hides the answer.
*/
function detectSignInState(backend, facts) {
	const file = configurationFile(backend, facts);
	if (file === void 0 || file.hidden) return "unknown";
	return facts.exists(file.path) ? "present" : "absent";
}
/**
* Build {@link SignInFacts} from the running Host.
* @param options - optional existence check override for tests.
* @returns facts describing this computer's native configuration folders.
*/
function hostSignInFacts(options = {}) {
	const exists = options.exists ?? ((path) => {
		try {
			return existsSync(path);
		} catch (_probeFailed) {
			return false;
		}
	});
	return {
		platform: process.platform,
		home: homedir(),
		env: process.env,
		exists
	};
}
/**
* The failure reported when this computer stores no sign-in for the backend.
* @param context - backend identity, deadline, and sign-in state.
* @returns the actionable sign-in failure.
*/
function missingSignInFailure(context) {
	const backend = context.backend;
	const command = signInCommand(backend);
	const action = command === void 0 ? `Sign in to ${displayName(backend)} on this computer` : `Run "${command}" in a terminal as the same user that runs Motif`;
	return {
		kind: "not-signed-in",
		message: `${displayName(backend)} is not signed in on this computer. ${action}, then send the Edit Request again.`,
		code: "AUTH"
	};
}
function apiKeyFailure(backend) {
	return {
		kind: "api-key-failed",
		message: `${displayName(backend)} API-key request failed. Check the key, API access and billing in Settings > AI, and confirm the runtime is installed. No subscription login or other backend was tried.`,
		code: "AUTH"
	};
}
function limitReached(backend) {
	return {
		kind: "limit-reached",
		message: `${displayName(backend)} reached its usage limit for this account. Wait until the limit resets, then send the Edit Request again.`,
		code: "QUOTA"
	};
}
function runtimeUnavailable(backend, detail) {
	const suffix = detail === void 0 ? "" : ` (${detail})`;
	return {
		kind: "runtime-unavailable",
		message: `The ${displayName(backend)} runtime did not answer. Check that the ${displayName(backend)} plugin is installed and signed in, then try again.${suffix}`,
		code: "HTTP_503"
	};
}
function timeoutFailure(context) {
	const minutes = Math.max(1, Math.round(context.timeoutMs / 6e4));
	return {
		kind: "timeout",
		message: `${displayName(context.backend)} did not finish within ${minutes} minutes, so Motif stopped the run. Check the Brand folder for partial changes, then try a smaller Edit Request.`,
		code: "HTTP_504"
	};
}
/**
* Classify one failed command-line diagnostic.
*
* Providers publish only fixed, safe facts: product, lifecycle stage, category,
* and observed process outcome. Classification reads those facts, never raw
* product text.
* @param diagnostic - provider diagnostic, when the provider supplied one.
* @param context - backend identity, deadline, and sign-in state.
* @returns the matching actionable failure.
*/
function classifyDiagnostic(diagnostic, context) {
	const category = diagnostic === void 0 ? void 0 : /category: ([a-z-]+)/u.exec(diagnostic)?.[1];
	if (context.apiKeyMode === true) return apiKeyFailure(context.backend);
	if (category === "limit") return limitReached(context.backend);
	if (context.signIn === "absent") return missingSignInFailure(context);
	if (diagnostic === void 0) return runtimeUnavailable(context.backend);
	return runtimeUnavailable(context.backend, diagnostic);
}
/**
* Classify one settled subagent result.
* @param result - terminal result returned by the command-line backend.
* @param context - backend identity, deadline, and sign-in state.
* @returns the failure to report, or undefined for a successful answer or a local cancellation.
*/
function failureFromResult(result, context) {
	if (result.stopReason === "completed") {
		if (result.output.filter((block) => block.type === "text").map((block) => block.text).join("").trim().length === 0) return {
			kind: "empty-answer",
			message: `${displayName(context.backend)} finished without an answer. Send the Edit Request again, or check the Brand folder for partial changes.`,
			code: "EMPTY_RESPONSE"
		};
		return;
	}
	if (result.stopReason === "aborted") return cancelledFailure(context);
	return classifyDiagnostic(result.diagnostic, context);
}
/**
* Classify a rejection from the subagent start boundary.
* @param error - rejection raised before the run published.
* @param context - backend identity, deadline, and sign-in state.
* @returns the matching actionable failure.
*/
function failureFromError(error, context) {
	const code = typeof error === "object" && error !== null && "code" in error ? error.code : void 0;
	if (code === "ACTIVATION_LIMIT_REACHED" || code === "DRAINING") return limitReached(context.backend);
	if (context.apiKeyMode === true) return apiKeyFailure(context.backend);
	const message = error instanceof Error ? error.message : "";
	if (message.includes("category: limit")) return limitReached(context.backend);
	if (message.includes("Product subagent failure")) return classifyDiagnostic(message, context);
	if (message.includes("cancel") || message.includes("abort")) return cancelledFailure(context);
	return context.signIn === "absent" ? missingSignInFailure(context) : runtimeUnavailable(context.backend);
}
/**
* The failure reported when the user cancels the send.
* @param context - backend identity, deadline, and sign-in state.
* @returns the cancellation failure.
*/
function cancelledFailure(context) {
	return {
		kind: "cancelled",
		message: `The ${displayName(context.backend)} run was cancelled.`,
		code: "ABORTED"
	};
}
/**
* The failure reported when the deadline expires.
* @param context - backend identity and the deadline that expired.
* @returns the timeout failure.
*/
function timeoutFailureFor(context) {
	return timeoutFailure(context);
}
//#endregion
//#region lib/types/task.js
/**
* Pure composition of the one self-contained task text a relay send gives a
* command-line agent. Every run is fresh, so the text must carry the Brand
* definition, the timeline read from disk, the earlier conversation, and the
* Edit Request; nothing else reaches the child.
*
* @module @deepseek-ai/dsh-llm-motif-relay/task
*/
const MISSING_BRAND = "(the Brand folder has no brand definition file)";
const EMPTY_TIMELINE = "(the Brand folder has no timeline files)";
const FIRST_MESSAGE = "(this is the first message in this conversation)";
function withoutTrailingBlankLines(text) {
	return text.replace(/[ \t]+$/gmu, "").replace(/\n+$/u, "");
}
function timelineSection(files) {
	if (files.length === 0) return EMPTY_TIMELINE;
	return files.map((file) => `### ${file.path}\n${withoutTrailingBlankLines(file.text)}`).join("\n\n");
}
function conversationSection(summary) {
	const lines = withoutTrailingBlankLines(summary.text);
	if (lines.length === 0) return FIRST_MESSAGE;
	return `${lines}${summary.omittedMessages === 0 ? "" : `\n(${summary.omittedMessages} earlier messages are out of budget.)`}`;
}
/**
* Build the exact task text for one fresh command-line agent run.
*
* The result depends only on its input: no clock, environment, or path outside
* the Brand folder reaches it, so a replayed input yields byte-identical text.
* @param input - Edit Request, Brand definition, timeline files, and conversation digest.
* @returns the complete task text, ending with exactly one newline.
*/
function buildRelayTask(input) {
	const editRequest = withoutTrailingBlankLines(input.editRequest).trim();
	return `${[
		"Complete one video-edit request for a Brand. The current directory is the Brand folder.",
		"",
		"## Brand definition",
		input.brand === void 0 ? MISSING_BRAND : withoutTrailingBlankLines(input.brand.text),
		"",
		"## Timeline",
		timelineSection(input.timelineFiles),
		"",
		"## Earlier conversation",
		conversationSection(input.conversation),
		"",
		"## Edit Request",
		editRequest,
		"",
		"Apply the Edit Request to the Source Video under this Brand, write the result into the Brand folder, and finish with a short answer describing what changed."
	].join("\n")}\n`;
}
//#endregion
//#region lib/types/adapter.js
/**
* Model-route adapter that delegates every request to one configured
* command-line backend and returns only its final answer as the assistant
* message. The Session, its log, and its turns stay ordinary; only the model
* call leaves the Host.
*
* @module @deepseek-ai/dsh-llm-motif-relay/adapter
*/
function failureError(failure) {
	return new LlmError(failure.message, failure.code);
}
function textOf(result) {
	return result.output.filter((block) => block.type === "text").map((block) => block.text).join("");
}
/**
* Stream one relay send as text chunks.
*
* The request's `sessionId` selects the live Agent and Brand folder; the last
* user text becomes the Edit Request; earlier messages become the conversation
* digest. Nothing else from the assembled request reaches the child.
*/
var RelayAdapter = class extends LlmAdapter {
	options;
	constructor(options) {
		super();
		this.options = options;
	}
	/**
	* Describe this route for selectors and diagnostics.
	* @param provider - route this adapter registered.
	* @returns the route id and its display label.
	*/
	providerInfo(provider) {
		return {
			id: provider,
			name: `${this.options.displayName} (relay)`
		};
	}
	/**
	* Advertise every model this route was configured with.
	* @param provider - route this adapter registered.
	* @returns the configured models in declaration order.
	*/
	listModels(provider) {
		return Promise.resolve(this.options.models.map((model) => ({
			provider,
			id: model.id,
			name: model.name,
			...model.description === void 0 ? {} : { description: model.description }
		})));
	}
	/**
	* Resolve the relay model without network I/O.
	* @param provider - route this adapter registered.
	* @param model - exact model id.
	* @returns provider/model identity only.
	*/
	resolveModel(provider, model) {
		return Promise.resolve({
			provider,
			id: model,
			name: model
		});
	}
	/**
	* Delegate one assembled model request and stream the child's final answer.
	* @param options - assembled request; `sessionId` selects the Session and `messages` supply the task.
	* @returns one text block and a terminal `stop` finish, or a thrown `LlmError` for a classified failure.
	*/
	async *stream(options) {
		const sessionId = options.sessionId;
		if (sessionId === void 0) throw new LlmError("motif-relay: the relay needs the Session identity stamped by the loop", "INVALID_REQUEST");
		if (options.purpose !== void 0) throw new LlmError(`motif-relay: auxiliary model calls (${options.purpose}) are not relayed to a command-line agent`, "INVALID_REQUEST");
		const target = this.options.host.resolve(sessionId);
		if (target === void 0) throw new LlmError("motif-relay: no live Agent owns this Session", "INVALID_REQUEST");
		const editRequest = latestEditRequest(options.messages);
		if (editRequest === void 0) throw new LlmError("motif-relay: the request carries no Edit Request text", "INVALID_REQUEST");
		const selected = this.options.models.find((model) => model.id === (options.model ?? this.options.defaultModel));
		if (selected === void 0) throw new LlmError(`motif-relay: model ${JSON.stringify(options.model ?? this.options.defaultModel)} is not offered by ${this.options.displayName}; configured: ${this.options.models.map((model) => model.id).join(", ")}`, "INVALID_REQUEST");
		const apiKeyMode = await this.options.host.hasApiKey?.(selected.backend) === true;
		const context = {
			apiKeyMode,
			backend: selected.backend,
			timeoutMs: this.options.limits.timeoutMs,
			signIn: apiKeyMode ? "present" : detectSignInState(selected.backend, this.options.signIn)
		};
		if (context.signIn === "absent") throw failureError(missingSignInFailure(context));
		this.options.host.status(sessionId, selected.backend, selected.id, "started");
		if (options.signal?.aborted === true) throw new LlmError("motif-relay: the send was cancelled before the run started", "ABORTED");
		const controller = new AbortController();
		let timedOut = false;
		const onAbort = () => {
			controller.abort();
		};
		options.signal?.addEventListener("abort", onAbort, { once: true });
		const timer = setTimeout(() => {
			timedOut = true;
			controller.abort();
		}, this.options.limits.timeoutMs);
		const release = () => {
			clearTimeout(timer);
			options.signal?.removeEventListener("abort", onAbort);
		};
		let terminalEmitted = false;
		const emitTerminal = (status) => {
			if (terminalEmitted) return;
			terminalEmitted = true;
			this.options.host.status(sessionId, selected.backend, selected.id, status);
		};
		const aborted = new Promise((_resolve, reject) => {
			controller.signal.addEventListener("abort", () => {
				reject(timedOut ? timeoutFailureFor(context) : cancelledFailure(context));
			}, { once: true });
		});
		aborted.catch(() => {});
		const toFailure = (error) => {
			const failure = isRelayFailure(error) ? error : failureFromError(error, context);
			if (failure.kind !== "cancelled") emitTerminal("failed");
			return failureError(failure);
		};
		let task;
		try {
			const prepare = (async () => {
				const brand = await this.options.host.readBrand(target.brandRoot);
				return buildRelayTask({
					editRequest,
					brand: brand.definition,
					timelineFiles: brand.timelineFiles,
					conversation: conversationSummary(options.messages, this.options.limits.conversation)
				});
			})();
			prepare.catch(() => {});
			task = await Promise.race([prepare, aborted]);
		} catch (error) {
			release();
			throw toFailure(error);
		}
		let activation;
		try {
			activation = await this.options.host.start({
				parent: target.agent,
				provider: selected.provider,
				prompt: [{
					type: "text",
					text: task
				}],
				signal: controller.signal
			});
		} catch (error) {
			release();
			throw toFailure(error);
		}
		this.options.host.status(sessionId, selected.backend, selected.id, "working");
		let result;
		try {
			result = await Promise.race([activation.result, aborted]);
		} catch (error) {
			await activation.dispose().then(() => void 0, () => void 0);
			release();
			throw toFailure(error);
		}
		release();
		const failure = failureFromResult(result, context);
		if (failure !== void 0) {
			if (failure.kind !== "cancelled") emitTerminal("failed");
			throw failureError(failure);
		}
		emitTerminal("finished");
		const answer = textOf(result);
		yield {
			type: "block-start",
			index: 0,
			blockType: "text"
		};
		yield {
			type: "text-delta",
			index: 0,
			text: answer
		};
		yield {
			type: "block-end",
			index: 0,
			block: {
				type: "text",
				text: answer
			}
		};
		yield {
			type: "finish",
			reason: { kind: "stop" }
		};
	}
};
function isRelayFailure(value) {
	return typeof value === "object" && value !== null && "kind" in value && "message" in value && "code" in value;
}
//#endregion
//#region lib/types/brand.js
/**
* Brand-folder reads for one relay send. Reads happen per send rather than at
* Session start, so a manual edit inside the Brand folder is part of the very
* next task text.
*
* @module @deepseek-ai/dsh-llm-motif-relay/brand
*/
function isMissing(error) {
	return error instanceof Error && error.code === "ENOENT";
}
async function readOptionalText(path) {
	try {
		return await readFile(path, "utf8");
	} catch (error) {
		if (isMissing(error)) return void 0;
		throw error;
	}
}
function acceptedExtension(name, extensions) {
	return extensions.some((extension) => name.endsWith(extension));
}
/**
* Read one Brand folder for a relay task.
*
* A missing definition file or timeline directory is a normal fresh Brand and
* contributes nothing. Any other filesystem failure surfaces as a relay
* failure instead of a silently thinner task.
* @param brandRoot - absolute Brand folder path.
* @param config - definition and timeline file rules.
* @returns the definition, when present, and the timeline within budget.
*/
async function readBrandSnapshot(brandRoot, config) {
	const definitionText = await readOptionalText(join(brandRoot, config.brandFile));
	const definition = definitionText === void 0 ? void 0 : { text: definitionText };
	let names;
	try {
		names = (await readdir(join(brandRoot, config.timelineDir), { withFileTypes: true })).filter((entry) => entry.isFile() && acceptedExtension(entry.name, config.timelineExtensions)).map((entry) => entry.name).sort();
	} catch (error) {
		if (isMissing(error)) return {
			definition,
			timelineFiles: []
		};
		throw error;
	}
	const timelineFiles = [];
	let budget = config.maxTimelineBytes;
	for (const name of names) {
		if (timelineFiles.length >= config.maxTimelineFiles) break;
		const text = await readFile(join(brandRoot, config.timelineDir, name), "utf8");
		const bytes = Buffer.byteLength(text, "utf8");
		if (bytes > budget) break;
		budget -= bytes;
		timelineFiles.push({
			path: `${config.timelineDir}/${name}`,
			text
		});
	}
	return {
		definition,
		timelineFiles
	};
}
//#endregion
//#region lib/types/index.js
/**
* Motif relay: a model route that hands the user's Edit Request to a
* command-line agent (Claude Code or Codex) running in the Brand folder and
* returns only that agent's final answer to the same conversation.
*
* The route composes the existing subagent providers; it starts no agent until
* a Session sends a message, streams no progress, and never switches backend on
* its own.
*
* @module @deepseek-ai/dsh-llm-motif-relay
*/
const name = "motif-relay";
const inject = [
	"llm",
	"agents",
	"subagents"
];
/** Default model-route name on `ctx.llm`. */
const DEFAULT_PROVIDER_NAME = "motif-relay";
/** Default command-line backend: the Claude Code subagent provider's registry name. */
const DEFAULT_BACKEND = "claude-code";
/** Schemastery declaration of every accepted relay setting. */
const Config = z.object({
	providerName: z.string().min(1).default(DEFAULT_PROVIDER_NAME),
	backend: z.string().min(1).default(DEFAULT_BACKEND),
	model: z.string().min(1),
	models: z.array(z.object({
		id: z.string().min(1),
		provider: z.string().min(1),
		name: z.string().min(1),
		description: z.string(),
		backend: z.string().min(1)
	})),
	displayName: z.string().min(1),
	brandFile: z.string().min(1).default("brand.md"),
	timelineDir: z.string().min(1).default("timeline"),
	timelineExtensions: z.array(z.string().min(1)).default([".md", ".json"]),
	maxTimelineFiles: z.number().default(20),
	maxTimelineBytes: z.number().default(64e3),
	conversationMessages: z.number().default(6),
	conversationChars: z.number().default(4e3),
	timeoutMs: z.number().default(9e5),
	storedCredentials: z.boolean().default(false),
	signInCheck: z.union([z.const("auto"), z.const("skip")]).default("auto")
});
function assertPositiveInteger(field, value) {
	if (!Number.isSafeInteger(value) || value <= 0) throw new Error(`motif-relay: ${field} must be a positive safe integer, got ${value}`);
}
/**
* Resolve one configuration generation, failing loud on an unusable value.
* @param config - accepted plugin configuration.
* @returns every field with its default materialized.
*/
function resolveConfig(config) {
	const backend = config.backend ?? DEFAULT_BACKEND;
	const providerName = config.providerName ?? DEFAULT_PROVIDER_NAME;
	const brandFile = config.brandFile ?? "brand.md";
	const timelineDir = config.timelineDir ?? "timeline";
	const extensions = config.timelineExtensions ?? [".md", ".json"];
	for (const extension of extensions) if (!extension.startsWith(".")) throw new Error(`motif-relay: timelineExtensions entries must start with a dot, got ${JSON.stringify(extension)}`);
	const models = (config.models ?? []).map((entry) => {
		const provider = entry.provider ?? backend;
		const id = entry.id ?? provider;
		return {
			id,
			provider,
			name: entry.name ?? id,
			...entry.description === void 0 ? {} : { description: entry.description },
			backend: entry.backend ?? backend
		};
	});
	const offered = models.length === 0 ? [{
		id: config.model ?? backend,
		provider: backend,
		name: config.displayName ?? config.model ?? backend,
		backend
	}] : models;
	const seen = /* @__PURE__ */ new Set();
	for (const model of offered) {
		if (seen.has(model.id)) throw new Error(`motif-relay: duplicate model id ${JSON.stringify(model.id)}`);
		seen.add(model.id);
		if (model.id === "") throw new Error("motif-relay: every model needs an id");
		if (model.provider === "") throw new Error("motif-relay: every model needs a provider");
	}
	const firstOffered = offered.at(0);
	if (firstOffered === void 0) throw new Error("motif-relay: models must not be empty");
	const defaultModel = config.model ?? firstOffered.id;
	if (!seen.has(defaultModel)) throw new Error(`motif-relay: model ${JSON.stringify(defaultModel)} is not in models (${[...seen].join(", ")})`);
	const resolved = {
		providerName,
		backend,
		model: defaultModel,
		models: offered,
		displayName: config.displayName ?? backend,
		brandFile,
		timelineDir,
		timelineExtensions: extensions,
		maxTimelineFiles: config.maxTimelineFiles ?? 20,
		maxTimelineBytes: config.maxTimelineBytes ?? 64e3,
		conversationMessages: config.conversationMessages ?? 6,
		conversationChars: config.conversationChars ?? 4e3,
		timeoutMs: config.timeoutMs ?? 9e5,
		storedCredentials: config.storedCredentials ?? false,
		signInCheck: config.signInCheck ?? "auto"
	};
	assertPositiveInteger("maxTimelineFiles", resolved.maxTimelineFiles);
	assertPositiveInteger("maxTimelineBytes", resolved.maxTimelineBytes);
	assertPositiveInteger("conversationMessages", resolved.conversationMessages);
	assertPositiveInteger("conversationChars", resolved.conversationChars);
	assertPositiveInteger("timeoutMs", resolved.timeoutMs);
	return resolved;
}
/**
* Register the relay model route over the configured subagent providers.
* @param ctx - context carrying the LLM, Agent, and subagent seams.
* @param config - route, offered models, Brand-file rules, and budgets.
*/
function apply(ctx, config) {
	const resolved = resolveConfig(config);
	const host = {
		hasApiKey: async (backend) => {
			if (!resolved.storedCredentials) return false;
			const provider = backend === "claude-code" ? "anthropic" : backend === "codex" ? "openai" : void 0;
			if (provider === void 0) return false;
			try {
				const credentials = ctx.get("credentials");
				if (credentials === void 0) return false;
				const record = await credentials.readRecord(parseCredentialKey(`motif/${provider}`));
				return record?.kind === "api-key" && !!record.key?.trim();
			} catch {
				throw new Error("Could not inspect the stored API key. Check Settings > AI; no fallback was attempted.");
			}
		},
		resolve: (sessionId) => {
			const agent = ctx.agents.get(sessionId);
			if (agent === void 0) return void 0;
			const directory = ctx.get("workingDirectory");
			return {
				agent,
				brandRoot: directory === void 0 ? agent.session.header.cwd ?? process.cwd() : directory.get(agent.session)
			};
		},
		start: (spec) => ctx.subagents.startActivation({
			provider: spec.provider,
			parent: spec.parent,
			prompt: [...spec.prompt],
			label: "motif-relay",
			delivery: "caller",
			signal: spec.signal
		}),
		readBrand: (brandRoot) => readBrandSnapshot(brandRoot, {
			brandFile: resolved.brandFile,
			timelineDir: resolved.timelineDir,
			timelineExtensions: resolved.timelineExtensions,
			maxTimelineFiles: resolved.maxTimelineFiles,
			maxTimelineBytes: resolved.maxTimelineBytes
		}),
		status: (sessionId, backend, model, status) => {
			ctx.emit("motif-relay/status", {
				sessionId,
				backend,
				model,
				status
			});
		}
	};
	ctx.effect(() => ctx.llm.registerAdapter([resolved.providerName], new RelayAdapter({
		models: resolved.models,
		defaultModel: resolved.model,
		displayName: resolved.displayName,
		host,
		limits: {
			brand: {
				brandFile: resolved.brandFile,
				timelineDir: resolved.timelineDir,
				timelineExtensions: resolved.timelineExtensions,
				maxTimelineFiles: resolved.maxTimelineFiles,
				maxTimelineBytes: resolved.maxTimelineBytes
			},
			conversation: {
				maxMessages: resolved.conversationMessages,
				maxChars: resolved.conversationChars
			},
			timeoutMs: resolved.timeoutMs
		},
		signIn: hostSignInFacts(resolved.signInCheck === "skip" ? { exists: () => true } : {})
	})), "motif-relay: model route");
	ctx.logger.info("motif-relay: registered %s with %d model(s) over backend %s", resolved.providerName, resolved.models.length, resolved.backend);
}
//#endregion
export { Config, apply, buildRelayTask, cancelledFailure, classifyDiagnostic, conversationSummary, detectSignInState, failureFromError, failureFromResult, inject, latestEditRequest, missingSignInFailure, name, readBrandSnapshot, resolveConfig, timeoutFailureFor };
