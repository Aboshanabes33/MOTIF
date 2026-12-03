import { existsSync, readFileSync, realpathSync } from "node:fs";
import { NodeClient, defaultStackParser, makeNodeTransport } from "@sentry/node";
import { PostHog } from "posthog-node";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import z from "@deepseek-ai/schemastery";
import { dshPath } from "@deepseek-ai/dsh-home-paths";
import { Remote, TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
import { mkdir, readFile, readdir, realpath, rename, rmdir, stat, unlink, writeFile } from "node:fs/promises";
import "@deepseek-ai/cordis";
import { lookup } from "node:dns";
import { isIP } from "node:net";
import { request } from "node:http";
import { request as request$1 } from "node:https";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { detectSignInState, hostSignInFacts } from "@deepseek-ai/dsh-llm-motif-relay/src/failure.ts";
//#region lib/types/error-monitoring.js
const OPERATIONS = new Set([
	"startup",
	"brand-read",
	"brand-create",
	"connection-probe",
	"relay-send",
	"media-render"
]);
const CODES = new Set([
	"failed",
	"timeout",
	"cancelled",
	"unavailable",
	"invalid"
]);
/** Rebuild from a closed schema. Do not try to scrub arbitrary unknown event fields. */
function safeErrorEvent(input) {
	if (!input || typeof input !== "object") return null;
	const row = input, tags = row.tags;
	if (!tags || !OPERATIONS.has(String(tags.operation)) || !CODES.has(String(tags.code))) return null;
	if (!["host", "renderer"].includes(String(tags.runtime)) || !["production", "development"].includes(String(tags.environment))) return null;
	const release = typeof row.release === "string" && /^\d+\.\d+\.\d+(?:[-+][a-zA-Z0-9.-]+)?$/.test(row.release) ? row.release : void 0;
	return {
		message: "MOTIF operation failed",
		level: "error",
		tags: {
			operation: tags.operation,
			code: tags.code,
			runtime: tags.runtime,
			environment: tags.environment
		},
		...release ? { release } : {}
	};
}
var MotifErrorMonitoring = class {
	sink;
	config;
	seen = /* @__PURE__ */ new WeakSet();
	closed = false;
	constructor(sink, config) {
		this.sink = sink;
		this.config = config;
	}
	get enabled() {
		return !this.closed && !!this.sink && !!this.config.dsn && this.config.enabled && this.config.environment === "production";
	}
	/** Stop accepting captures before SDK shutdown begins. */
	dispose() {
		this.closed = true;
	}
	/** Owner captures once. Forwarded errors must retain the same object locally or pass an explicit ownership flag. */
	capture(error, operation, code = "failed", owner = true) {
		if (!this.enabled || !owner || code === "cancelled") return;
		if (typeof error === "object" && error !== null) {
			if (this.seen.has(error)) return;
			this.seen.add(error);
		}
		const event = safeErrorEvent({
			tags: {
				operation,
				code,
				runtime: this.config.runtime,
				environment: this.config.environment
			},
			release: this.config.release
		});
		if (!event) return;
		try {
			this.sink?.captureEvent(event);
		} catch {}
	}
};
//#endregion
//#region lib/types/sentry.js
/** Isolated Host Sentry client. Does not install global handlers or replace local crash reporting. */
/** Construct only with explicit production configuration; never throw during Host startup. */
function createHostMonitoring(env, create = (options) => new NodeClient({
	...options,
	integrations: [],
	transport: makeNodeTransport,
	stackParser: defaultStackParser
})) {
	let client;
	const enabled = env.NODE_ENV === "production" && env.MOTIF_SENTRY_ENABLED === "true" && !!env.MOTIF_SENTRY_DSN;
	if (enabled) try {
		const dsn = new URL(env.MOTIF_SENTRY_DSN ?? "");
		if (dsn.protocol !== "https:" || !dsn.username || dsn.password || dsn.search || dsn.hash) throw new Error("Invalid DSN");
		client = create({
			dsn: dsn.href,
			environment: "production",
			defaultIntegrations: false,
			integrations: [],
			transport: makeNodeTransport,
			stackParser: defaultStackParser,
			maxBreadcrumbs: 0,
			attachStacktrace: false,
			dataCollection: {
				userInfo: false,
				cookies: false,
				httpHeaders: false,
				httpBodies: [],
				urlQueryParams: false,
				graphQL: {
					document: false,
					variables: false
				},
				genAI: {
					inputs: false,
					outputs: false
				},
				mcp: {
					inputs: false,
					outputs: false
				},
				databaseQueryData: false,
				queues: false,
				stackFrameVariables: false,
				frameContextLines: 0
			},
			tracesSampleRate: 0,
			sendClientReports: false,
			beforeSend: (event) => {
				const safe = safeErrorEvent(event);
				return safe ? {
					...safe,
					type: void 0
				} : null;
			},
			beforeSendTransaction: () => null,
			beforeSendLog: () => null,
			beforeSendMetric: () => null
		});
	} catch {
		client = void 0;
	}
	const monitoring = new MotifErrorMonitoring(client, {
		dsn: enabled ? "configured" : "",
		enabled,
		runtime: "host",
		environment: "production"
	});
	let closing;
	return {
		monitoring,
		close: () => {
			monitoring.dispose();
			return closing ??= (async () => {
				try {
					await client?.close(2e3);
				} catch {}
			})();
		}
	};
}
//#endregion
//#region lib/types/product-analytics.js
/** Privacy-first event boundary. Production SDK wiring is deliberately separate. */
const PRODUCT_EVENTS = {
	onboarding_completed: ["method"],
	mode_changed: ["mode"],
	brand_created: ["method"],
	workspace_opened: [],
	edit_requested: [],
	provider_selected: ["provider"],
	job_started: [],
	job_completed: ["durationBucket"],
	job_failed: ["code"]
};
const allowed = {
	method: [
		"manual",
		"website",
		"video",
		"skip",
		"setup"
	],
	mode: ["motif", "developer"],
	provider: ["claude-code", "codex"],
	durationBucket: [
		"under10s",
		"under1m",
		"under10m",
		"longer"
	],
	code: [
		"cancelled",
		"timeout",
		"unavailable",
		"invalid",
		"failed"
	]
};
/** Allowlist values, not a denylist that can miss a prompt or a secret under a new key. */
function productProperties(event, input) {
	const output = {};
	for (const key of PRODUCT_EVENTS[event]) {
		const value = input[key];
		if (typeof value === "string" && allowed[key]?.includes(value)) output[key] = value;
	}
	return output;
}
var MotifAnalytics = class {
	sink;
	policy;
	identity;
	revoked = false;
	constructor(sink, policy) {
		this.sink = sink;
		this.policy = policy;
	}
	setPolicy(policy) {
		this.policy = policy;
		if (!this.enabled) this.signOut();
	}
	get enabled() {
		return !this.revoked && !!this.sink && this.policy.configured && this.policy.consent && this.policy.environment === "production";
	}
	/** Transport must also gate queued work on current authentication. */
	get authenticated() {
		return this.enabled && this.identity !== void 0;
	}
	/** Only a backend-verified opaque account ID may enter this method; never email/name/token. */
	signIn(verifiedAccountId) {
		if (this.identity !== void 0 && this.identity !== verifiedAccountId) {
			this.signOut();
			return;
		}
		this.identity = void 0;
		if (!this.enabled || !/^account_[a-zA-Z0-9_-]{8,80}$/.test(verifiedAccountId)) return;
		try {
			this.sink?.identify({ distinctId: verifiedAccountId });
			this.identity = verifiedAccountId;
		} catch {
			this.identity = void 0;
		}
	}
	/** No queued pre-auth events and no identity survives sign-out. */
	signOut() {
		this.identity = void 0;
		this.revoked = true;
		try {
			this.sink?.revoke?.();
		} catch {}
	}
	track(event, properties = {}) {
		if (!this.enabled || !this.identity || !Object.hasOwn(PRODUCT_EVENTS, event)) return;
		try {
			this.sink?.capture({
				distinctId: this.identity,
				event: `motif_${event}`,
				properties: productProperties(event, properties)
			});
		} catch {}
	}
};
//#endregion
//#region lib/types/posthog.js
/** Host-only PostHog SDK adapter. No renderer SDK or automatic collection. */
/** One explicitly opted-in Host instance; a verified identity must still be supplied internally. */
function createHostAnalytics(env, create = (key, options) => new PostHog(key, options)) {
	let sink;
	let revoked = false;
	const current = {};
	const requests = new AbortController();
	const configured = env.MOTIF_ANALYTICS_CONSENT === "true" && env.NODE_ENV === "production" && env.MOTIF_POSTHOG_ENVIRONMENT === "production" && !!env.MOTIF_POSTHOG_KEY;
	if (configured && env.MOTIF_POSTHOG_KEY) try {
		const host = new URL(env.MOTIF_POSTHOG_HOST ?? "");
		if (!["https://us.i.posthog.com/", "https://eu.i.posthog.com/"].includes(host.href)) throw new Error("Invalid ingestion host");
		sink = create(env.MOTIF_POSTHOG_KEY, {
			host: host.origin,
			enableExceptionAutocapture: false,
			enableLocalEvaluation: false,
			fetch: async (url, options) => {
				if (revoked || !current.analytics?.authenticated) return {
					status: 200,
					text: async () => "",
					json: async () => ({})
				};
				if (new URL(url).origin !== host.origin) throw new Error("Analytics destination refused");
				return await fetch(url, {
					...options,
					redirect: "error",
					signal: options.signal ? AbortSignal.any([options.signal, requests.signal]) : requests.signal
				});
			},
			featureFlagsPollingInterval: null,
			disableGeoip: true,
			privacyMode: true,
			flushAt: 20,
			flushInterval: 3e4,
			maxQueueSize: 100,
			requestTimeout: 3e3,
			fetchRetryCount: 0,
			beforeSend: (event) => {
				if (typeof event.distinctId !== "string" || !/^account_[a-zA-Z0-9_-]{8,80}$/.test(event.distinctId)) return null;
				const name = event.event.replace(/^motif_/, "");
				if (event.event !== `motif_${name}` || !Object.hasOwn(PRODUCT_EVENTS, name)) return null;
				return {
					distinctId: event.distinctId,
					event: event.event,
					properties: {
						...productProperties(name, event.properties ?? {}),
						$geoip_disable: true
					}
				};
			}
		});
	} catch {
		sink = void 0;
	}
	const sdk = sink;
	const revoke = () => {
		revoked = true;
		requests.abort();
	};
	sink = sdk && {
		identify: (value) => sdk.identify(value),
		capture: (value) => sdk.capture(value),
		revoke
	};
	const analytics = new MotifAnalytics(sink, {
		environment: "production",
		consent: configured,
		configured: !!sink
	});
	current.analytics = analytics;
	const boundary = analytics;
	let closing;
	return {
		analytics: boundary,
		close: () => closing ??= (async () => {
			boundary.signOut();
			try {
				await sdk?.shutdown?.();
			} catch {}
		})()
	};
}
//#endregion
//#region lib/types/activity.js
/**
* Which AI the shell actually routes to: a per-backend fold of relay status
* events. This is observed fact, not a guess from sign-in state: an entry
* exists only after the relay really sent work to that backend and model.
*
* @module @deepseek-ai/dsh-motif-core/activity
*/
/**
* Fold one relay status event into the activity list: one row per backend,
* newest activity first.
* @param current - previous rows.
* @param event - observed relay status.
* @param at - ISO instant the event was observed.
* @returns the next rows.
*/
function reduceActivity(current, event, at) {
	const state = event.status === "started" || event.status === "working" ? "running" : event.status;
	return [{
		backend: event.backend,
		model: event.model,
		state,
		at
	}, ...current.filter((row) => row.backend !== event.backend)];
}
//#endregion
//#region lib/types/brand-schema.js
/** Invalid metadata is reported with its file path. It is never rewritten or deleted. */
var BrandSchemaError = class extends Error {
	file;
	name = "BrandSchemaError";
	constructor(file, message) {
		super(`${file}: ${message}. Original metadata was kept; restore a backup or repair this file`);
		this.file = file;
	}
};
const record = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
/** Pure migration: v0 had the same fields but no version marker. No disk writes. */
function migrateBrand(value, file) {
	if (!record(value)) throw new BrandSchemaError(file, "Brand metadata must be an object");
	if (value.version === void 0 || value.version === 0) return {
		...value,
		version: 1
	};
	if (value.version !== 1) throw new BrandSchemaError(file, "Unsupported Brand version; open with a compatible MOTIF release");
	return { ...value };
}
/** Runtime boundary for every value that will reach the renderer or sorting. */
function parseStoredBrand(value, file) {
	const row = migrateBrand(value, file);
	const fail = (message) => {
		throw new BrandSchemaError(file, message);
	};
	const text = (value, field, max = 256) => {
		if (typeof value !== "string" || !value.trim() || value.length > max || /[\u0000-\u001f]/.test(value)) return fail(`Invalid ${field}`);
		return value;
	};
	text(row.name, "name");
	if (row.id !== void 0 && !/^[\p{L}\p{N}][\p{L}\p{N}_-]{0,127}$/u.test(text(row.id, "ID", 128))) fail("Invalid ID");
	if (row.workspaceId !== void 0) text(row.workspaceId, "workspace ID", 256);
	if (!record(row.identity)) fail("Invalid identity");
	const identity = row.identity;
	for (const key of [
		"primary",
		"accent",
		"light",
		"dark"
	]) if (!/^#[0-9a-f]{6}$/i.test(text(identity[key], `${key} colour`))) fail(`Invalid ${key} colour`);
	for (const key of [
		"latinFont",
		"arabicFont",
		"motion",
		"caption"
	]) text(identity[key], key);
	if (typeof row.updatedAt !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(row.updatedAt) || !Number.isFinite(Date.parse(row.updatedAt))) fail("Invalid update date");
	const day = row.updatedAt.slice(0, 10);
	if ((/* @__PURE__ */ new Date(`${day}T00:00:00Z`)).toISOString().slice(0, 10) !== day) fail("Invalid calendar date");
	const updatedAt = new Date(row.updatedAt).toISOString();
	if (row.logo !== void 0 && (typeof row.logo !== "string" || row.logo.length > 3e6 || !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(row.logo))) fail("Invalid logo");
	if (row.logoFile !== void 0 && (typeof row.logoFile !== "string" || !/^assets\/logo\.(?:png|jpg|webp)$/.test(row.logoFile))) fail("Invalid logo asset path");
	if (row.videoCount !== void 0 && (!Number.isInteger(row.videoCount) || row.videoCount < 0)) fail("Invalid video count");
	return {
		version: 1,
		name: row.name,
		identity,
		...row.logo === void 0 ? {} : { logo: row.logo },
		...row.logoFile === void 0 ? {} : { logoFile: row.logoFile },
		updatedAt
	};
}
/** Reject unsupported, truncated, or MIME-spoofed headers before persistence. */
function validateLogoBytes(bytes, mime) {
	if (bytes.length === 0 || bytes.length > 2097152) throw new Error("Logo must be between 1 byte and 2 MiB");
	const ascii = (start, text) => [...text].every((c, i) => bytes[start + i] === c.charCodeAt(0));
	const png = bytes.length >= 33 && [
		137,
		80,
		78,
		71,
		13,
		10,
		26,
		10
	].every((v, i) => bytes[i] === v) && ascii(12, "IHDR");
	const jpeg = bytes.length >= 4 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 && bytes.at(-2) === 255 && bytes.at(-1) === 217;
	const webp = bytes.length >= 20 && ascii(0, "RIFF") && ascii(8, "WEBP") && (ascii(12, "VP8 ") || ascii(12, "VP8L") || ascii(12, "VP8X"));
	if (mime === "image/png" && png || mime === "image/jpeg" && jpeg || mime === "image/webp" && webp) return mime;
	throw new Error("Logo must be a valid PNG, JPEG, or WebP matching its file type. SVG is not supported");
}
/** Strict, bounded base64 decoding; Buffer's permissive decoder is not validation. */
function decodeLogo(dataUrl) {
	if (typeof dataUrl !== "string" || dataUrl.length > 64 + 4 * Math.ceil(2097152 / 3)) throw new Error("Logo exceeds the 2 MiB limit");
	const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
	if (match === null) throw new Error("Logo must be a PNG, JPEG, or WebP base64 data URL");
	const [, declared = "", data = ""] = match;
	if (data.length % 4 !== 0) throw new Error("Logo must be a PNG, JPEG, or WebP base64 data URL");
	const bytes = Buffer.from(data, "base64");
	if (bytes.toString("base64") !== data) throw new Error("Logo contains malformed base64");
	const mime = validateLogoBytes(bytes, declared);
	return {
		bytes,
		mime,
		extension: mime === "image/jpeg" ? "jpg" : mime.slice(6)
	};
}
//#endregion
//#region lib/types/brand-store.js
/**
* Brand folders on disk: the one durable record the relay reads and the shell
* edits. A Brand is a folder with `brand.json` (the shell's copy),
* `brand.md` (the agent-facing definition), `assets/`, and `timeline/`.
*
* @module @deepseek-ai/dsh-motif-core/brand-store
*/
/** Raised when a Brand form or folder cannot be accepted. */
var MotifBrandError = class extends Error {
	name = "MotifBrandError";
};
/** Raised when a Brand folder's stored metadata cannot be understood. */
var MotifBrandCorruptError = class extends MotifBrandError {
	name = "MotifBrandCorruptError";
	/** Machine-readable reason, safe for the UI to branch on. */
	code = "BRAND_CORRUPT";
	/** Brand folder whose `brand.json` failed to parse or validate. */
	brandPath;
	constructor(brandPath, reason) {
		super(`Brand at ${brandPath} has unreadable metadata: ${reason}`);
		this.brandPath = brandPath;
	}
};
/** True when an fs failure means "not there" rather than "broken". */
function isMissingError(error) {
	if (typeof error !== "object" || error === null || !("code" in error)) return false;
	const code = error.code;
	return code === "ENOENT" || code === "ENOTDIR";
}
const IDENTITY_FALLBACK = {
	primary: "#0F5C4B",
	accent: "#E8C57C",
	light: "#F7F4EC",
	dark: "#141414",
	latinFont: "Space Grotesk",
	arabicFont: "IBM Plex Sans Arabic",
	motion: "soft",
	caption: "word"
};
/**
* Turn a display name into a folder slug.
*
* Unicode letters and numbers are preserved, so Arabic (and any other
* non-ASCII) names keep their identity instead of collapsing into one shared
* fallback: two distinct Arabic names produce two distinct folders. The name
* is NFKC-normalized first, which folds compatibility spellings (and NFC/NFD
* variants of the same text) into one slug; every run of anything that is
* not a letter or number - punctuation, symbols, emoji, path separators, and
* control characters - becomes a single dash, so a slug can never escape its
* directory or carry invisible characters.
* @param name - user-facing name.
* @returns lowercase slug of at most 48 code points, never empty.
*/
function slugify(name) {
	const slug = [...name.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "")].slice(0, 48).join("").replace(/-+$/g, "");
	return slug === "" ? "brand" : slug;
}
/**
* Render the agent-facing definition. This is the file the relay reads.
* @param name - Brand name.
* @param identity - saved identity.
* @returns Markdown with one fact per line.
*/
function brandMarkdown(name, identity) {
	return [
		`# ${name}`,
		"",
		`Primary colour: ${identity.primary}`,
		`Accent colour: ${identity.accent}`,
		`Light surface: ${identity.light}`,
		`Dark surface: ${identity.dark}`,
		`Latin font: ${identity.latinFont}`,
		`Arabic font: ${identity.arabicFont}`,
		`Motion style: ${identity.motion}`,
		`Caption look: ${identity.caption}`,
		"",
		"Apply this identity to every edit in this folder.",
		""
	].join("\n");
}
/**
* Normalize an identity from a form, rejecting unusable colours and blank fonts.
* @param identity - submitted identity.
* @returns the normalized identity.
* @throws {MotifBrandError} when a required value is missing or malformed.
*/
function normalizeIdentity(identity) {
	const colour = (field, value) => {
		if (!/^#[0-9a-fA-F]{6}$/.test(value)) throw new MotifBrandError(`${field} must be a #rrggbb colour`);
		return value.toUpperCase();
	};
	const text = (field, value) => {
		const trimmed = value.trim();
		if (trimmed === "") throw new MotifBrandError(`${field} is required`);
		return trimmed;
	};
	return {
		primary: colour("Primary colour", identity.primary),
		accent: colour("Accent colour", identity.accent),
		light: colour("Light surface", identity.light),
		dark: colour("Dark surface", identity.dark),
		latinFont: text("Latin font", identity.latinFont),
		arabicFont: text("Arabic font", identity.arabicFont),
		motion: text("Motion style", identity.motion),
		caption: text("Caption look", identity.caption)
	};
}
/**
* Create a Brand folder and its definition.
* @param root - directory holding every Brand folder.
* @param request - validated form payload.
* @returns the stored Brand view.
* @throws {MotifBrandError} on an empty name, an existing folder, or a bad logo.
*/
/** Monotonic suffix keeping one process's temporary files distinct. */
let temporaryCounter = 0;
/**
* Write one file beside its final name, then rename it into place, so a
* reader never meets a half-written file and a failed write leaves no final
* name behind.
* @param path - final file path.
* @param contents - bytes to persist.
*/
async function writeFileAtomic(path, contents) {
	const temporary = `${path}.tmp-${process.pid}-${temporaryCounter += 1}`;
	try {
		await writeFile(temporary, contents);
		await rename(temporary, path);
	} catch (reason) {
		await unlink(temporary).catch(() => {});
		throw reason;
	}
}
/**
* Create a Brand folder and its definition.
*
* The folder is claimed with one exclusive `mkdir`: two concurrent requests
* for the same name resolve deterministically — the first succeeds, every
* other fails with EEXIST and overwrites nothing. Files appear through
* temporary writes renamed into place, and any failure removes only what this
* operation created.
* @param root - directory holding every Brand folder.
* @param request - validated form payload.
* @returns the stored Brand view.
* @throws {MotifBrandError} on an empty name, an existing folder, or a bad logo.
*/
async function createBrand(root, request) {
	const name = request.name.trim();
	if (name === "") throw new MotifBrandError("Brand name is required");
	const id = slugify(name);
	const path = join(root, id);
	const identity = normalizeIdentity(request.identity ?? IDENTITY_FALLBACK);
	const decoded = request.logo === void 0 || request.logo === "" ? void 0 : decodeLogo(request.logo);
	await mkdir(root, { recursive: true });
	try {
		await mkdir(path);
	} catch (reason) {
		if (reason.code === "EEXIST") throw new MotifBrandError(`A Brand folder named “${id}” already exists`);
		throw reason;
	}
	const files = [];
	const directories = [join(path, "assets"), join(path, "timeline")];
	try {
		for (const directory of directories) await mkdir(directory);
		let logo;
		if (decoded !== void 0) {
			const target = join(path, "assets", `logo.${decoded.extension}`);
			await writeFileAtomic(target, decoded.bytes);
			files.push(target);
			logo = request.logo;
		}
		const updatedAt = (/* @__PURE__ */ new Date()).toISOString();
		const stored = {
			version: 1,
			name,
			identity,
			...logo === void 0 ? {} : { logo },
			updatedAt
		};
		const metadata = join(path, "brand.json");
		await writeFileAtomic(metadata, `${JSON.stringify(stored, null, 2)}\n`);
		files.push(metadata);
		const definition = join(path, "brand.md");
		await writeFileAtomic(definition, brandMarkdown(name, identity));
		files.push(definition);
		return {
			id,
			name,
			path,
			identity,
			...logo === void 0 ? {} : { logo },
			updatedAt,
			videoCount: 0
		};
	} catch (reason) {
		for (const file of files) await unlink(file).catch(() => {});
		for (const directory of [...directories].reverse()) await rmdir(directory).catch(() => {});
		await rmdir(path).catch(() => {});
		throw reason;
	}
}
/**
* Remove a Brand folder only while it still holds exactly the Brand this
* operation wrote: the stored metadata must parse and match the name and
* creation instant of the folder the caller just created. Any mismatch -
* foreign, replaced, or unreadable content - keeps the folder, so a rollback
* can never delete pre-existing user data.
* @param brand - the Brand view returned by {@link createBrand}.
* @returns whether the folder was removed.
*/
async function removeCreatedBrand(brand) {
	let stored;
	try {
		stored = JSON.parse(await readFile(join(brand.path, "brand.json"), "utf8"));
	} catch {
		return false;
	}
	if (stored?.version !== 1 || stored.name !== brand.name || stored.updatedAt !== brand.updatedAt) return false;
	try {
		if ((await readdir(brand.path)).some((name) => ![
			"brand.json",
			"brand.md",
			"assets",
			"timeline"
		].includes(name))) return false;
		if ((await readdir(join(brand.path, "timeline"))).length !== 0) return false;
		const assets = await readdir(join(brand.path, "assets"));
		const decoded = brand.logo ? decodeLogo(brand.logo) : void 0;
		const expectedLogo = decoded ? `logo.${decoded.extension}` : void 0;
		if (assets.some((name) => name !== expectedLogo) || assets.length !== (expectedLogo ? 1 : 0)) return false;
		if (await readFile(join(brand.path, "brand.md"), "utf8") !== brandMarkdown(brand.name, brand.identity)) return false;
		if (decoded !== void 0 && expectedLogo !== void 0 && !(await readFile(join(brand.path, "assets", expectedLogo))).equals(decoded.bytes)) return false;
		if (expectedLogo) await unlink(join(brand.path, "assets", expectedLogo));
		await rmdir(join(brand.path, "assets"));
		await rmdir(join(brand.path, "timeline"));
		await unlink(join(brand.path, "brand.md"));
		await unlink(join(brand.path, "brand.json"));
		await rmdir(brand.path);
		return true;
	} catch {
		return false;
	}
}
/** Video containers Motif can ingest as a Source Video or write as an edit result. */
const VIDEO_EXTENSIONS = new Set([
	".mp4",
	".mov",
	".webm",
	".mkv",
	".m4v"
]);
/**
* True when a file name is a video asset Motif can work with.
* Captions (.srt/.vtt), images, Markdown, and JSON are not videos.
* @param name - bare file name.
*/
function isVideoAsset(name) {
	const lower = name.toLowerCase();
	const dot = lower.lastIndexOf(".");
	return dot > 0 && VIDEO_EXTENSIONS.has(lower.slice(dot));
}
/**
* Count actual video assets anywhere in the Brand folder. The timeline
* directory holds the Markdown/JSON edit log, not footage, so its entries
* only count when they are video files.
*/
async function countVideos(path) {
	let count = 0;
	const walk = async (dir) => {
		const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
		for (const entry of entries) {
			if (entry.name.startsWith(".")) continue;
			if (entry.isDirectory()) await walk(join(dir, entry.name));
			else if (entry.isFile() && isVideoAsset(entry.name)) count += 1;
		}
	};
	await walk(path);
	return count;
}
/**
* Read one existing Brand folder.
* @param path - absolute folder.
* @param workspaceId - Workspace registered over the same folder, when known.
* @returns the Brand view, or undefined when the folder has no `brand.json`.
*/
async function readBrand(path, workspaceId) {
	const metadataPath = join(path, "brand.json");
	const raw = await readFile(metadataPath, "utf8").catch((error) => {
		if (isMissingError(error)) return void 0;
		throw error;
	});
	if (raw === void 0) return void 0;
	let value;
	try {
		value = JSON.parse(raw);
	} catch {
		throw new BrandSchemaError(metadataPath, "Brand metadata is not valid JSON");
	}
	const stored = parseStoredBrand(value, metadataPath);
	const identity = {
		...IDENTITY_FALLBACK,
		...stored.identity
	};
	let logo;
	if (stored.logoFile !== void 0) {
		if (!/^assets\/logo\.(png|jpg|webp)$/.test(stored.logoFile)) throw new MotifBrandError("Invalid logo asset path");
		const rootPath = await realpath(path);
		const logoPath = await realpath(join(path, stored.logoFile));
		const inside = relative(rootPath, logoPath);
		if (inside === ".." || inside.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`) || isAbsolute(inside)) throw new MotifBrandError("Logo asset points outside its Brand");
		const file = await import("node:fs/promises").then((fs) => fs.open(logoPath, "r"));
		try {
			if ((await file.stat()).size > 2097152) throw new MotifBrandError("Logo exceeds the 2 MiB limit");
			const bounded = Buffer.alloc(2097153);
			const { bytesRead } = await file.read(bounded, 0, bounded.length, 0);
			const bytes = bounded.subarray(0, bytesRead);
			const extension = stored.logoFile.split(".").at(-1);
			logo = `data:image/${extension === "jpg" ? "jpeg" : extension};base64,${bytes.toString("base64")}`;
			decodeLogo(logo);
		} finally {
			await file.close();
		}
	} else if (stored.logo !== void 0) {
		decodeLogo(stored.logo);
		logo = stored.logo;
	}
	return {
		id: path.split(/[\\/]/).filter(Boolean).at(-1) ?? slugify(stored.name),
		...workspaceId === void 0 ? {} : { workspaceId },
		name: stored.name,
		path,
		identity,
		...logo === void 0 ? {} : { logo },
		updatedAt: stored.updatedAt ?? (/* @__PURE__ */ new Date(0)).toISOString(),
		videoCount: await countVideos(path)
	};
}
/**
* List every Brand folder under one root, keeping the failures visible.
* A missing root is an empty list; an unreadable root throws. A folder whose
* `brand.json` is corrupt or unreadable lands in `problems` so the caller can
* say so instead of silently showing nothing.
* @param root - directory holding Brand folders.
* @param workspaceIdOf - maps a folder path to its registered Workspace id.
* @returns Brands, most recently edited first, plus per-folder problems.
*/
async function listBrandsDetailed(root, workspaceIdOf) {
	const entries = await readdir(root, { withFileTypes: true }).catch((error) => {
		if (isMissingError(error)) return [];
		throw error;
	});
	const brands = [];
	const problems = [];
	for (const entry of entries) {
		if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
		const path = join(root, entry.name);
		try {
			const brand = await readBrand(path, workspaceIdOf(path));
			if (brand !== void 0) brands.push(brand);
		} catch (error) {
			problems.push({
				path,
				kind: error instanceof MotifBrandCorruptError || error instanceof BrandSchemaError ? "corrupt" : "unreadable",
				message: error instanceof Error ? error.message : String(error)
			});
		}
	}
	brands.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
	return {
		brands,
		problems
	};
}
/**
* List every readable Brand folder under one root.
* @param root - directory holding Brand folders.
* @param workspaceIdOf - maps a folder path to its registered Workspace id.
* @returns Brands, most recently edited first.
*/
async function listBrands(root, workspaceIdOf) {
	return (await listBrandsDetailed(root, workspaceIdOf)).brands;
}
/**
* List one Brand's timeline files, most recently modified first.
* @param root - directory holding every Brand folder.
* @param brandId - Brand folder slug; anything outside the slug alphabet is rejected.
* @returns the timeline entries, empty when the Brand has no timeline folder yet.
* @throws {MotifBrandError} when the id is not a folder slug.
*/
async function listTimeline(root, brandId) {
	if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(brandId)) throw new MotifBrandError("Unknown Brand folder");
	const dir = join(root, brandId, "timeline");
	const base = await realpath(root);
	let canonical;
	try {
		canonical = await realpath(dir);
	} catch (reason) {
		if (reason.code === "ENOENT") return [];
		throw reason;
	}
	const inside = relative(base, canonical);
	if (inside === ".." || inside.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`) || isAbsolute(inside)) throw new MotifBrandError("Timeline is outside its Brand root");
	const files = (await readdir(canonical, { withFileTypes: true })).filter((entry) => entry.isFile() && !entry.name.startsWith("."));
	return (await Promise.all(files.map(async (entry) => {
		const info = await stat(join(dir, entry.name));
		return {
			name: entry.name,
			bytes: info.size,
			updatedAt: info.mtime.toISOString()
		};
	}))).sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}
//#endregion
//#region lib/types/create-brand-workspace.js
/**
* Transactional Brand setup: the folder and its Workspace registration
* succeed together or the folder this operation created is rolled back.
* A rollback only ever removes what this operation created - never a
* pre-existing folder - and a registration that reached the registry is
* unregistered again.
*
* @module @deepseek-ai/dsh-motif-core/create-brand-workspace
*/
/** Display message from one thrown value. */
function messageOf(reason) {
	return reason instanceof Error ? reason.message : String(reason);
}
/**
* Create a Brand folder and register it as a Workspace, transactionally.
*
* When registration or titling fails, the registration (when one happened)
* is removed again and the newly created folder is rolled back. The folder
* is kept - and the error says where - when anything about it no longer
* matches what this operation wrote.
* @param root - directory holding every Brand folder.
* @param request - validated form payload.
* @param registry - Workspace registration seam.
* @returns the saved Brand and its Workspace id.
* @throws {MotifBrandError} with an accurate outcome when setup fails.
*/
async function createBrandWithWorkspace(root, request, registry) {
	const brand = await createBrand(root, request);
	let workspaceId;
	try {
		const workspace = await registry.create(brand.path);
		workspaceId = workspace.id;
		await workspace.setTitle(brand.name);
		return {
			brand: {
				...brand,
				workspaceId
			},
			workspaceId
		};
	} catch (reason) {
		const removed = (workspaceId === void 0 || await registry.delete(workspaceId).catch(() => false)) && await removeCreatedBrand(brand);
		const detail = messageOf(reason);
		throw new MotifBrandError(removed ? `The Brand could not be set up as a workspace, so the new folder was removed: ${detail}` : `The Brand could not be set up as a workspace; its folder was kept at ${brand.path}: ${detail}`);
	}
}
//#endregion
//#region ../../util/brand/src/index.ts
/**
* Apply a compile-time string brand without changing the value.
* @param value - string admitted by the domain that owns the target brand.
* @returns the same string with the requested compile-time brand.
*/
function brandString(value) {
	return value;
}
//#endregion
//#region ../../credentials/credentials/src/api-key.ts
/**
* The one definition of a well-formed API key, shared by every consumer that
* puts a resolved key in an HTTP header. A consumer words its own diagnostic
* for a key that is not.
* @module @deepseek-ai/dsh-credentials/api-key
*/
/**
* Characters an HTTP header value carries verbatim and every known provider
* key uses: printable ASCII, space excluded. A key outside this set cannot
* reach any provider — `fetch` refuses to build the header — so this is a
* transport invariant rather than one provider's policy. Latin-1 is excluded
* deliberately: a header could carry it, but no provider issues it, and
* admitting it trades a local explained refusal for an opaque 401.
*/
const LEGAL_API_KEY = /^[\x21-\x7E]+$/;
/**
* Judge one *supplied* API key, trimming surrounding whitespace first.
*
* Trimming is silent because a padded key has one unambiguous reading; every
* other defect is reported. Absence is a configuration state this function
* never sees — a profile naming no credential authenticates through the
* provider's own ambient discovery or OAuth — so callers decide whether a
* value was supplied before asking.
* @param raw - the key exactly as configured, stored, or typed.
* @returns the trimmed key, or why it cannot be used.
*/
function normalizeApiKey(raw) {
	const value = raw.trim();
	if (value.length === 0) return {
		ok: false,
		reason: "empty"
	};
	if (!LEGAL_API_KEY.test(value)) return {
		ok: false,
		reason: "illegalCharacters"
	};
	return {
		ok: true,
		value
	};
}
//#endregion
//#region ../../credentials/credentials/src/index.ts
/** Both halves of a {@link CredentialKey}; the `/` between them is what keeps it out of {@link REF_PATTERN}. */
const KEY_SEGMENT_PATTERN = /^[a-z][a-z0-9-]*$/;
/**
* Brand a scope and an id as a {@link CredentialKey}.
* @param scope - the owning plugin's registered name, such as `llm-pi-ai`.
* @param id - that plugin's own addressing unit, such as a provider route key.
* @returns the branded key.
* @throws TypeError when either segment is not a lowercase hyphenated identifier.
*/
function credentialKey(scope, id) {
	for (const segment of [scope, id]) if (!KEY_SEGMENT_PATTERN.test(segment)) throw new TypeError(`credential key segment "${segment}" must match ${String(KEY_SEGMENT_PATTERN)}`);
	return brandString(`${scope}/${id}`);
}
/**
* Brand a stored `<scope>/<id>` string as a {@link CredentialKey}. This is the
* read half of {@link credentialKey}, for a provider admitting keys off disk.
* @param value - candidate key in its joined form.
* @returns the branded key.
* @throws TypeError when the value is not exactly two valid segments.
*/
function parseCredentialKey(value) {
	const segments = value.split("/");
	const [scope, id] = segments;
	if (segments.length !== 2 || scope === void 0 || id === void 0) throw new TypeError(`credential key "${value}" must be "<scope>/<id>"`);
	return credentialKey(scope, id);
}
//#endregion
//#region lib/types/public-page.js
/** Public-network-only, bounded HTTP fetch. DNS is checked on the actual socket lookup. */
/** Conservative public address allow rule, including IPv4-mapped IPv6. */
function isPublicAddress(address) {
	const value = address.toLowerCase();
	if (value.includes(":")) return /^[23][0-9a-f]{0,3}:/.test(value) && !value.startsWith("2001:db8:") && !value.startsWith("2001:0:") && !value.startsWith("2002:");
	if (isIP(value) !== 4) return false;
	const [a, b] = value.split(".").map(Number);
	return a !== 0 && a !== 10 && a !== 127 && a !== 169 && a !== 172 && a !== 192 && a !== 198 && a < 224 && !(a === 100 && b >= 64 && b <= 127);
}
async function fetchPublicPage(input, signal) {
	let url = input;
	for (let redirects = 0; redirects <= 4; redirects++) {
		if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("Only public HTTP(S) URLs without credentials are supported");
		const literal = url.hostname.replace(/^\[|\]$/g, "");
		if (isIP(literal) && !isPublicAddress(literal)) throw new Error("Private network addresses are not supported");
		const answer = await new Promise((resolve, reject) => {
			const req = (url.protocol === "https:" ? request$1 : request)(url, {
				signal,
				headers: {
					accept: "text/html,application/xhtml+xml",
					"accept-encoding": "identity"
				},
				lookup: (hostname, options, callback) => {
					lookup(hostname, { all: true }, (error, addresses) => {
						if (error) {
							callback(error, "", 4);
							return;
						}
						if (!addresses.length || addresses.some((row) => !isPublicAddress(row.address))) {
							callback(/* @__PURE__ */ new Error("Private network addresses are not supported"), "", 4);
							return;
						}
						const first = addresses.at(0);
						if (first === void 0) {
							callback(/* @__PURE__ */ new Error("Private network addresses are not supported"), "", 4);
							return;
						}
						if (options.all) callback(null, addresses);
						else callback(null, first.address, first.family);
					});
				}
			}, (res) => {
				const status = res.statusCode ?? 0, headers = {};
				for (const [key, value] of Object.entries(res.headers)) if (value !== void 0) headers[key] = Array.isArray(value) ? value.join(",") : value;
				if (status >= 300 && status < 400) {
					res.resume();
					resolve({
						status,
						headers,
						body: Buffer.alloc(0)
					});
					return;
				}
				if (Number(headers["content-length"]) > 512e3) {
					res.destroy();
					reject(/* @__PURE__ */ new Error("Page is too large"));
					return;
				}
				const chunks = [];
				let size = 0;
				res.on("data", (chunk) => {
					size += chunk.length;
					if (size > 512e3) {
						res.destroy(/* @__PURE__ */ new Error("Page is too large"));
						return;
					}
					chunks.push(chunk);
				});
				res.on("end", () => resolve({
					status,
					headers,
					body: Buffer.concat(chunks)
				}));
				res.on("error", reject);
			});
			req.on("error", reject);
			req.end();
		});
		if (answer.status >= 300 && answer.status < 400) {
			if (!answer.headers.location) throw new Error("Redirect has no destination");
			url = new URL(answer.headers.location, url);
			continue;
		}
		return new Response(new Uint8Array(answer.body), {
			status: answer.status,
			headers: answer.headers
		});
	}
	throw new Error("Too many redirects");
}
//#endregion
//#region lib/types/website-analysis.js
/**
* Website-to-Brand suggestion: fetch one public page and read the identity it
* already declares (theme colour, inline palette, web fonts). The suggestion
* always lands in the Brand form for the user to review; nothing is created
* automatically.
*
* @module @deepseek-ai/dsh-motif-core/website-analysis
*/
/** Fallbacks identical to the Brand form defaults. */
const FALLBACK = {
	primary: "#0F5C4B",
	accent: "#E8C57C",
	light: "#F7F4EC",
	dark: "#141414",
	latinFont: "Space Grotesk",
	arabicFont: "IBM Plex Sans Arabic",
	motion: "soft",
	caption: "word"
};
/** Fetch deadline for one analysis. */
const TIMEOUT_MS = 1e4;
/** HTML bytes considered; the identity lives in the head and early styles. */
const MAX_HTML_CHARS = 512e3;
/** Declared response sizes above this are refused before reading. */
const MAX_CONTENT_LENGTH = 4e6;
/** Parse and validate one user-entered website URL. */
function parseWebsiteUrl(raw) {
	let url;
	try {
		url = new URL(raw.trim());
	} catch {
		throw new MotifBrandError("Enter a full web address, like https://example.com");
	}
	if (url.protocol !== "https:" && url.protocol !== "http:") throw new MotifBrandError("Only http and https addresses can be analyzed");
	if (url.username !== "" || url.password !== "") throw new MotifBrandError("Addresses with embedded credentials are not accepted");
	return url;
}
/** Decode the small entity set a title or style attribute realistically carries. */
function decodeEntities(text) {
	return text.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;|&apos;/g, "'").trim();
}
/** Read the document title, when present and usable. */
function extractTitle(html) {
	const match = /<title[^>]*>([^<]{1,200})<\/title>/i.exec(html);
	if (match === null) return void 0;
	const title = decodeEntities(match[1] ?? "");
	return title === "" ? void 0 : title;
}
/** Read the meta theme-color, whichever attribute order the page uses. */
function extractThemeColor(html) {
	for (const pattern of [/<meta[^>]+name=["']theme-color["'][^>]+content=["'](#[0-9a-f]{6})["'][^>]*>/i, /<meta[^>]+content=["'](#[0-9a-f]{6})["'][^>]+name=["']theme-color["'][^>]*>/i]) {
		const match = pattern.exec(html);
		if (match !== null) return (match[1] ?? "").toUpperCase();
	}
}
/** True when a hex colour is an unsaturated gray, white, or black. */
function isNeutral(hex) {
	const r = parseInt(hex.slice(1, 3), 16);
	const g = parseInt(hex.slice(3, 5), 16);
	const b = parseInt(hex.slice(5, 7), 16);
	return Math.max(r, g, b) - Math.min(r, g, b) < 18;
}
/** Rank saturated #rrggbb colours by frequency, most frequent first. */
function rankColors(html) {
	const counts = /* @__PURE__ */ new Map();
	for (const match of html.matchAll(/#[0-9a-fA-F]{6}\b/g)) {
		const hex = match[0].toUpperCase();
		if (isNeutral(hex)) continue;
		counts.set(hex, (counts.get(hex) ?? 0) + 1);
	}
	return [...counts.entries()].sort((left, right) => right[1] - left[1]).map(([hex]) => hex);
}
/** Generic CSS font keywords that say nothing about a Brand. */
const GENERIC_FONTS = new Set([
	"sans-serif",
	"serif",
	"monospace",
	"system-ui",
	"ui-sans-serif",
	"ui-serif",
	"inherit",
	"initial",
	"unset",
	"auto",
	"-apple-system",
	"blinkmacsystemfont",
	"cursive",
	"fantasy",
	"emoji",
	"math",
	"fangsong"
]);
/** Clean one font-family list down to its first concrete family name. */
function firstConcreteFont(list) {
	for (const candidate of list.split(",")) {
		const name = candidate.trim().replace(/^["']|["']$/g, "");
		if (name !== "" && !GENERIC_FONTS.has(name.toLowerCase())) return name;
	}
}
/** Collect web font names from font-family declarations and Google Fonts links. */
function extractFonts(html) {
	const fonts = [];
	const push = (name) => {
		if (name !== void 0 && !fonts.includes(name)) fonts.push(name);
	};
	for (const match of html.matchAll(/fonts\.googleapis\.com\/css2?\?[^"'>]*?family=([^&"'>]+)/gi)) push(firstConcreteFont(decodeURIComponent(match[1] ?? "").replace(/\+/g, " ").split(":")[0] ?? ""));
	for (const match of html.matchAll(/font-family\s*:\s*([^;}"']+)/gi)) push(firstConcreteFont(match[1] ?? ""));
	return fonts;
}
/**
* Analyze one public web page into a Brand identity suggestion.
* @param raw - user-entered address.
* @param internals - test seams.
* @returns the suggested name and identity, plus the final page URL.
* @throws {MotifBrandError} on an unusable address, unreachable page, or non-HTML answer.
*/
async function analyzeWebsite(raw, internals = {}) {
	const url = parseWebsiteUrl(raw);
	const fetcher = internals.fetch ?? (async (url, init) => {
		return await fetchPublicPage(url, init?.signal ?? AbortSignal.timeout(TIMEOUT_MS));
	});
	let response;
	try {
		response = await fetcher(url, {
			headers: { accept: "text/html,application/xhtml+xml" },
			redirect: "follow",
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
	} catch (reason) {
		throw new MotifBrandError(`The website could not be reached (${reason instanceof Error ? reason.message : String(reason)})`);
	}
	if (!response.ok) throw new MotifBrandError(`The website answered ${response.status}`);
	if (!(response.headers.get("content-type") ?? "").toLowerCase().includes("text/html")) throw new MotifBrandError("That address did not answer with a web page");
	if (Number(response.headers.get("content-length") ?? "0") > MAX_CONTENT_LENGTH) throw new MotifBrandError("The page is too large to analyze");
	const reader = response.body?.getReader();
	const decoder = new TextDecoder();
	let html = "", bytes = 0;
	if (reader) try {
		while (true) {
			const part = await reader.read();
			if (part.done) break;
			bytes += part.value.byteLength;
			if (bytes > MAX_HTML_CHARS) throw new MotifBrandError("The page is too large to analyze");
			html += decoder.decode(part.value, { stream: true });
		}
		html += decoder.decode();
	} finally {
		await reader.cancel();
	}
	const theme = extractThemeColor(html);
	const ranked = rankColors(html);
	const primary = theme ?? ranked[0] ?? FALLBACK.primary;
	const accent = (theme === void 0 ? ranked[1] : ranked.find((hex) => hex !== primary)) ?? FALLBACK.accent;
	const fonts = extractFonts(html);
	const identity = {
		primary,
		accent,
		light: FALLBACK.light,
		dark: FALLBACK.dark,
		latinFont: fonts[0] ?? FALLBACK.latinFont,
		arabicFont: FALLBACK.arabicFont,
		motion: FALLBACK.motion,
		caption: FALLBACK.caption
	};
	const name = extractTitle(html);
	return {
		...name === void 0 ? {} : { name },
		identity,
		source: response.url === "" ? url.toString() : response.url
	};
}
//#endregion
//#region lib/types/credentials.js
/**
* Provider API-key credentials for the no-subscription path. Keys are
* validated, verified with one real provider request, and kept in the Host
* credential seam — never in the renderer, localStorage, or Brand files.
*
* @module @deepseek-ai/dsh-motif-core/credentials
*/
/** Every provider a user can authenticate with an API key instead of a subscription. */
const MOTIF_API_PROVIDERS = ["anthropic", "openai"];
/** Supported providers and how each one is verified. */
const API_PROVIDERS = {
	anthropic: {
		backend: "claude-code",
		env: "ANTHROPIC_API_KEY",
		label: "Anthropic",
		endpoint: "https://api.anthropic.com/v1/models",
		headers: (key) => ({
			"x-api-key": key,
			"anthropic-version": "2023-06-01"
		})
	},
	openai: {
		backend: "codex",
		env: "OPENAI_API_KEY",
		label: "OpenAI",
		endpoint: "https://api.openai.com/v1/models",
		headers: (key) => ({ authorization: `Bearer ${key}` })
	}
};
/** Record key addressing one provider's key inside Motif's scope. */
function credentialRecordKey(provider) {
	return `motif/${provider}`;
}
/** Judge one supplied key, trimming first; the detail is safe to show beside the card. */
function validateApiKey(raw) {
	const check = normalizeApiKey(raw);
	if (!check.ok) return {
		ok: false,
		detail: check.reason === "empty" ? "Enter an API key." : "An API key carries printable ASCII characters only; this one does not."
	};
	return {
		ok: true,
		value: check.value
	};
}
/** Mask one stored key: never more than its last four characters. */
function maskApiKey(key) {
	return `…${key.slice(-4)}`;
}
/** Read one provider's stored key value, or `undefined` while none is stored. */
async function storedApiKey(store, provider) {
	const record = await store.readRecord(credentialRecordKey(provider));
	return record !== void 0 && record.kind === "api-key" ? record.key : void 0;
}
/** Store one validated key, replacing any previous one for the provider. */
async function saveApiKey(store, provider, key) {
	await store.modifyRecord(credentialRecordKey(provider), async () => ({
		kind: "api-key",
		key
	}));
}
/** Remove one provider's stored key; removing an absent key is a no-op. */
async function deleteApiKey(store, provider) {
	await store.deleteRecord(credentialRecordKey(provider));
}
/** UI-safe status of one provider's stored key; never the value. */
async function apiKeyStatus(store, provider) {
	const facts = API_PROVIDERS[provider];
	const key = await storedApiKey(store, provider);
	return {
		provider,
		configured: key !== void 0,
		...key === void 0 ? {} : { masked: maskApiKey(key) },
		env: facts.env,
		backend: facts.backend,
		writable: true
	};
}
/**
* Prove one key with a single authenticated provider request.
* @param provider - provider the key belongs to.
* @param key - the key value itself; it leaves the Host only toward its own provider.
* @param internals - test seams.
* @returns acceptance, or one truthful sentence about the refusal or failure.
*/
async function testApiKey(provider, key, internals = {}) {
	const facts = API_PROVIDERS[provider];
	if (!facts) return {
		ok: false,
		detail: "Unsupported API provider."
	};
	const validation = validateApiKey(key);
	if (!validation.ok) return {
		ok: false,
		detail: validation.detail
	};
	const call = internals.fetch ?? fetch;
	let response;
	try {
		response = await call(facts.endpoint, {
			headers: facts.headers(key),
			redirect: "error",
			signal: AbortSignal.timeout(1e4)
		});
	} catch {
		return {
			ok: false,
			detail: `${facts.label} could not be reached; check the network and try again.`
		};
	}
	if (response.ok) return {
		ok: true,
		detail: `${facts.label} accepted the models-list check. Session/Relay generation has not been verified by this check.`
	};
	if (response.status === 401 || response.status === 403) return {
		ok: false,
		detail: `${facts.label} rejected this key.`
	};
	return {
		ok: false,
		detail: `${facts.label} answered with status ${response.status}; the key could not be verified.`
	};
}
//#endregion
//#region lib/types/windows-command.js
/** Resolve npm's Windows batch launcher to its JavaScript entry, without cmd.exe. */
function resolveWindowsCommand(command, args, options = {}) {
	if ((options.platform ?? process.platform) !== "win32") return {
		file: command,
		args
	};
	if (command.endsWith(".exe") || command.endsWith(".com")) return {
		file: command,
		args
	};
	const exists = options.exists ?? existsSync, read = options.read ?? ((path) => readFileSync(path, "utf8"));
	const env = options.env ?? process.env;
	const path = Object.entries(env).find(([key]) => key.toLowerCase() === "path")?.[1] ?? "";
	const candidates = isAbsolute(command) || command.includes("\\") || command.includes("/") ? [command] : path.split(";").filter(Boolean).map((dir) => join(dir, command));
	for (const candidate of candidates) {
		if (/\.cmd$/i.test(candidate) && exists(candidate.replace(/\.cmd$/i, ".exe"))) return {
			file: candidate.replace(/\.cmd$/i, ".exe"),
			args
		};
		if (!/\.[a-z0-9]+$/i.test(candidate) && exists(`${candidate}.exe`)) return {
			file: `${candidate}.exe`,
			args
		};
		const shim = /\.cmd$/i.test(candidate) ? candidate : `${candidate}.cmd`;
		if (!exists(shim)) continue;
		const match = /%(?:dp0|~dp0)%?\\([^"\r\n]+\.(?:c?js|mjs))"?/i.exec(read(shim));
		if (!match) throw new Error("Unsupported Windows launcher; configure the tool JavaScript entry explicitly");
		const entry = resolve(dirname(shim), match[1] ?? "");
		if (!exists(entry)) throw new Error("Windows launcher JavaScript entry is missing");
		return {
			file: process.execPath,
			args: [entry, ...args]
		};
	}
	if (/\.(?:c?js|mjs)$/i.test(command)) return {
		file: process.execPath,
		args: [command, ...args]
	};
	throw new Error("Windows tool launcher was not found on PATH; configure its JavaScript entry");
}
//#endregion
//#region lib/types/connection.js
/**
* Native AI-account connection: detect the official command-line tool, install
* it when missing, start its own sign-in, and prove the result with one short
* request. No token is read, copied, or stored.
*
* @module @deepseek-ai/dsh-motif-core/connection
*/
const run = promisify(execFile);
/** Official package each backend installs when its tool is absent. */
const PACKAGES = {
	"claude-code": "@anthropic-ai/claude-code",
	codex: "@openai/codex"
};
/** Product labels. */
const LABELS = {
	"claude-code": "Claude Code",
	codex: "Codex"
};
/** Default executable names. */
const DEFAULT_COMMANDS = {
	claudeCode: "claude",
	codex: "codex"
};
const DEFAULT_INTERNALS = {};
const PROBE_TTL_MS = 3e3;
const probes = /* @__PURE__ */ new WeakMap();
const generations = /* @__PURE__ */ new WeakMap();
function probeKey(backend, commands) {
	return `${backend}:${commandOf(backend, commands)}`;
}
/** Invalidate only this host context and provider. In-flight stale probes cannot repopulate the cache. */
function invalidateConnectionProbe(backend, commands = DEFAULT_COMMANDS, internals = DEFAULT_INTERNALS) {
	const key = probeKey(backend, commands);
	probes.get(internals)?.delete(key);
	let epochs = generations.get(internals);
	if (!epochs) {
		epochs = /* @__PURE__ */ new Map();
		generations.set(internals, epochs);
	}
	epochs.set(key, (epochs.get(key) ?? 0) + 1);
}
function probe(backend, commands, internals) {
	const key = probeKey(backend, commands);
	let cache = probes.get(internals);
	if (!cache) {
		cache = /* @__PURE__ */ new Map();
		probes.set(internals, cache);
	}
	const cached = cache.get(key);
	if (cached && cached.expires > Date.now()) return cached.promise;
	const entry = {
		expires: Infinity,
		generation: generations.get(internals)?.get(key) ?? 0,
		promise: installed(commandOf(backend, commands), internals)
	};
	cache.set(key, entry);
	entry.promise.finally(() => {
		if (cache?.get(key) === entry) entry.expires = Date.now() + PROBE_TTL_MS;
	});
	return entry.promise;
}
function commandOf(backend, commands) {
	return backend === "claude-code" ? commands.claudeCode : commands.codex;
}
/**
* Spell one command the way the current platform can execute it directly.
*
* npm-installed command-line tools ship a `<name>.cmd` shim on Windows, and
* `execFile`/`spawn` resolve no `PATHEXT` there, so a bare name cannot run
* without the extension. Only bare names gain the extension: an absolute or
* relative path (with separators) or a name already carrying one is used
* exactly as configured, which keeps paths with spaces intact - arguments
* always travel as an array and nothing is interpolated through a shell.
* @param command - configured executable name or path.
* @param platform - platform the spelling is for.
* @returns the executable to pass to `execFile`/`spawn`.
*/
function platformExecutable(command, platform) {
	const bare = !command.includes("/") && !command.includes("\\");
	const hasExtension = /\.[a-z0-9]+$/i.test(command);
	return platform === "win32" && bare && !hasExtension ? `${command}.cmd` : command;
}
/** Platform one operation resolves executables for. */
function platformOf(internals) {
	return internals.platform ?? process.platform;
}
/** One display sentence from a failed process start. */
function startError(error, label, platform) {
	if (error?.code === "ENOENT") return platform === "win32" ? `${label} was not found. On Windows the tool runs through its .cmd shim; install Node.js (which provides npm.cmd), then check again.` : `${label} was not found. Install Node.js (which provides npm), then check again.`;
	const stderr = error?.stderr?.trim();
	return `${label} could not run: ${(stderr !== void 0 && stderr !== "" ? stderr : error instanceof Error ? error.message : String(error)).slice(0, 300)}`;
}
/** Omit absent options so exact-optional callers preserve the resolver defaults. */
function commandOptions(internals) {
	return {
		...internals.platform === void 0 ? {} : { platform: internals.platform },
		...internals.env === void 0 ? {} : { env: internals.env }
	};
}
async function installed(command, internals) {
	const exec = internals.exec ?? (async (file, args, options) => {
		const launch = resolveWindowsCommand(file, args, commandOptions(internals));
		return await run(launch.file, [...launch.args], {
			timeout: options.timeout,
			maxBuffer: options.maxBuffer,
			env: internals.env,
			windowsHide: true
		});
	});
	try {
		await exec(platformExecutable(command, platformOf(internals)), ["--version"], { timeout: 5e3 });
		return true;
	} catch {
		return false;
	}
}
/**
* Read both connection cards without starting a process beyond `--version`.
* Both probes start before either is awaited, so one slow or failing tool
* never delays the other's card; the returned order stays deterministic.
* @param commands - executable names.
* @param internals - test seams.
* @returns one card per backend.
*/
async function inspectConnections(commands = DEFAULT_COMMANDS, internals = DEFAULT_INTERNALS) {
	const facts = hostSignInFacts(internals.exists === void 0 ? {} : { exists: internals.exists });
	if (internals.env !== void 0) Object.assign(facts, {
		env: internals.env,
		home: internals.env.HOME ?? internals.env.USERPROFILE ?? facts.home
	});
	const backends = ["claude-code", "codex"];
	const pending = backends.map((backend) => probe(backend, commands, internals));
	const cards = [];
	for (const [index, backend] of backends.entries()) {
		const pendingProbe = pending[index];
		if (pendingProbe === void 0) throw new Error("Connection probe index is missing");
		const found = await pendingProbe;
		const state = detectSignInState(backend, facts);
		const signedIn = state === "present" ? "yes" : state === "absent" ? "no" : "unknown";
		cards.push({
			backend,
			label: LABELS[backend],
			installed: found,
			signedIn,
			detail: !found ? `Install the official ${LABELS[backend]} tool on this computer.` : signedIn === "no" ? `Sign in opens ${LABELS[backend]}'s own page; Motif never sees your password.` : signedIn === "unknown" ? "Run a test request to confirm the sign-in." : "Signed in on this computer."
		});
	}
	return cards;
}
/**
* Install the official tool when it is missing.
* @param backend - backend to install.
* @param commands - executable names.
* @param internals - test seams.
* @returns the outcome and one display sentence.
*/
async function installBackend(backend, commands = DEFAULT_COMMANDS, internals = DEFAULT_INTERNALS) {
	invalidateConnectionProbe(backend, commands, internals);
	try {
		const command = commandOf(backend, commands);
		if (await installed(command, internals)) return {
			ok: true,
			message: `${LABELS[backend]} is already installed.`
		};
		const exec = internals.exec ?? (async (file, args, options) => {
			const launch = resolveWindowsCommand(file, args, commandOptions(internals));
			return await run(launch.file, [...launch.args], {
				timeout: options.timeout,
				maxBuffer: options.maxBuffer,
				env: internals.env,
				windowsHide: true
			});
		});
		const platform = platformOf(internals);
		try {
			await exec(platformExecutable("npm", platform), [
				"install",
				"-g",
				PACKAGES[backend]
			], {
				timeout: 6e5,
				maxBuffer: 8 * 1024 * 1024
			});
		} catch (error) {
			return {
				ok: false,
				message: `Could not install ${LABELS[backend]} - ${startError(error, "npm", platform)} You can also run “npm install -g ${PACKAGES[backend]}” in a terminal, then check again.`
			};
		}
		return await installed(command, internals) ? {
			ok: true,
			message: `${LABELS[backend]} is installed. The next step is sign-in.`
		} : {
			ok: false,
			message: `${LABELS[backend]} still does not answer after installation.`
		};
	} finally {
		invalidateConnectionProbe(backend, commands, internals);
	}
}
const LABELS_COMMAND = "Motif";
/**
* Terminal launchers for the host platform, most likely first. `login` is an
* interactive flow: it needs a real terminal the user can see and answer.
*/
function terminalLaunchers(platform) {
	if (platform === "darwin") return [{
		file: "osascript",
		args: (command) => [
			"-e",
			"tell application \"Terminal\" to activate",
			"-e",
			`tell application "Terminal" to do script "${command} login"`
		]
	}];
	if (platform === "win32") return [{
		file: "cmd",
		args: (command) => [
			"/c",
			"start",
			`${LABELS_COMMAND} sign-in`,
			"cmd",
			"/k",
			command,
			"login"
		]
	}];
	return [
		{
			file: "x-terminal-emulator",
			args: (command) => [
				"-e",
				command,
				"login"
			]
		},
		{
			file: "gnome-terminal",
			args: (command) => [
				"--",
				command,
				"login"
			]
		},
		{
			file: "konsole",
			args: (command) => [
				"-e",
				command,
				"login"
			]
		}
	];
}
/** True when this platform has any terminal launcher worth trying. */
function hasTerminalLauncher(platform) {
	return platform === "darwin" || platform === "win32" || platform === "linux" || platform === "freebsd";
}
/**
* Terminal launchers interpolate the command into a host string (AppleScript
* on macOS, `cmd start` arguments on Windows), so a configured command name
* carrying quoting or command-separator characters would change what the
* terminal runs. Such a command skips the windowed launchers entirely; the
* detached spawn fallback passes arguments as an array and stays safe.
* @param command - configured executable name or path.
* @returns true when interpolation cannot alter the launched command.
*/
function terminalSafeCommand(command) {
	return command !== "" && !/["\\`$&|;<>%^\r\n]/.test(command);
}
/**
* Confirm a detached child actually started: resolve on the `spawn` event,
* reject on the `error` event. Merely calling spawn() proves nothing.
*/
function confirmLaunch(child) {
	return new Promise((resolvePromise, reject) => {
		child.on("error", reject);
		child.on("spawn", () => {
			resolvePromise();
		});
	});
}
/**
* Start the provider's own sign-in flow. The process owns the browser and the
* credentials; Motif only starts it and later re-reads the native evidence.
* `login` is interactive, so Motif first tries to open it in a real terminal
* window; without any terminal it starts the command detached and says so
* honestly. Success is only reported after the launch is confirmed.
* @param backend - backend to sign in.
* @param commands - executable names.
* @param internals - test seams.
* @returns the outcome and one display sentence.
*/
async function signInBackend(backend, commands = DEFAULT_COMMANDS, internals = DEFAULT_INTERNALS) {
	invalidateConnectionProbe(backend, commands, internals);
	try {
		const command = commandOf(backend, commands);
		if (!await installed(command, internals)) return {
			ok: false,
			message: `Install the official ${LABELS[backend]} tool first.`
		};
		const platform = internals.platform ?? process.platform;
		const exec = internals.exec ?? (async (file, args, options) => await run(file, [...args], {
			timeout: options.timeout,
			maxBuffer: options.maxBuffer,
			env: internals.env,
			windowsHide: true
		}));
		if (hasTerminalLauncher(platform) && terminalSafeCommand(command)) for (const launcher of terminalLaunchers(platform)) try {
			await exec(launcher.file, launcher.args(command), { timeout: 1e4 });
			return {
				ok: true,
				message: `A terminal opened running \`${command} login\`. Finish the sign-in there - it opens ${LABELS[backend]}'s own page - then run Test.`
			};
		} catch {}
		const spawnSignIn = internals.spawn ?? ((file, args) => {
			const launch = resolveWindowsCommand(file, args, commandOptions(internals));
			return spawn(launch.file, [...launch.args], {
				detached: true,
				stdio: "ignore",
				env: internals.env,
				windowsHide: true
			});
		});
		try {
			const child = spawnSignIn(platformExecutable(command, platform), ["login"]);
			await confirmLaunch(child);
			child.unref();
		} catch (error) {
			return {
				ok: false,
				message: `Could not open ${LABELS[backend]} sign-in - ${startError(error, command, platform)} Run “${command} login” in a terminal.`
			};
		}
		return {
			ok: true,
			message: `Started \`${command} login\` in the background, but no terminal could be opened for it. If nothing asks you to sign in, run \`${command} login\` in a terminal yourself, then run Test.`
		};
	} finally {
		invalidateConnectionProbe(backend, commands, internals);
	}
}
/**
* Send one short request through the official tool.
* @param backend - backend to test.
* @param commands - executable names.
* @param internals - test seams.
* @returns the outcome and one display sentence.
*/
async function testBackend(backend, commands = DEFAULT_COMMANDS, internals = DEFAULT_INTERNALS) {
	const command = commandOf(backend, commands);
	if (!await installed(command, internals)) return {
		ok: false,
		message: `Install the official ${LABELS[backend]} tool first.`
	};
	const exec = internals.exec ?? (async (file, args, options) => {
		const launch = resolveWindowsCommand(file, args, commandOptions(internals));
		return await run(launch.file, [...launch.args], {
			timeout: options.timeout,
			maxBuffer: options.maxBuffer,
			env: internals.env,
			windowsHide: true
		});
	});
	const args = backend === "claude-code" ? ["-p", "Reply with exactly: OK"] : ["exec", "Reply with exactly: OK"];
	try {
		const result = await exec(platformExecutable(command, platformOf(internals)), args, {
			timeout: 6e4,
			maxBuffer: 1024 * 1024
		});
		const answer = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
		return answer === "" ? {
			ok: false,
			message: `${LABELS[backend]} answered with no text.`
		} : {
			ok: true,
			message: `Test request passed: ${answer.slice(0, 120)}`
		};
	} catch (error) {
		const state = detectSignInState(backend, hostSignInFacts(internals.exists === void 0 ? {} : { exists: internals.exists }));
		const tail = error instanceof Error ? error.message : String(error);
		return {
			ok: false,
			message: state === "absent" ? `${LABELS[backend]} is not signed in on this computer. Sign in, then run Test again.` : `Test request failed: ${tail.slice(0, 200)}`
		};
	}
}
//#endregion
//#region lib/types/index.js
/**
* Motif host services: Brand folders and the native AI-account connection the
* shell drives. One Remote namespace (`motif`) keeps the browser surface free
* of filesystem and process access.
*
* @module @deepseek-ai/dsh-motif-core
*/
var __runInitializers = function(thisArg, initializers, value) {
	var useValue = arguments.length > 2;
	for (var i = 0; i < initializers.length; i++) value = useValue ? initializers[i].call(thisArg, value) : initializers[i].call(thisArg);
	return useValue ? value : void 0;
};
var __esDecorate = function(ctor, descriptorIn, decorators, contextIn, initializers, extraInitializers) {
	function accept(f) {
		if (f !== void 0 && typeof f !== "function") throw new TypeError("Function expected");
		return f;
	}
	var kind = contextIn.kind, key = kind === "getter" ? "get" : kind === "setter" ? "set" : "value";
	var target = !descriptorIn && ctor ? contextIn["static"] ? ctor : ctor.prototype : null;
	var descriptor = descriptorIn || (target ? Object.getOwnPropertyDescriptor(target, contextIn.name) : {});
	var _, done = false;
	for (var i = decorators.length - 1; i >= 0; i--) {
		var context = {};
		for (var p in contextIn) context[p] = p === "access" ? {} : contextIn[p];
		for (var p in contextIn.access) context.access[p] = contextIn.access[p];
		context.addInitializer = function(f) {
			if (done) throw new TypeError("Cannot add initializers after decoration has completed");
			extraInitializers.push(accept(f || null));
		};
		var result = (0, decorators[i])(kind === "accessor" ? {
			get: descriptor.get,
			set: descriptor.set
		} : descriptor[key], context);
		if (kind === "accessor") {
			if (result === void 0) continue;
			if (result === null || typeof result !== "object") throw new TypeError("Object expected");
			if (_ = accept(result.get)) descriptor.get = _;
			if (_ = accept(result.set)) descriptor.set = _;
			if (_ = accept(result.init)) initializers.unshift(_);
		} else if (_ = accept(result)) if (kind === "field") initializers.unshift(_);
		else descriptor[key] = _;
	}
	if (target) Object.defineProperty(target, contextIn.name, descriptor);
	done = true;
};
/** Schema declaration of every accepted setting. */
const Config = z.object({
	root: z.string().min(1),
	claudeCommand: z.string().min(1),
	codexCommand: z.string().min(1)
});
/** Host owner of the `motif` Remote namespace. */
let MotifController = (() => {
	let _classSuper = TypertRemoteService;
	let _instanceExtraInitializers = [];
	let _snapshot_decorators;
	let _createBrand_decorators;
	let _analyzeWebsite_decorators;
	let _timeline_decorators;
	let _installBackend_decorators;
	let _signIn_decorators;
	let _test_decorators;
	let _saveApiKey_decorators;
	let _testApiKey_decorators;
	let _deleteApiKey_decorators;
	let _apiKeyStatus_decorators;
	return class MotifController extends _classSuper {
		static {
			const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
			_snapshot_decorators = [Remote("snapshot")];
			_createBrand_decorators = [Remote("createBrand")];
			_analyzeWebsite_decorators = [Remote("analyzeWebsite")];
			_timeline_decorators = [Remote("timeline")];
			_installBackend_decorators = [Remote("installBackend")];
			_signIn_decorators = [Remote("signIn")];
			_test_decorators = [Remote("test")];
			_saveApiKey_decorators = [Remote("saveApiKey")];
			_testApiKey_decorators = [Remote("testApiKey")];
			_deleteApiKey_decorators = [Remote("deleteApiKey")];
			_apiKeyStatus_decorators = [Remote("apiKeyStatus")];
			__esDecorate(this, null, _snapshot_decorators, {
				kind: "method",
				name: "snapshot",
				static: false,
				private: false,
				access: {
					has: (obj) => "snapshot" in obj,
					get: (obj) => obj.snapshot
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _createBrand_decorators, {
				kind: "method",
				name: "createBrand",
				static: false,
				private: false,
				access: {
					has: (obj) => "createBrand" in obj,
					get: (obj) => obj.createBrand
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _analyzeWebsite_decorators, {
				kind: "method",
				name: "analyzeWebsite",
				static: false,
				private: false,
				access: {
					has: (obj) => "analyzeWebsite" in obj,
					get: (obj) => obj.analyzeWebsite
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _timeline_decorators, {
				kind: "method",
				name: "timeline",
				static: false,
				private: false,
				access: {
					has: (obj) => "timeline" in obj,
					get: (obj) => obj.timeline
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _installBackend_decorators, {
				kind: "method",
				name: "installBackend",
				static: false,
				private: false,
				access: {
					has: (obj) => "installBackend" in obj,
					get: (obj) => obj.installBackend
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _signIn_decorators, {
				kind: "method",
				name: "signIn",
				static: false,
				private: false,
				access: {
					has: (obj) => "signIn" in obj,
					get: (obj) => obj.signIn
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _test_decorators, {
				kind: "method",
				name: "test",
				static: false,
				private: false,
				access: {
					has: (obj) => "test" in obj,
					get: (obj) => obj.test
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _saveApiKey_decorators, {
				kind: "method",
				name: "saveApiKey",
				static: false,
				private: false,
				access: {
					has: (obj) => "saveApiKey" in obj,
					get: (obj) => obj.saveApiKey
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _testApiKey_decorators, {
				kind: "method",
				name: "testApiKey",
				static: false,
				private: false,
				access: {
					has: (obj) => "testApiKey" in obj,
					get: (obj) => obj.testApiKey
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _deleteApiKey_decorators, {
				kind: "method",
				name: "deleteApiKey",
				static: false,
				private: false,
				access: {
					has: (obj) => "deleteApiKey" in obj,
					get: (obj) => obj.deleteApiKey
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _apiKeyStatus_decorators, {
				kind: "method",
				name: "apiKeyStatus",
				static: false,
				private: false,
				access: {
					has: (obj) => "apiKeyStatus" in obj,
					get: (obj) => obj.apiKeyStatus
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			if (_metadata) Object.defineProperty(this, Symbol.metadata, {
				enumerable: true,
				configurable: true,
				writable: true,
				value: _metadata
			});
		}
		static inject = [
			"remoteAccess",
			"typert",
			"workspaceRegistry"
		];
		config = __runInitializers(this, _instanceExtraInitializers);
		commands;
		activity = [];
		diagnostics = createHostMonitoring(process.env);
		telemetry = createHostAnalytics(process.env);
		/**
		* @param ctx - Host context carrying Workspace registration and Remote access.
		* @param config - Brand root and executable overrides.
		*/
		constructor(ctx, config = {}) {
			super(ctx, "motif", { namespace: "motif" });
			this.config = {
				root: config.root ?? dshPath("data", "motif-brands"),
				claudeCommand: config.claudeCommand ?? DEFAULT_COMMANDS.claudeCode,
				codexCommand: config.codexCommand ?? DEFAULT_COMMANDS.codex
			};
			ctx.effect(() => () => this.diagnostics.close());
			ctx.effect(() => () => this.telemetry.close());
			this.commands = {
				claudeCode: this.config.claudeCommand,
				codex: this.config.codexCommand
			};
			ctx.on("motif-relay/status", (event) => {
				this.activity = reduceActivity(this.activity, event, (/* @__PURE__ */ new Date()).toISOString());
			});
		}
		/**
		* Read both backend cards and every Brand folder.
		* @returns the shell's one snapshot.
		*/
		async snapshot() {
			const workspaces = new Map(this.ctx.workspaceRegistry.list().map((workspace) => [workspace.path, workspace.id]));
			const { brands, problems } = await listBrandsDetailed(this.config.root, (path) => {
				const absolute = resolve(path);
				const canonical = (() => {
					try {
						return realpathSync.native(absolute);
					} catch {
						return absolute;
					}
				})();
				return workspaces.get(absolute) ?? workspaces.get(canonical);
			});
			return {
				brands,
				brandProblems: problems,
				connections: await inspectConnections(this.commands),
				activity: this.activity
			};
		}
		/**
		* Create a Brand folder, write its definition, and register it as a Workspace.
		* @param request - name, identity, and optional logo.
		* @returns the saved Brand and its Workspace id.
		* @throws {MotifBrandError} when the form or folder is unusable.
		*/
		async createBrand(request) {
			this.ctx.logger.info("motif: creating Brand %s", request.name);
			try {
				const result = await createBrandWithWorkspace(this.config.root, request, this.ctx.workspaceRegistry);
				this.telemetry.analytics.track("brand_created", { method: "manual" });
				return result;
			} catch (error) {
				this.diagnostics.monitoring.capture(error, "brand-create");
				throw error;
			}
		}
		/**
		* Analyze one public web page into a Brand identity suggestion for the form.
		* @param request - user-entered address.
		* @returns the suggested name and identity, plus the final page URL.
		* @throws {MotifBrandError} on an unusable address, unreachable page, or non-HTML answer.
		*/
		analyzeWebsite(request) {
			return analyzeWebsite(request.url);
		}
		/**
		* Read one Brand's timeline files for the editor surface.
		* @param request - Brand folder slug.
		* @returns timeline entries, most recently modified first.
		* @throws {MotifBrandError} when the id is not a folder slug.
		*/
		timeline(request) {
			return listTimeline(this.config.root, request.brandId);
		}
		/**
		* Install the official tool when it is missing.
		* @param request - backend to install.
		* @returns the outcome and one display sentence.
		*/
		installBackend(request) {
			return installBackend(request.backend, this.commands);
		}
		/**
		* Start the provider's own sign-in flow.
		* @param request - backend to sign in.
		* @returns the outcome and one display sentence.
		*/
		signIn(request) {
			return signInBackend(request.backend, this.commands);
		}
		/**
		* Send one short request through the official tool.
		* @param request - backend to test.
		* @returns the outcome and one display sentence.
		*/
		test(request) {
			return testBackend(request.backend, this.commands);
		}
		/**
		* Record-half view of the Host credential seam, keyed for this plugin.
		* @returns the store Motif's credential helpers write through.
		* @throws when the composition mounts no credential store.
		*/
		credentialStore() {
			const credentials = this.ctx.get("credentials");
			if (credentials === void 0) throw new Error("Credential storage is not available in this build.");
			return {
				readRecord: (key) => credentials.readRecord(parseCredentialKey(key)),
				modifyRecord: (key, mutate) => credentials.modifyRecord(parseCredentialKey(key), mutate),
				deleteRecord: (key) => credentials.deleteRecord(parseCredentialKey(key))
			};
		}
		/**
		* Judge one requested provider against the supported set.
		* @param raw - provider the request named.
		* @returns the supported provider.
		* @throws when the provider is not supported.
		*/
		static providerOf(raw) {
			if (MOTIF_API_PROVIDERS.includes(raw)) return raw;
			throw new Error(`Unsupported provider ${JSON.stringify(raw)}; choose one of: ${MOTIF_API_PROVIDERS.join(", ")}.`);
		}
		/**
		* Validate, store, and verify one provider API key. The key replaces any
		* previous one; a failed verification keeps the stored key and says so.
		* @param request - provider and the pasted key.
		* @returns the stored fact, the verification result, and the new status.
		* @throws when the provider or key is invalid, or no credential store exists.
		*/
		async saveApiKey(request) {
			const provider = MotifController.providerOf(request.provider);
			const check = validateApiKey(request.apiKey);
			if (!check.ok) throw new Error(check.detail);
			const store = this.credentialStore();
			await saveApiKey(store, provider, check.value);
			this.ctx.logger.info("motif: stored an API key for %s", provider);
			return {
				stored: true,
				test: await testApiKey(provider, check.value),
				status: await apiKeyStatus(store, provider)
			};
		}
		/**
		* Verify one supplied key without storing it, or the stored key when the
		* request carries none.
		* @param request - provider and an optional draft key.
		* @returns the provider's verdict, truthfully.
		* @throws when the draft key is invalid or no key is stored.
		*/
		async testApiKey(request) {
			const provider = MotifController.providerOf(request.provider);
			if (request.apiKey !== void 0) {
				const check = validateApiKey(request.apiKey);
				if (!check.ok) throw new Error(check.detail);
				return await testApiKey(provider, check.value);
			}
			const key = await storedApiKey(this.credentialStore(), provider);
			if (key === void 0) throw new Error("No API key is stored for this provider.");
			return await testApiKey(provider, key);
		}
		/**
		* Remove one provider's stored key.
		* @param request - provider whose key is removed.
		* @returns the outcome and one display sentence.
		*/
		async deleteApiKey(request) {
			const provider = MotifController.providerOf(request.provider);
			await deleteApiKey(this.credentialStore(), provider);
			this.ctx.logger.info("motif: removed the API key for %s", provider);
			return {
				ok: true,
				message: "The stored key was removed."
			};
		}
		/**
		* UI-safe status of one provider's stored key; never the value.
		* @param request - provider to describe.
		* @returns configured state, masked preview, and backend wiring facts.
		*/
		apiKeyStatus(request) {
			const provider = MotifController.providerOf(request.provider);
			return apiKeyStatus(this.credentialStore(), provider);
		}
	};
})();
/**
* Mount the Motif host service.
* @param ctx - Host context.
* @param config - Brand root and executable overrides.
*/
function apply(ctx, config) {
	ctx.plugin(MotifController, config);
}
//#endregion
export { API_PROVIDERS, Config, DEFAULT_COMMANDS, MOTIF_API_PROVIDERS, MotifBrandCorruptError, MotifBrandError, MotifController, analyzeWebsite, apiKeyStatus, apply, brandMarkdown, createBrand, createBrandWithWorkspace, credentialRecordKey, deleteApiKey, inspectConnections, installBackend, listBrands, listBrandsDetailed, listTimeline, maskApiKey, normalizeIdentity, parseWebsiteUrl, platformExecutable, reduceActivity, removeCreatedBrand, saveApiKey, signInBackend, slugify, storedApiKey, testApiKey, testBackend, validateApiKey };
