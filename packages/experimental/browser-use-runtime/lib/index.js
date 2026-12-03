import { HarnessError } from "@deepseek-ai/dsh-error";
//#region lib/types/error.js
/** Machine-routable browser ownership failures. @module */
/**
* Every {@link BrowserSessionError} code:
* - `BROWSER_FOREIGN_SESSION` — the browser tool or resource belongs to another Session's browser; this activation cannot use it.
* - `BROWSER_LOCKED` — another live Session reserves the attached browser; wait for its release or use a new activation later.
* - `BROWSER_OWNER_NOT_LIVE` — the calling Agent is no longer the live owner, or the provider is disposing; stop using the browser.
* - `BROWSER_CLOSED` — the Session's browser closed while the operation was admitted; a later call acquires a new browser.
* - `BROWSER_CLEANUP_FAILED` — closing one or more browsers failed; the cause lists each failure and ownership is retained.
*/
const BROWSER_SESSION_ERROR_CODES = [
	"BROWSER_FOREIGN_SESSION",
	"BROWSER_LOCKED",
	"BROWSER_OWNER_NOT_LIVE",
	"BROWSER_CLOSED",
	"BROWSER_CLEANUP_FAILED"
];
/** Browser ownership failure carrying a stable {@link BrowserSessionErrorCode}. */
var BrowserSessionError = class extends HarnessError {
	code;
	/**
	* @param message - names the provider, the ownership problem, and the safe next step.
	* @param code - the failure class consumers route on.
	* @param options - standard `cause` chaining.
	*/
	constructor(message, code, options) {
		super(message, code, options);
		this.name = "BrowserSessionError";
		this.code = code;
	}
};
//#endregion
//#region lib/types/index.js
/**
* Browser resource ownership for the experimental providers. Resources belong
* to an exact live Agent activation and never transfer to a resumed Session.
* @module
*/
/** The cancellation thrown for a non-`Error` abort reason; the tool registry records it as `ABORTED`. */
function operationCanceled(reason) {
	const error = new Error("browser operation canceled", { cause: reason });
	error.name = "AbortError";
	return error;
}
/** Stop a caller's wait while retaining handlers on the resource owner's work. */
function awaitOperation(operation, signal) {
	return new Promise((resolve, reject) => {
		const aborted = () => {
			reject(signal.reason instanceof Error ? signal.reason : operationCanceled(signal.reason));
		};
		signal.addEventListener("abort", aborted, { once: true });
		operation.then((value) => {
			signal.removeEventListener("abort", aborted);
			resolve(value);
		}, (error) => {
			signal.removeEventListener("abort", aborted);
			reject(error instanceof Error ? error : new Error(String(error), { cause: error }));
		});
	});
}
/**
* Lazily acquires one resource per live Session and serializes its operations.
* Provider disposal closes connections before awaiting operations, allowing
* transport closure to interrupt work whose upstream API has no abort support.
*/
var SessionResources = class {
	ctx;
	options;
	entries = /* @__PURE__ */ new Map();
	ownerCleanups = /* @__PURE__ */ new Map();
	disposedOwners = /* @__PURE__ */ new WeakSet();
	disposing;
	/**
	* @param ctx - provider context with the live Agent registry.
	* @param options - provider-owned acquisition and attachment policy.
	*/
	constructor(ctx, options) {
		this.ctx = ctx;
		this.options = options;
	}
	/**
	* Check admission without reserving or acquiring a browser.
	* @param agent - exact live Agent that would own the resource.
	* @returns whether this owner can use or acquire the configured browser.
	*/
	available(agent) {
		return this.disposing === void 0 && !this.disposedOwners.has(agent) && this.ctx.get("agents")?.get(agent.id) === agent && (this.entries.has(agent) || !this.options.exclusive || this.entries.size === 0);
	}
	/**
	* Obtain the current activation's resource, acquiring it once when absent.
	* @param agent - exact live owner, never merely a durable Session id.
	* @param signal - optional cancellation of this wait; acquisition remains Session-owned.
	* @returns the provider's resource after acquisition and ownership checks.
	*/
	async get(agent, signal) {
		signal?.throwIfAborted();
		const entry = this.entry(agent);
		const resource = await (signal === void 0 ? entry.ready : awaitOperation(entry.ready, signal));
		signal?.throwIfAborted();
		entry.controller.signal.throwIfAborted();
		return resource.value;
	}
	/**
	* Run after earlier operations on this Session settle; other Sessions proceed independently.
	* Cancellation stops this caller's acquisition wait without canceling Session-owned initialization.
	* It reaches an active provider operation and prevents queued work from starting.
	* @param agent - exact live resource owner.
	* @param signal - cancellation for this operation.
	* @param operation - provider call, which must retain ownership until its work settles.
	* @returns the operation result or its acquisition, cancellation, or execution failure.
	*/
	run(agent, signal, operation) {
		signal.throwIfAborted();
		const entry = this.entry(agent);
		const combined = AbortSignal.any([signal, entry.controller.signal]);
		const releaseDisposed = () => {
			if (signal.reason?.kind !== "disposed") return;
			this.disposedOwners.add(agent);
			this.closeEntry(agent, entry).catch((error) => {
				this.ctx.logger.warn(`${this.options.label}: browser cleanup during Session cancellation failed: ${String(error)}`);
			});
		};
		signal.addEventListener("abort", releaseDisposed, { once: true });
		const task = entry.tail.then(async () => {
			combined.throwIfAborted();
			const resource = await awaitOperation(entry.ready, combined);
			combined.throwIfAborted();
			const result = await operation(resource.value, combined);
			combined.throwIfAborted();
			return result;
		}).finally(() => {
			signal.removeEventListener("abort", releaseDisposed);
		});
		entry.tail = task.then(() => {}, () => {});
		return task;
	}
	/**
	* Stop new acquisitions and await every acquired resource and owned operation.
	* A failed close retains its entry and rejects disposal, preserving exclusive ownership.
	* @returns the shared quiescent disposal promise.
	*/
	dispose() {
		return this.disposing ??= Promise.resolve().then(async () => {
			const errors = (await Promise.allSettled([...this.entries].map(([agent, entry]) => this.closeEntry(agent, entry)))).flatMap((result) => result.status === "rejected" ? [result.reason] : []);
			if (errors.length > 0) throw new BrowserSessionError(`${this.options.label}: browser cleanup failed`, "BROWSER_CLEANUP_FAILED", { cause: new AggregateError(errors, `${this.options.label}: browser cleanup failed`) });
			await Promise.all([...this.ownerCleanups.values()].map((close) => close()));
		});
	}
	entry(agent) {
		if (this.disposing !== void 0 || this.disposedOwners.has(agent) || this.ctx.get("agents")?.get(agent.id) !== agent) throw new BrowserSessionError(`${this.options.label}: Session is not a live browser owner`, "BROWSER_OWNER_NOT_LIVE");
		const current = this.entries.get(agent);
		if (current !== void 0) return current;
		if (this.options.exclusive && this.entries.size > 0) throw new BrowserSessionError(`${this.options.label}: attached browser is already reserved by another Session`, "BROWSER_LOCKED");
		if (!this.ownerCleanups.has(agent)) {
			const cleanup = agent.ctx.effect(() => async () => {
				this.disposedOwners.add(agent);
				const owned = this.entries.get(agent);
				if (owned !== void 0) await this.closeEntry(agent, owned);
				this.ownerCleanups.delete(agent);
			}, `${this.options.label}.session`);
			this.ownerCleanups.set(agent, cleanup);
		}
		const controller = new AbortController();
		const entry = {
			controller,
			ready: Promise.resolve().then(() => {
				controller.signal.throwIfAborted();
				return this.options.open(agent, controller.signal);
			}).catch((error) => {
				this.entries.delete(agent);
				throw error;
			}),
			tail: Promise.resolve()
		};
		entry.ready.catch(() => {});
		this.entries.set(agent, entry);
		return entry;
	}
	closeEntry(agent, entry) {
		return entry.closing ??= Promise.resolve().then(async () => {
			entry.controller.abort(new BrowserSessionError(`${this.options.label}: Session browser is closing`, "BROWSER_CLOSED"));
			const resource = await entry.ready.catch(() => void 0);
			try {
				await resource?.close();
			} finally {
				await entry.tail;
			}
			this.entries.delete(agent);
		});
	}
};
//#endregion
export { BROWSER_SESSION_ERROR_CODES, BrowserSessionError, SessionResources };
