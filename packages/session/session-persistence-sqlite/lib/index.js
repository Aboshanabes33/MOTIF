import z from "@deepseek-ai/schemastery";
import { JsonlCompressionSchema, JsonlSessionPersistence } from "@deepseek-ai/dsh-session-persistence-jsonl";
import { createHash, randomUUID } from "node:crypto";
import { link, mkdir, mkdtemp, open, readFile, readdir, realpath, rm, stat } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, parse, resolve, toNamespacedPath } from "node:path";
import pLimit from "p-limit";
import { z as z$1 } from "zod";
import { HarnessError } from "@deepseek-ai/dsh-llm";
import { SessionAlreadyExistsError, SessionAlreadyOwnedError, SessionFormatUnsupportedError, SessionHandleClosedError, SessionPersistence, SessionPersistenceCorruptionError, SessionPersistenceNotFoundError, SessionPersistenceRevision, SessionReadOnlyError, assertContiguous, materializeAppendBatch, materializeCreateHeader, sessionFormatVersionRefusal, validateStoredEvents } from "@deepseek-ai/dsh-session-persistence";
import { KNOWN_SESSION_EVENT_TYPES, SESSION_FORMAT_VERSION, SessionId, SessionLogOffset } from "@deepseek-ai/dsh-session";
import { brandString } from "@deepseek-ai/dsh-brand";
import { setImmediate, setTimeout as setTimeout$1 } from "node:timers/promises";
import { assertV4RowAdmission, restoreReleasedV4Artifact } from "@deepseek-ai/dsh-session-format-v3-to-v4";
import { tryLockExclusive } from "@deepseek-ai/node-addon-system/flock";
import { SessionFormatUnsupportedMigrationError } from "@deepseek-ai/dsh-session-format";
import { constants, zstdCompressSync, zstdDecompress } from "node:zlib";
import { promisify } from "node:util";
//#region lib/types/win32.js
/**
* Windows durable namespace helpers for Session persistence backends.
*
* POSIX publishes a newly-created log by creating a directory entry and then
* fsyncing the parent directory. Windows does not expose that parent-directory
* fsync contract through Node, so the Windows path uses the native durable
* namespace primitive instead: create a staging object in the target directory
* and publish it with `MoveFileExW(..., MOVEFILE_WRITE_THROUGH)` without
* replacement or cross-volume copy fallback.
*
* @module dsh-session-persistence-sqlite/win32
*/
const MOVEFILE_WRITE_THROUGH = 8;
const WAIT_OBJECT_0 = 0;
const WAIT_TIMEOUT = 258;
const ERROR_FILE_NOT_FOUND = 2;
const ERROR_PATH_NOT_FOUND = 3;
const ERROR_ACCESS_DENIED = 5;
const ERROR_NOT_SAME_DEVICE = 17;
const ERROR_SHARING_VIOLATION = 32;
const ERROR_FILE_EXISTS = 80;
const ERROR_INVALID_NAME = 123;
const ERROR_ALREADY_EXISTS = 183;
let bindings;
/** Load the small Win32 API lazily so non-Windows processes never load Koffi. */
async function win32() {
	if (bindings !== void 0) return bindings;
	const kernel32 = (await import("koffi")).default.load("kernel32.dll");
	bindings = {
		moveFileExW: kernel32.func("__stdcall", "MoveFileExW", "int", [
			"str16",
			"str16",
			"uint"
		]),
		createSemaphoreW: kernel32.func("__stdcall", "CreateSemaphoreW", "intptr", [
			"void*",
			"int",
			"int",
			"str16"
		]),
		waitForSingleObject: kernel32.func("__stdcall", "WaitForSingleObject", "uint", ["intptr", "uint"]),
		releaseSemaphore: kernel32.func("__stdcall", "ReleaseSemaphore", "int", [
			"intptr",
			"int",
			"void*"
		]),
		closeHandle: kernel32.func("__stdcall", "CloseHandle", "int", ["intptr"]),
		getLastError: kernel32.func("__stdcall", "GetLastError", "uint", [])
	};
	return bindings;
}
function errnoCode(win32Code) {
	switch (win32Code) {
		case ERROR_FILE_NOT_FOUND:
		case ERROR_PATH_NOT_FOUND: return "ENOENT";
		case ERROR_ACCESS_DENIED: return "EACCES";
		case ERROR_NOT_SAME_DEVICE: return "EXDEV";
		case ERROR_SHARING_VIOLATION: return "EBUSY";
		case ERROR_FILE_EXISTS:
		case ERROR_ALREADY_EXISTS: return "EEXIST";
		case ERROR_INVALID_NAME: return "EINVAL";
		default: return "EIO";
	}
}
function win32Error(syscall, win32Code, path, dest) {
	const code = errnoCode(win32Code);
	const error = /* @__PURE__ */ new Error(`${syscall} ${code} (Win32 ${win32Code}): ${path} -> ${dest}`);
	error.code = code;
	error.errno = win32Code;
	error.syscall = syscall;
	error.path = path;
	error.dest = dest;
	error.win32Code = win32Code;
	return error;
}
function isENOENT(error) {
	return error?.code === "ENOENT";
}
function isEEXIST(error) {
	return error?.code === "EEXIST";
}
async function assertDirectory(path) {
	try {
		if ((await stat(path === parse(path).root ? path : toNamespacedPath(path))).isDirectory()) return true;
		const error = /* @__PURE__ */ new Error(`path exists but is not a directory: ${path}`);
		error.code = "ENOTDIR";
		error.path = path;
		throw error;
	} catch (error) {
		if (isENOENT(error)) return false;
		throw error;
	}
}
/**
* Publish `existing` at `replacement` with Windows write-through rename
* semantics. The destination must not already exist; the move must stay within
* the volume (no copy fallback flag is set).
* @param existing - the synced staging path to move.
* @param replacement - the final path, which must not already exist.
*/
async function publishNewFileWin32(existing, replacement) {
	const api = await win32();
	if (api.moveFileExW(toNamespacedPath(existing), toNamespacedPath(replacement), MOVEFILE_WRITE_THROUGH) === 0) throw win32Error("MoveFileExW", api.getLastError(), existing, replacement);
}
/**
* Acquire the session write lock as a named kernel semaphore (count 1) whose
* name is derived from the canonical lock path. A kernel object never touches
* the filesystem, so readers, searches, and directory removal proceed freely
* while the lock is held; a second acquirer's zero-timeout wait times out
* (`EBUSY`); and when the last handle closes — including on any process
* death — the object is destroyed, so a successor's create starts fresh.
* @param path - the lock file path the name is derived from (case-folded:
*   Windows paths are case-insensitive).
* @returns the open semaphore handle, released via {@link releaseLockHandleWin32}.
*/
async function acquireLockHandleWin32(path) {
	const api = await win32();
	const name = `Local\\dsh-session-lock-${createHash("sha256").update(resolve(path).toLowerCase()).digest("hex")}`;
	const handle = api.createSemaphoreW(null, 1, 1, name);
	if (handle === 0) throw win32Error("CreateSemaphoreW", api.getLastError(), path, name);
	const wait = api.waitForSingleObject(handle, 0);
	if (wait === WAIT_OBJECT_0) return handle;
	api.closeHandle(handle);
	if (wait === WAIT_TIMEOUT) throw win32Error("WaitForSingleObject", ERROR_SHARING_VIOLATION, path, name);
	throw win32Error("WaitForSingleObject", api.getLastError(), path, name);
}
/**
* Release a lock from {@link acquireLockHandleWin32}: restore the semaphore
* count and close the handle (the object dies with its last handle).
* @param handle - the open semaphore handle.
*/
async function releaseLockHandleWin32(handle) {
	const api = await win32();
	const released = api.releaseSemaphore(handle, 1, null);
	const closed = api.closeHandle(handle);
	if (released === 0 || closed === 0) throw win32Error("ReleaseSemaphore", api.getLastError(), `handle:${handle}`, `handle:${handle}`);
}
/**
* Create `target` and its missing ancestors with durable Windows namespace
* publication. Each missing directory is first created as a random staging
* sibling, then moved to its final name with `MOVEFILE_WRITE_THROUGH`; races
* with another creator are accepted only after verifying the winner is a
* directory.
* @param target - the absolute directory path to create durably when absent.
*/
async function ensureDurableDirectoryWin32(target) {
	const absolute = resolve(target);
	const root = parse(absolute).root;
	await assertDirectory(root);
	const segments = absolute.slice(root.length).split(/[\\/]+/).filter((part) => part.length > 0);
	let current = root;
	for (const segment of segments) {
		const next = join(current, segment);
		if (!await assertDirectory(next)) await createLeafDirectoryWin32(current, next);
		current = next;
	}
}
async function createLeafDirectoryWin32(parent, target) {
	const staging = await mkdtemp(toNamespacedPath(join(parent, ".dsh-mkdir-")));
	try {
		await publishNewFileWin32(staging, target);
	} catch (error) {
		await rm(staging, {
			recursive: true,
			force: true
		});
		if (isEEXIST(error) && await assertDirectory(target)) return;
		throw error;
	}
}
//#endregion
//#region lib/types/buffer.js
/** Retains admitted copies until commit, pausing automatic retries after failure. */
var LiveWriteBuffer = class {
	options;
	events = [];
	timer;
	draining;
	paused = false;
	report;
	constructor(options) {
		this.options = options;
	}
	/** Number of admitted events awaiting commit. */
	get length() {
		return this.events.length;
	}
	/** Whether a durability drain is in progress. */
	get active() {
		return this.draining !== void 0;
	}
	/**
	* Admit exclusively owned event copies and schedule their durability deadline.
	* @param events - backend-validated or snapshotted live events.
	* @param report - observes automatic write failures.
	*/
	append(events, report) {
		this.events.push(...events);
		this.report = report;
		if (this.paused || !this.options.canSchedule()) return;
		if (this.events.length >= this.options.maxEvents) this.drain().catch(report);
		else if (this.timer === void 0) this.timer = setTimeout(() => {
			this.timer = void 0;
			this.drain().catch(report);
		}, this.options.delayMs);
	}
	/**
	* Commit all admitted events in order; concurrent callers join one drain.
	* @returns durability completion, rejecting with the backend's write failure.
	*/
	drain() {
		if (this.draining !== void 0) return this.draining;
		this.cancelTimer();
		this.paused = false;
		return this.draining = this.commit().finally(() => {
			this.draining = void 0;
			if (this.events.length > 0 && !this.paused && this.options.canSchedule() && this.report !== void 0) this.drain().catch(this.report);
		});
	}
	cancelTimer() {
		if (this.timer !== void 0) {
			clearTimeout(this.timer);
			this.timer = void 0;
		}
	}
	async commit() {
		while (this.events.length > 0) try {
			await this.options.enqueue(async () => {
				this.cancelTimer();
				const batch = this.events.splice(0, this.options.maxEvents);
				try {
					await this.options.persist(batch);
				} catch (error) {
					if (this.options.retry(error)) this.events = batch.concat(this.events);
					this.paused = true;
					throw error;
				}
			});
		} catch (error) {
			this.paused = true;
			throw error;
		}
	}
};
const header = z$1.object({
	version: z$1.literal(4),
	id: z$1.string().transform(SessionId),
	createdAt: z$1.number().int().nonnegative(),
	isSeeded: z$1.boolean(),
	cwd: z$1.string().refine(isAbsolute).optional(),
	parentSession: z$1.string().transform(SessionId).optional(),
	origin: z$1.literal("subagent").optional(),
	delegationDepth: z$1.number().int().nonnegative().default(0),
	agentPreset: z$1.string().optional()
}).strict();
const event = z$1.object({
	type: z$1.string(),
	seq: z$1.number().int().nonnegative(),
	time: z$1.number().int(),
	data: z$1.unknown().refine((value) => value !== void 0),
	ignorable: z$1.literal(true).optional(),
	sourceEventSeqs: z$1.array(z$1.number().int().nonnegative()).optional(),
	surfaceOp: z$1.union([z$1.literal("append"), z$1.object({
		op: z$1.literal("replace"),
		startSeq: z$1.number().int().nonnegative(),
		endSeq: z$1.number().int().nonnegative()
	}).strict()]).optional()
}).strict();
/**
* Read current logical Session metadata from a stored JSON object.
* @param value - untrusted SQLite header parsed from JSON.
* @returns validated metadata with an explicit delegation depth.
*/
function decodeHeader(value) {
	const { cwd, parentSession, origin, agentPreset, ...metadata } = header.parse(value);
	return {
		...metadata,
		...cwd === void 0 ? {} : { cwd },
		...parentSession === void 0 ? {} : { parentSession },
		...origin === void 0 ? {} : { origin },
		...agentPreset === void 0 ? {} : { agentPreset }
	};
}
/**
* Preserve the existing seeded/cut checks before reserving or importing a Session.
* @param metadata - detached creation or import header.
* @param inheritedEventCount - exact inherited prefix, required for seeded Sessions.
* @returns normalized logical metadata for SQLite JSON storage.
*/
function materializeHeader(metadata, inheritedEventCount) {
	if (metadata.isSeeded && inheritedEventCount === void 0) throw new Error("seeded session header requires an inherited event count");
	const cut = SessionLogOffset(inheritedEventCount ?? 0);
	if (!metadata.isSeeded && cut !== 0) throw new Error("unseeded session header inherited event count must be 0");
	return decodeHeader(metadata);
}
/**
* Read a logical event envelope; native payload validation remains in Session adoption.
* Source coordinates stay as arrays and are never decoded from JSONL ranges.
* @param value - untrusted SQLite event parsed from JSON.
* @returns logical event for vocabulary validation and Session adoption.
*/
function decodeEvent(value) {
	assertV4RowAdmission(value, KNOWN_SESSION_EVENT_TYPES);
	return event.parse(value);
}
//#endregion
//#region lib/types/lease.js
/**
* Cross-process write-ownership lock for one session's artifact directory,
* held for the whole life of a write handle. The arbiter is the kernel:
* POSIX takes a non-blocking `flock(2)` via native system support on `session.lock`
* beside the log, and Windows holds a named kernel semaphore derived from
* that path — never a file lock or handle, so readers, searches, and
* directory removal proceed freely while the lock is held. Contention maps
* to `SessionAlreadyOwnedError`; the kernel releases the lock when the
* holder's descriptor or last object handle closes, including on any process
* death, so a crashed holder never blocks a successor. A live but wedged
* holder keeps the lock until its process exits: there is deliberately no
* expiry that could expropriate a stalled writer whose resumed appends would
* tear the log.
* A POSIX lock names an inode, not a path, so after locking the holder
* verifies the locked inode is still the file at the lock path and retries
* otherwise: an unlinked-and-recreated lock file carries a fresh inode, and
* a lock on the orphaned one proves nothing. Removing a live session's lock
* file therefore forfeits exclusion on POSIX (nothing in the harness does
* so); Windows has no lock file at all. Readers never touch the lock.
* The lock is acquired at write-open of an existing artifact and, for a
* created session, only right before its first materializing write — an
* unmaterialized session has no filesystem footprint. Release never removes
* the POSIX lock file: every acquired lock belongs to a materialized or
* materializing session, and the surviving file keeps the stable inode later
* lockers verify against. The browser worker stubs the native flock entry to
* immediate success: it is single-process, so the in-process write claim
* already excludes every writer.
* @module @deepseek-ai/dsh-session-persistence-sqlite/lease
*/
/** Base name of the kernel lock file inside a session's directory. */
const LEASE_FILENAME = "session.lock";
/** Whether a flock failure means another descriptor holds the lock. */
function isLockContention(error) {
	const code = error?.code;
	return code === "EAGAIN" || code === "EWOULDBLOCK";
}
/**
* One held write lock. Constructed only by {@link SessionWriteLease.acquire};
* `release` closes the descriptor or handle, which is what releases the lock.
*/
var SessionWriteLease = class SessionWriteLease {
	held;
	released = false;
	constructor(held) {
		this.held = held;
	}
	/**
	* Acquire the session directory's kernel write lock.
	* @param dir - the session's artifact directory (created if absent).
	* @param id - the session the lock guards, for error identities.
	* @returns the held lock.
	* @throws {SessionAlreadyOwnedError} while another holder keeps the lock.
	*/
	static async acquire(dir, id) {
		const path = join(dir, LEASE_FILENAME);
		await mkdir(dir, {
			recursive: true,
			mode: 448
		});
		/* v8 ignore start -- native Windows coverage exercises this platform branch; Linux covers the POSIX peer */
		if (process.platform === "win32") {
			let handle;
			try {
				handle = await acquireLockHandleWin32(path);
			} catch (error) {
				if (error?.code === "EBUSY") throw new SessionAlreadyOwnedError(id);
				throw error;
			}
			return new SessionWriteLease({
				kind: "win32",
				handle
			});
		}
		/* v8 ignore stop */
		for (let attempt = 0; attempt < 3; attempt += 1) {
			const handle = await open(path, "w");
			try {
				try {
					await tryLockExclusive(handle.fd);
				} catch (error) {
					if (isLockContention(error)) throw new SessionAlreadyOwnedError(id);
					throw error;
				}
				const held = await handle.stat({ bigint: true });
				const current = await stat(path, { bigint: true }).catch((error) => {
					if (error?.code === "ENOENT") return void 0;
					throw error;
				});
				if (current !== void 0 && current.ino === held.ino && current.dev === held.dev) return new SessionWriteLease({
					kind: "posix",
					handle
				});
			} catch (error) {
				await handle.close();
				throw error;
			}
			await handle.close();
		}
		throw new SessionAlreadyOwnedError(id);
	}
	/**
	* Release the kernel lock by closing its descriptor or handle. The POSIX
	* lock file is never removed: every acquired lock belongs to a
	* materialized or materializing session, and keeping the file preserves
	* the stable inode later lockers verify against. Idempotent.
	*/
	async release() {
		if (this.released) return;
		this.released = true;
		/* v8 ignore start -- native Windows coverage exercises this platform branch; Linux covers the POSIX peer */
		if (this.held.kind === "win32") {
			await releaseLockHandleWin32(this.held.handle);
			return;
		}
		/* v8 ignore stop */
		await this.held.handle.close();
	}
};
//#endregion
//#region lib/types/paths.js
/** Session artifact directories shared by persistence backends. @module */
/**
* Encode an arbitrary string as a single safe path segment, injectively over ALL JS (UTF-16)
* strings — including lone surrogates. A {@link SessionId} is an unvalidated branded string,
* so this neutralizes `../`, absolute paths, NUL, and separators before any filesystem use.
* Safe code units remain literal; every other unit, including `~`, becomes
* `~XXXX`. Operating on code units preserves lone surrogates, while special-
* casing `.` and `..` prevents traversal by an otherwise safe whole segment.
*
* @param raw - the string to encode; must be non-empty (throws on `''`).
* @returns the escaped single path segment, decodable back to `raw`.
*/
function encodeSegment(raw) {
	if (raw.length === 0) throw new Error("cannot encode an empty path segment");
	if (raw === ".") return "~002E";
	if (raw === "..") return "~002E~002E";
	let out = "";
	for (let i = 0; i < raw.length; i++) {
		const code = raw.charCodeAt(i);
		const ch = String.fromCharCode(code);
		if (ch !== "~" && /^[A-Za-z0-9._-]$/.test(ch)) out += ch;
		else out += "~" + code.toString(16).toUpperCase().padStart(4, "0");
	}
	return out;
}
/**
* Build the readable directory key for a project path.
* Filesystem separators and drive separators become `-`; unsafe code units use
* the same `~XXXX` escape as session ids. The key is bounded for filesystem
* component limits. Separator replacement and truncation are intentionally
* lossy, following the common human-navigable project-directory convention.
* @param cwd - the session's project directory.
* @returns a single filesystem-safe project directory name.
*/
function projectKey(cwd) {
	if (cwd.length === 0) throw new Error("cannot encode an empty project path");
	let readable = "";
	let separatorRun = false;
	for (let i = 0; i < cwd.length; i++) {
		const code = cwd.charCodeAt(i);
		const ch = String.fromCharCode(code);
		if (ch === "/" || ch === "\\" || ch === ":") {
			if (!separatorRun) readable += "-";
			separatorRun = true;
		} else if (ch !== "~" && /^[A-Za-z0-9._-]$/.test(ch)) {
			readable += ch;
			separatorRun = false;
		} else {
			readable += "~" + code.toString(16).toUpperCase().padStart(4, "0");
			separatorRun = false;
		}
	}
	return `--${(readable.replace(/^-+/, "") || "root").slice(0, 251)}--`;
}
/**
* The configured root's human-navigable project directory. A configured root
* may be local or shared; this grouping does not prescribe its deployment.
* @param root - the backend's session root directory.
* @param cwd - the session's project directory; `undefined` selects `_no-cwd`.
* @returns the project directory path under `root`.
*/
function projectDir(root, cwd) {
	if (cwd === void 0) return join(root, "_no-cwd");
	return join(root, projectKey(cwd));
}
/**
* The directory owned by one session and available for future session-local
* artifacts.
* @param root - the backend's session root directory.
* @param cwd - the session's project directory.
* @param id - the session id, encoded to one safe path segment.
* @returns the session directory beneath its project directory.
*/
function sessionDir(root, cwd, id) {
	return join(projectDir(root, cwd), encodeSegment(id));
}
//#endregion
//#region lib/types/frame.js
/**
* Frame encoding for stored event batches: one durable write stores one frame
* holding its events as JSON lines, Zstandard-compressed when the store's
* compression is `zstd` and the frame shrinks, otherwise as UTF-8 text. Rows
* compress together, so a frame of many events reaches the ratio of a
* compressed log file, while a frame of one event costs no more than storing
* it raw. @module
*/
const decompress = promisify(zstdDecompress);
/**
* Zstandard level for stored frames: the format default, chosen for decode
* speed on the read path; a level change needs no schema change because every
* frame is self-describing.
*/
const ZSTD_LEVEL = 3;
const ZSTD_OPTIONS = { params: { [constants.ZSTD_c_compressionLevel]: ZSTD_LEVEL } };
/**
* Encode one batch of event JSON texts as a frame. Synchronous: a batch costs
* milliseconds at most, and callers yield between batches of a long import.
* @param lines - the batch's events, each serialized as one JSON text without newlines.
* @param compression - `zstd` compresses when that is smaller; `none` stores the text.
* @returns the frame to store.
*/
function encodeFrame(lines, compression) {
	const utf8 = Buffer.from(lines.join("\n"), "utf8");
	if (compression === "zstd") {
		const frame = zstdCompressSync(utf8, ZSTD_OPTIONS);
		if (frame.length < utf8.length) return {
			codec: 1,
			bytes: frame,
			count: lines.length
		};
	}
	return {
		codec: 0,
		bytes: utf8,
		count: lines.length
	};
}
/**
* Decode one stored frame back to its event JSON texts. A compressed frame
* decompresses on the libuv thread pool, so callers may decode several frames
* concurrently; a text frame decodes inline.
* @param codec - the frame's stored codec.
* @param bytes - the frame's stored bytes.
* @returns the JSON text of each event, in sequence order.
* @throws {RangeError} for an unknown codec; a corrupt frame rejects with the Zstandard error.
*/
async function decodeFrame(codec, bytes) {
	switch (codec) {
		case 0: return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("utf8").split("\n");
		case 1: return (await decompress(bytes)).toString("utf8").split("\n");
		default: throw new RangeError(`unknown SQLite frame codec ${String(codec)}`);
	}
}
const APPLICATION_ID = 1146310723;
const SQLITE_BUSY = 5, SQLITE_CORRUPT = 11, SQLITE_NOTADB = 26;
/**
* Internal scheduling constant, not deployment configuration: frames decoded
* concurrently on the thread pool between two event-loop yields of a read.
*/
const READ_DECODE_GROUP_FRAMES = 8;
/** SQLite busy handler wait for a locked database before an operation fails; a protocol constant shared by every opener. */
const BUSY_TIMEOUT_MS = 5e3;
/** Maximum intentional wait before a routed live session batch starts writing; matches the JSONL backend. */
const LIVE_WRITE_BATCH_MAX_DELAY_MS = 200;
/** Admitted live events that start a write before the delay elapses, bounding one handle's batch. */
const LIVE_WRITE_BATCH_MAX_EVENTS = 256;
/**
* Internal scheduling constant, not deployment configuration: events one group
* commit holds before later batches wait for the next group, bounding the
* synchronous transaction that every writer's checkpoint shares.
*/
const COMMIT_GROUP_MAX_EVENTS = 1024;
const segmentId = (value) => brandString(value);
const metadata = z$1.object({
	header: z$1.string(),
	event_count: z$1.number().int().nonnegative(),
	base_seq: z$1.number().int().nonnegative(),
	tail_segment_uuid: z$1.string().transform(segmentId),
	inherited_count: z$1.number().int().nonnegative()
});
const traceIdentity = z$1.object({ trace_uuid: z$1.string().transform(SessionId) });
const frameRow = z$1.object({
	start_seq: z$1.number().int().nonnegative(),
	end_seq: z$1.number().int().positive(),
	codec: z$1.number().int(),
	payload: z$1.instanceof(Uint8Array)
});
const TRACE_METADATA_SQL = `SELECT t.trace_uuid, header, tail_segment_uuid, inherited_count, base_seq,
  base_seq + COALESCE((SELECT end_seq FROM frames WHERE segment_uuid = s.segment_uuid ORDER BY start_seq DESC LIMIT 1), 0) AS event_count
  FROM traces t LEFT JOIN segments s ON s.segment_uuid = t.tail_segment_uuid`;
const segmentFields = {
	segment_uuid: z$1.string().transform(segmentId),
	event_count: z$1.number().int().nonnegative()
};
const segmentRow = z$1.union([z$1.object({
	...segmentFields,
	parent_segment_uuid: z$1.null(),
	parent_end_seq: z$1.null(),
	base_seq: z$1.literal(0)
}), z$1.object({
	...segmentFields,
	parent_segment_uuid: z$1.string().transform(segmentId),
	parent_end_seq: z$1.number().int().nonnegative(),
	base_seq: z$1.number().int().nonnegative()
})]);
/**
* Whether a filesystem rejection reports a missing path.
* @param error - rejected value from a `node:fs` operation.
* @returns true for `ENOENT`.
*/
function isAbsent(error) {
	return error !== null && typeof error === "object" && "code" in error && error.code === "ENOENT";
}
/** Normalize one rejected value for error causes and close-failure aggregation. */
function asError(error) {
	/* v8 ignore next -- rejected values are normally Error; normalize a hostile rejection. */
	return error instanceof Error ? error : new Error(String(error));
}
/**
* Build the provider-wide refusal after a transaction whose commit state cannot be known.
* @param cause - the failed COMMIT or ROLLBACK, with the original operation failure when present.
* @returns the error every later SQLite operation of this store rejects with.
*/
function unknownOutcome(cause) {
	return new HarnessError("SQLite transaction outcome is unknown; Segment storage is unusable until the session persistence plugin restarts", "SESSION_STORAGE_UNKNOWN", { cause });
}
/** Trace persistence over private predecessor-linked Segments in one SQLite database. */
var SqliteStore = class {
	/** Absolute database path, recorded in routing records. */
	path;
	legacyRoot;
	compression;
	frameEvents;
	published;
	acquireCreationLease;
	report;
	pendingCreates = /* @__PURE__ */ new Map();
	creating = /* @__PURE__ */ new Set();
	directorySyncs = /* @__PURE__ */ new Set();
	statements = /* @__PURE__ */ new Map();
	ready;
	closing;
	failure;
	chains = /* @__PURE__ */ new Map();
	handles = /* @__PURE__ */ new Set();
	writers = /* @__PURE__ */ new Map();
	/** Appended batches awaiting the next group commit, in arrival order. */
	commitQueue = [];
	commitDrain;
	constructor(options) {
		this.path = options.path;
		this.legacyRoot = options.legacyRoot;
		this.compression = options.compression;
		this.frameEvents = options.frameEvents;
		this.published = options.publish;
		this.acquireCreationLease = options.acquireCreationLease;
		this.report = options.report;
	}
	corruption(context, error) {
		return new SessionPersistenceCorruptionError(context, { cause: asError(error) });
	}
	parseHeader(id, text) {
		let value;
		try {
			value = JSON.parse(text);
		} catch (error) {
			throw this.corruption(`session "${id}": stored SQLite header is not valid JSON`, error);
		}
		const version = typeof value === "object" && value !== null && !Array.isArray(value) ? value.version : void 0;
		if (typeof version !== "number" || !Number.isSafeInteger(version)) throw new SessionPersistenceCorruptionError(`session "${id}": stored SQLite header has no valid version`, { cause: /* @__PURE__ */ new TypeError("missing or invalid session version") });
		if (version !== SESSION_FORMAT_VERSION) throw new SessionFormatUnsupportedError(sessionFormatVersionRefusal(id, version));
		try {
			return decodeHeader(value);
		} catch (error) {
			throw this.corruption(`session "${id}": stored SQLite header is invalid`, error);
		}
	}
	database() {
		if (this.failure !== void 0) return Promise.reject(this.failure);
		return this.ready ??= this.initialize().catch((error) => {
			this.ready = void 0;
			throw error;
		});
	}
	/**
	* Refuse to use or create a database while routing records claim one that is missing.
	* @returns resolves when the database file exists or no routing record requires it.
	*/
	async assertRoutingDatabase() {
		if (this.ready !== void 0 || await this.databaseFileExists()) return;
		let records;
		try {
			records = await readdir(join(this.legacyRoot, ".segments"));
		} catch (error) {
			if (isAbsent(error)) return;
			throw error;
		}
		if (!records.some((record) => record.endsWith(".json"))) return;
		if (await this.databaseFileExists()) return;
		throw new HarnessError("The Segment database is missing but routing records remain; restore the database before using Sessions", "SESSION_STORAGE_MISSING");
	}
	async initialize() {
		await this.assertRoutingDatabase();
		await this.ensureDirectory(dirname(this.path));
		await this.ensureDirectory(join(this.legacyRoot, ".segments"));
		try {
			await (await open(this.path, "wx", 384)).close();
		} catch (error) {
			if (error === null || typeof error !== "object" || !("code" in error) || error.code !== "EEXIST") throw error;
		}
		const { DatabaseSync } = await import("node:sqlite");
		let db;
		try {
			const opened = new DatabaseSync(this.path, { timeout: BUSY_TIMEOUT_MS });
			db = opened;
			opened.exec("PRAGMA foreign_keys = ON; PRAGMA synchronous = FULL;");
			const deadline = performance.now() + BUSY_TIMEOUT_MS;
			for (;;) try {
				opened.exec("PRAGMA journal_mode = WAL");
				break;
			} catch (error) {
				const code = error?.errcode;
				if (typeof code !== "number" || (code & 255) !== SQLITE_BUSY || performance.now() >= deadline) throw error;
				await setImmediate();
			}
			this.transaction(opened, () => {
				const current = this.schemaState(opened);
				if (current.version === 0 && current.application === 0) {
					if (opened.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all().length !== 0) throw new HarnessError("Refusing an unrelated SQLite database", "SESSION_STORAGE_FORMAT");
					this.createSchema(opened);
				} else if (current.version !== 1 || current.application !== APPLICATION_ID) throw new HarnessError("Unsupported SQLite persistence schema; database left intact", "SESSION_STORAGE_FORMAT");
			});
			return opened;
		} catch (error) {
			db?.close();
			if (error instanceof HarnessError || error instanceof SessionPersistenceCorruptionError || error instanceof SessionFormatUnsupportedError) throw error;
			if (error !== null && typeof error === "object" && "errcode" in error && typeof error.errcode === "number" && [SQLITE_CORRUPT, SQLITE_NOTADB].includes(error.errcode & 255)) throw this.corruption(`SQLite persistence database "${this.path}" is unreadable`, error);
			throw error;
		}
	}
	/** Persist newly created directory entries, retaining unfinished synchronization for initialization retries. */
	async ensureDirectory(target) {
		/* v8 ignore start -- Windows uses write-through directory publication instead of directory fsync. */
		if (process.platform === "win32") return ensureDurableDirectoryWin32(target);
		/* v8 ignore stop */
		/* v8 ignore start -- Windows cannot fsync directory handles; its write-through publication returns above. */
		const firstCreated = await mkdir(target, {
			recursive: true,
			mode: 448
		});
		if (firstCreated !== void 0) for (let current = resolve(target);; current = dirname(current)) {
			this.directorySyncs.add(dirname(current));
			if (current === resolve(firstCreated)) break;
		}
		for (const directory of this.directorySyncs) {
			const parent = await open(directory, "r");
			try {
				await parent.sync();
			} finally {
				await parent.close();
			}
			this.directorySyncs.delete(directory);
		}
		/* v8 ignore stop */
	}
	schemaState(db) {
		return {
			version: z$1.object({ user_version: z$1.number() }).parse(db.prepare("PRAGMA user_version").get()).user_version,
			application: z$1.object({ application_id: z$1.number() }).parse(db.prepare("PRAGMA application_id").get()).application_id
		};
	}
	createSchema(db) {
		db.exec(`CREATE TABLE segments (
      segment_uuid TEXT PRIMARY KEY, parent_segment_uuid TEXT REFERENCES segments(segment_uuid), parent_end_seq INTEGER,
      base_seq INTEGER NOT NULL CHECK(base_seq >= 0),
      CHECK((parent_segment_uuid IS NULL AND parent_end_seq IS NULL AND base_seq = 0)
        OR (parent_segment_uuid IS NOT NULL AND parent_end_seq IS NOT NULL AND parent_end_seq >= 0 AND parent_segment_uuid != segment_uuid))
    ) STRICT;
    CREATE TABLE traces (
      trace_uuid TEXT PRIMARY KEY, header TEXT NOT NULL,
      tail_segment_uuid TEXT NOT NULL REFERENCES segments(segment_uuid),
      inherited_count INTEGER NOT NULL CHECK(inherited_count >= 0)
    ) STRICT;
    CREATE UNIQUE INDEX exclusive_trace_head ON traces(tail_segment_uuid);
    CREATE TABLE frames (
      segment_uuid TEXT NOT NULL REFERENCES segments(segment_uuid),
      start_seq INTEGER NOT NULL CHECK(start_seq >= 0), end_seq INTEGER NOT NULL CHECK(end_seq > start_seq),
      codec INTEGER NOT NULL CHECK(codec IN (0, 1)), payload BLOB NOT NULL, PRIMARY KEY(segment_uuid, start_seq)
    ) STRICT;
    CREATE TRIGGER frames_no_update BEFORE UPDATE ON frames BEGIN SELECT RAISE(ABORT, 'frames are append-only'); END;
    CREATE TRIGGER frames_no_delete BEFORE DELETE ON frames BEGIN SELECT RAISE(ABORT, 'frames are append-only'); END;
    CREATE TRIGGER segments_no_reparent BEFORE UPDATE OF parent_segment_uuid, parent_end_seq, base_seq ON segments
      BEGIN SELECT RAISE(ABORT, 'segment ancestry is immutable'); END;
    PRAGMA application_id = ${APPLICATION_ID}; PRAGMA user_version = 1;`);
		this.createAncestrySchema(db);
	}
	/** Maintain immutable ancestor ranges in the same transaction as each new Segment. */
	createAncestrySchema(db) {
		db.exec(`CREATE TABLE segment_ancestors (
      segment_uuid TEXT NOT NULL REFERENCES segments(segment_uuid),
      ancestor_uuid TEXT NOT NULL REFERENCES segments(segment_uuid),
      end_seq INTEGER NOT NULL CHECK(end_seq >= 0),
      PRIMARY KEY(segment_uuid, ancestor_uuid), CHECK(segment_uuid != ancestor_uuid)
    ) STRICT, WITHOUT ROWID;
    CREATE TRIGGER segments_index_ancestors AFTER INSERT ON segments WHEN NEW.parent_segment_uuid IS NOT NULL BEGIN
      INSERT INTO segment_ancestors VALUES (NEW.segment_uuid, NEW.parent_segment_uuid, NEW.parent_end_seq);
      INSERT INTO segment_ancestors SELECT NEW.segment_uuid, ancestor_uuid, end_seq
        FROM segment_ancestors WHERE segment_uuid = NEW.parent_segment_uuid;
    END;
    CREATE TRIGGER ancestors_no_update BEFORE UPDATE ON segment_ancestors
      BEGIN SELECT RAISE(ABORT, 'segment ancestry is immutable'); END;
    CREATE TRIGGER ancestors_no_delete BEFORE DELETE ON segment_ancestors
      BEGIN SELECT RAISE(ABORT, 'segment ancestry is immutable'); END;`);
	}
	transaction(db, operation, mode = "IMMEDIATE") {
		this.assertHealthy();
		db.exec(`BEGIN ${mode}`);
		let result;
		try {
			result = operation();
		} catch (error) {
			try {
				if (db.isTransaction) db.exec("ROLLBACK");
			} catch (rollbackError) {
				this.failure = unknownOutcome(new AggregateError([error, rollbackError], "SQLite operation and rollback failed"));
				throw this.failure;
			}
			throw error;
		}
		try {
			db.exec("COMMIT");
			return result;
		} catch (commitError) {
			this.failure = unknownOutcome(commitError);
			try {
				if (db.isTransaction) db.exec("ROLLBACK");
			} catch (rollbackError) {
				this.failure = unknownOutcome(new AggregateError([commitError, rollbackError], "SQLite COMMIT and ROLLBACK failed"));
			}
			throw this.failure;
		}
	}
	assertHealthy() {
		if (this.failure !== void 0) throw this.failure;
	}
	check() {
		if (this.closing !== void 0) throw new HarnessError("SQLite persistence is closing", "SESSION_STORAGE_CLOSED");
		this.assertHealthy();
	}
	statement(db, sql) {
		let statement = this.statements.get(sql);
		if (statement === void 0) {
			statement = db.prepare(sql);
			this.statements.set(sql, statement);
		}
		return statement;
	}
	row(db, id) {
		this.assertHealthy();
		const raw = this.statement(db, `${TRACE_METADATA_SQL} WHERE t.trace_uuid = ?`).get(id);
		if (raw === void 0) return void 0;
		return this.parseMetadata(raw, id);
	}
	parseMetadata(raw, id) {
		try {
			return metadata.parse(raw);
		} catch (error) {
			throw this.corruption(`session "${id}": stored SQLite trace metadata is invalid`, error);
		}
	}
	segment(db, id) {
		const row = this.statement(db, "SELECT s.*, COALESCE((SELECT end_seq FROM frames WHERE segment_uuid = s.segment_uuid ORDER BY start_seq DESC LIMIT 1), 0) AS event_count FROM segments s WHERE segment_uuid = ?").get(id);
		if (row === void 0) throw new HarnessError("Trace references a missing segment", "SESSION_STORAGE_CORRUPT");
		try {
			return segmentRow.parse(row);
		} catch (error) {
			throw this.corruption(`stored SQLite segment "${id}" metadata is invalid`, error);
		}
	}
	/** Fetch indexed ancestor metadata together, retaining the authoritative chain checks during reads. */
	parents(db, id, offset, nodes) {
		const rows = this.statement(db, `SELECT s.*, COALESCE((SELECT end_seq FROM frames WHERE segment_uuid = s.segment_uuid ORDER BY start_seq DESC LIMIT 1), 0) AS event_count FROM segment_ancestors a
      JOIN segments s ON s.segment_uuid = a.ancestor_uuid
      WHERE a.segment_uuid = ? AND (s.base_seq > ? OR s.base_seq + a.end_seq > ?)`).all(id, offset, offset);
		for (const row of rows) {
			let parsed;
			try {
				parsed = segmentRow.parse(row);
			} catch (error) {
				throw this.corruption("Stored SQLite predecessor metadata is invalid", error);
			}
			nodes.set(parsed.segment_uuid, parsed);
		}
	}
	newSegment(db, id, parent, end) {
		const base = parent === void 0 ? 0 : parent.base_seq + end;
		this.statement(db, "INSERT INTO segments VALUES (?, ?, ?, ?)").run(id, parent?.segment_uuid ?? null, parent === void 0 ? null : end, base);
	}
	insertTrace(db, header, head, inheritedCount, frames) {
		this.statement(db, "INSERT INTO traces VALUES (?, ?, ?, ?)").run(header.id, JSON.stringify(header), head, inheritedCount);
		this.insertFrames(db, head, 0, frames);
	}
	/** Store consecutive frames from `start`; the last frame's end becomes the Segment's event count. */
	insertFrames(db, segment, start, frames) {
		const insert = this.statement(db, "INSERT INTO frames (segment_uuid, start_seq, end_seq, codec, payload) VALUES (?, ?, ?, ?, ?)");
		let seq = start;
		for (const frame of frames) {
			insert.run(segment, seq, seq + frame.count, frame.codec, frame.bytes);
			seq += frame.count;
		}
	}
	/** Serialize and compress a batch before its transaction: one frame per chunk, yielding between chunks of a long batch. */
	async encodeBatch(batch) {
		const frames = [];
		for (let start = 0; start < batch.length; start += this.frameEvents) {
			if (start > 0) await setImmediate();
			frames.push(encodeFrame(batch.slice(start, start + this.frameEvents).map((event) => JSON.stringify(event)), this.compression));
		}
		return frames;
	}
	/**
	* Locate the Segment a fork of `source` at `end` attaches to, through the ancestor index rather than the parent chain.
	* Fork creation is the consumer; `end` never exceeds the source event count.
	* @param db - open database inside the caller's transaction.
	* @param source - forked Trace metadata.
	* @param end - exclusive logical prefix length shared with the source.
	* @returns the attachment Segment and the prefix length within it; no Segment for an empty prefix.
	*/
	cut(db, source, end) {
		if (end === 0) return { end: 0 };
		const tail = this.segment(db, source.tail_segment_uuid);
		if (end >= tail.base_seq) return {
			parent: tail,
			end: end - tail.base_seq
		};
		const raw = this.statement(db, `SELECT s.*, a.end_seq AS visible_end, COALESCE((SELECT end_seq FROM frames WHERE segment_uuid = s.segment_uuid ORDER BY start_seq DESC LIMIT 1), 0) AS event_count FROM segment_ancestors a
      JOIN segments s ON s.segment_uuid = a.ancestor_uuid
      WHERE a.segment_uuid = ? AND s.base_seq <= ? ORDER BY s.base_seq DESC, a.end_seq DESC LIMIT 1`).get(tail.segment_uuid, end);
		if (raw === void 0) throw new HarnessError("Invalid Trace segment chain", "SESSION_STORAGE_CORRUPT");
		let parent, visible;
		try {
			parent = segmentRow.parse(raw);
			visible = z$1.object({ visible_end: z$1.number().int().nonnegative() }).parse(raw).visible_end;
		} catch (error) {
			throw this.corruption("Stored SQLite predecessor metadata is invalid", error);
		}
		const within = end - parent.base_seq;
		if (within > visible || within > parent.event_count) throw new HarnessError("Invalid segment offset", "SESSION_STORAGE_CORRUPT");
		return {
			parent,
			end: within
		};
	}
	/**
	* Reserve a fresh Trace, or commit fork history and its shared prefix in one transaction.
	* @param header - loop-owned metadata.
	* @param options - optional cancellation, logical inherited count, and selected fork history.
	* @returns exclusive in-process write handle.
	*/
	async create(header, options) {
		this.check();
		options?.signal?.throwIfAborted();
		const meta = materializeHeader(header, options?.inheritedEventCount);
		const inheritedCount = options?.inheritedEventCount ?? 0;
		if (this.creating.has(meta.id) || this.pendingCreates.has(meta.id) || this.writers.has(meta.id)) throw new SessionAlreadyExistsError(meta.id);
		this.creating.add(meta.id);
		try {
			if (await this.stat(meta.id) !== void 0) throw new SessionAlreadyExistsError(meta.id);
			await this.assertRoutingDatabase();
			this.check();
			options?.signal?.throwIfAborted();
			if (options?.parentSource !== void 0) return await this.createFork(meta, inheritedCount, options.parentSource, options.signal);
			this.pendingCreates.set(meta.id, {
				header: meta,
				inheritedCount,
				head: segmentId(randomUUID())
			});
			return await this.admit(meta, "write", inheritedCount, true);
		} catch (error) {
			this.pendingCreates.delete(meta.id);
			throw error;
		} finally {
			this.creating.delete(meta.id);
		}
	}
	/** Share the parent's persisted prefix and commit the child's remaining events under one creation lease. */
	async createFork(header, inheritedCount, source, signal) {
		const writer = this.writers.get(source.sessionId);
		if (writer !== void 0) await (writer.closeCompletion ?? writer.flush());
		signal?.throwIfAborted();
		const events = materializeAppendBatch(source.events.slice(source.endSeq));
		assertContiguous(header.id, events, source.endSeq);
		const frames = await this.encodeBatch(events);
		const handle = await this.admit(header, "write", inheritedCount, false, await this.acquireWriteLease(header, true));
		try {
			const db = await this.database();
			this.check();
			signal?.throwIfAborted();
			this.transaction(db, () => {
				if (this.row(db, header.id) !== void 0) throw new SessionAlreadyExistsError(header.id);
				const parent = this.row(db, source.sessionId);
				if (parent === void 0) throw new SessionPersistenceNotFoundError(source.sessionId);
				if (source.endSeq > parent.event_count) throw new HarnessError(`Parent Session "${source.sessionId}" is not persisted through ${source.endSeq} events`, "SESSION_FORK_PREFIX_NOT_PERSISTED");
				const cut = this.cut(db, parent, source.endSeq);
				const head = segmentId(randomUUID());
				this.newSegment(db, head, cut.parent, cut.end);
				this.insertTrace(db, header, head, inheritedCount, frames);
			});
			await this.route(header.id);
			return handle;
		} catch (error) {
			try {
				await handle.close();
			} catch (closeError) {
				throw new AggregateError([error, closeError], "Fork creation and handle cleanup failed");
			}
			throw error;
		}
	}
	/**
	* Acquire a handle; a write open reads the stored log once to validate it before the restore read.
	* @param id - trace_uuid identifying the event list.
	* @param access - read or in-process exclusive write access.
	* @param signal - optional cancellation.
	* @param ownership - optional import lease, transferred only to a successful write open.
	* @returns handle over the original stored identity.
	*/
	async open(id, access, signal, ownership) {
		this.check();
		signal?.throwIfAborted();
		if (access === "read") await this.writers.get(id)?.closeCompletion;
		this.check();
		signal?.throwIfAborted();
		const pending = this.pendingCreates.get(id);
		if (pending !== void 0) return this.admit(pending.header, access, pending.inheritedCount);
		if (!await this.exists()) throw new SessionPersistenceNotFoundError(id);
		const db = await this.database();
		this.check();
		signal?.throwIfAborted();
		const row = this.row(db, id);
		if (row === void 0) throw new SessionPersistenceNotFoundError(id);
		const header = this.parseHeader(id, row.header);
		if (header.id !== id) throw new HarnessError("SQLite Trace identity mismatch", "SESSION_STORAGE_CORRUPT");
		const handle = await this.admit(header, access, row.inherited_count, false, ownership);
		try {
			signal?.throwIfAborted();
			if (access === "write") handle.prime(await this.read(handle.header, 0, Number.MAX_SAFE_INTEGER));
			signal?.throwIfAborted();
		} catch (error) {
			try {
				await handle.close();
			} catch (closeError) {
				throw new AggregateError([error, closeError], "SQLite open and handle cleanup failed");
			}
			throw error;
		}
		return handle;
	}
	/**
	* Claim existing Session ownership for a legacy import and its subsequent write open.
	* @param header - legacy metadata identifying the artifact lock.
	* @returns database and artifact leases, retained until release or successful write-open transfer.
	*/
	acquireSessionLease(header) {
		this.check();
		return this.acquireWriteLease(header, false);
	}
	/**
	* Import a validated legacy log as one independent root Segment under caller-held Session ownership.
	* A transaction failure leaves no partial Session; publication failure leaves the committed row authoritative.
	* @param header - current logical metadata decoded by the legacy reader.
	* @param inheritedCount - exact logical inheritance count from the legacy header.
	* @param events - complete, contiguous legacy prefix without consumer-generated repairs.
	* @param signal - cancellation checked before the synchronous transaction.
	*/
	async importLegacy(header, inheritedCount, events, signal) {
		this.check();
		signal?.throwIfAborted();
		const storedHeader = materializeHeader(header, inheritedCount);
		const batch = materializeAppendBatch(events);
		assertContiguous(header.id, batch, 0);
		const frames = await this.encodeBatch(batch);
		const db = await this.database();
		this.check();
		signal?.throwIfAborted();
		this.transaction(db, () => {
			if (this.row(db, header.id) !== void 0) throw new SessionAlreadyExistsError(header.id);
			const head = segmentId(randomUUID());
			this.newSegment(db, head, void 0, 0);
			this.insertTrace(db, storedHeader, head, inheritedCount, frames);
		});
		await this.route(header.id);
	}
	/** Publish routing after a commit; the committed rows stay authoritative when publication fails. */
	async route(id) {
		try {
			await this.published(id);
		} catch (error) {
			throw new HarnessError("Session history committed, but routing publication failed; close and reopen the Session", "SESSION_STORAGE_PUBLICATION", { cause: error });
		}
	}
	/** Hold both database-wide Session ownership and the root's artifact/creation guards. */
	async acquireWriteLease(header, created) {
		await this.database();
		const directory = join(`${await realpath(this.path)}.session-locks`, createHash("sha256").update(header.id).digest("hex"));
		const shared = await SessionWriteLease.acquire(directory, header.id);
		let artifact;
		try {
			artifact = created ? await this.acquireCreationLease(header) : await SessionWriteLease.acquire(sessionDir(this.legacyRoot, header.cwd, header.id), header.id);
		} catch (error) {
			try {
				await shared.release();
			} catch (releaseError) {
				throw new AggregateError([error, releaseError], "SQLite write ownership acquisition and rollback failed");
			}
			throw error;
		}
		return { release: async () => {
			const failures = (await Promise.allSettled([artifact.release(), shared.release()])).filter((result) => result.status === "rejected").map((result) => result.reason);
			if (failures.length > 1) throw new AggregateError(failures, "SQLite write ownership release failed");
			if (failures.length === 1) throw failures[0];
		} };
	}
	/**
	* Admit a handle. A write open takes the cross-process lease now; a created Session takes it
	* immediately before its first commit, so an unused create leaves no filesystem footprint.
	*/
	async admit(header, access, inheritedCount = 0, created = false, ownership) {
		if (access === "write" && this.writers.has(header.id)) throw new SessionAlreadyOwnedError(header.id);
		let lease = access === "write" && !created ? ownership ?? await this.acquireWriteLease(header, false) : void 0;
		try {
			this.check();
			const handle = new SqliteSessionHandle(header, access, this, async () => {
				this.handles.delete(handle);
				if (![...this.handles].some((active) => active.id === header.id)) this.chains.delete(header.id);
				if (access === "write") {
					this.writers.delete(header.id);
					this.pendingCreates.delete(header.id);
				}
				await lease?.release();
			}, async () => {
				lease ??= await this.acquireWriteLease(header, true);
			}, () => {
				this.assertHealthy();
			}, SessionLogOffset(inheritedCount));
			this.handles.add(handle);
			if (access === "write") this.writers.set(header.id, handle);
			return handle;
		} catch (error) {
			await lease?.release();
			throw error;
		}
	}
	/**
	* Read only the requested indexed list slice, validating the decoded event vocabulary.
	* @param header - selected Trace metadata.
	* @param offset - first sequence.
	* @param length - maximum number of events.
	* @returns independently owned event slice.
	*/
	async read(header, offset, length) {
		this.assertHealthy();
		if (this.pendingCreates.has(header.id)) return [];
		const db = await this.database();
		const stored = this.transaction(db, () => {
			const meta = this.row(db, header.id);
			if (meta === void 0) throw new SessionPersistenceNotFoundError(header.id);
			let cached = this.chains.get(header.id);
			if (cached === void 0 || cached.head !== meta.tail_segment_uuid) {
				cached = {
					head: meta.tail_segment_uuid,
					nodes: /* @__PURE__ */ new Map()
				};
				this.chains.set(header.id, cached);
			}
			const visited = /* @__PURE__ */ new Set(), ranges = [];
			let current = this.segment(db, meta.tail_segment_uuid), end = meta.event_count - current.base_seq;
			cached.nodes.set(current.segment_uuid, current);
			for (;;) {
				if (visited.has(current.segment_uuid) || end < 0 || end > current.event_count) throw new HarnessError("Invalid Trace segment chain", "SESSION_STORAGE_CORRUPT");
				visited.add(current.segment_uuid);
				ranges.push({
					segment: current,
					end
				});
				if (current.parent_segment_uuid === null || current.base_seq <= offset) break;
				const child = current;
				if (!cached.nodes.has(child.parent_segment_uuid)) this.parents(db, child.segment_uuid, offset, cached.nodes);
				current = cached.nodes.get(child.parent_segment_uuid) ?? this.segment(db, child.parent_segment_uuid);
				cached.nodes.set(current.segment_uuid, current);
				end = child.parent_end_seq;
				if (current.base_seq + end !== child.base_seq) throw new HarnessError("Invalid segment offset", "SESSION_STORAGE_CORRUPT");
			}
			const frames = [];
			const stop = offset + Math.min(length, Math.max(0, meta.event_count - offset));
			const select = this.statement(db, `SELECT start_seq, end_seq, codec, payload FROM frames
        WHERE segment_uuid = ? AND end_seq > ? AND start_seq < ? ORDER BY start_seq`);
			for (const { segment, end } of ranges.reverse()) {
				const start = Math.max(0, offset - segment.base_seq), finish = Math.min(end, stop - segment.base_seq);
				if (finish <= start) continue;
				let expected = start;
				for (const row of select.all(segment.segment_uuid, start, finish)) {
					const frame = frameRow.safeParse(row);
					if (!frame.success) throw this.corruption(`session "${header.id}": stored SQLite frame is invalid`, frame.error);
					if (frame.data.start_seq > expected) break;
					const until = Math.min(finish, frame.data.end_seq);
					frames.push({
						codec: frame.data.codec,
						bytes: frame.data.payload,
						skip: expected - frame.data.start_seq,
						take: until - expected
					});
					expected = until;
				}
				if (expected !== finish) throw new HarnessError("SQLite segment is incomplete", "SESSION_STORAGE_CORRUPT");
			}
			return {
				frames,
				inheritedCount: meta.inherited_count,
				complete: offset === 0 && stop === meta.event_count
			};
		}, "DEFERRED");
		const decoded = [];
		for (let group = 0; group < stored.frames.length; group += READ_DECODE_GROUP_FRAMES) {
			if (group > 0) await setImmediate();
			const frames = stored.frames.slice(group, group + READ_DECODE_GROUP_FRAMES);
			const texts = await Promise.all(frames.map(async (frame, index) => {
				try {
					return await decodeFrame(frame.codec, frame.bytes);
				} catch (error) {
					throw this.corruption(`session "${header.id}": stored frame holding event ${offset + decoded.length + index} cannot be decoded`, error);
				}
			}));
			for (const [index, lines] of texts.entries()) {
				const frame = frames[index];
				/* v8 ignore next -- a frame group only holds the frames it was built from. */
				if (frame === void 0) continue;
				if (lines.length < frame.skip + frame.take) throw new HarnessError("SQLite frame is shorter than its recorded range", "SESSION_STORAGE_CORRUPT");
				for (const text of lines.slice(frame.skip, frame.skip + frame.take)) try {
					decoded.push(decodeEvent(JSON.parse(text)));
				} catch (error) {
					if (error instanceof SessionFormatUnsupportedMigrationError) throw new SessionFormatUnsupportedError(error.message);
					throw this.corruption(`session "${header.id}": stored event at index ${offset + decoded.length} is invalid`, error);
				}
			}
		}
		if (stored.complete) try {
			restoreReleasedV4Artifact({
				header: {
					...header,
					delegationDepth: header.delegationDepth ?? 0
				},
				inheritedEventCount: stored.inheritedCount,
				events: decoded
			}, KNOWN_SESSION_EVENT_TYPES);
		} catch (error) {
			if (error instanceof SessionFormatUnsupportedMigrationError) throw new SessionFormatUnsupportedError(error.message);
			throw this.corruption(`session "${header.id}": stored V4 relationships are invalid`, error);
		}
		const events = validateStoredEvents(header, decoded, {
			kind: "sqlite",
			path: this.path
		});
		assertContiguous(header.id, events, offset);
		return events;
	}
	/**
	* Insert a new suffix atomically; recover the append position through the event index without updating metadata counters.
	* @param header - selected Trace metadata.
	* @param batch - independently materialized new events.
	*/
	async append(header, batch) {
		const db = await this.database();
		const frames = await this.encodeBatch(batch);
		await new Promise((resolve, reject) => {
			this.commitQueue.push({
				header,
				batch,
				frames,
				resolve,
				reject
			});
			this.scheduleCommits(db);
		});
	}
	/** Start draining queued batches unless a drain is running; a finished drain restarts for batches queued meanwhile. */
	scheduleCommits(db) {
		if (this.commitDrain !== void 0) return;
		this.commitDrain = this.drainCommits(db).finally(() => {
			this.commitDrain = void 0;
			if (this.commitQueue.length > 0) this.scheduleCommits(db);
		});
	}
	/**
	* Commit queued batches a group at a time. The yield before each group lets batches that other writers
	* append in the same turn share one transaction, so a checkpoint costs one commit and one fsync per group
	* rather than per writer, and it returns the process to its I/O phase between commits; a lone writer pays
	* the same single yield per commit. A batch that fails on its own terms rolls back to its savepoint and
	* rejects alone; an error that ends the whole transaction rejects every batch of the group, and each
	* handle retains its batch for retry.
	*/
	async drainCommits(db) {
		while (this.commitQueue.length > 0) {
			await setImmediate();
			const group = this.takeCommitGroup();
			const failures = /* @__PURE__ */ new Map();
			try {
				this.transaction(db, () => {
					for (const entry of group) {
						db.exec("SAVEPOINT batch");
						try {
							const row = this.ensureRow(db, entry.header);
							assertContiguous(entry.header.id, entry.batch, row.event_count);
							this.insertFrames(db, row.tail_segment_uuid, row.event_count - row.base_seq, entry.frames);
							db.exec("RELEASE batch");
						} catch (error) {
							if (!db.isTransaction) throw error;
							try {
								db.exec("ROLLBACK TO batch; RELEASE batch");
							} catch (rollbackError) {
								throw new AggregateError([error, rollbackError], "SQLite batch and its savepoint rollback failed");
							}
							failures.set(entry, error);
						}
					}
				});
			} catch (error) {
				for (const entry of group) entry.reject(error);
				continue;
			}
			for (const entry of group) {
				if (failures.has(entry)) {
					entry.reject(failures.get(entry));
					continue;
				}
				this.pendingCreates.delete(entry.header.id);
				this.route(entry.header.id).then(entry.resolve, entry.reject);
			}
		}
	}
	/** Dequeue the next group: consecutive batches up to the event cap, always at least one. */
	takeCommitGroup() {
		let events = 0, count = 0;
		for (const entry of this.commitQueue) {
			if (count > 0 && events + entry.batch.length > COMMIT_GROUP_MAX_EVENTS) break;
			events += entry.batch.length;
			count++;
		}
		return this.commitQueue.splice(0, count);
	}
	ensureRow(db, header) {
		let row = this.row(db, header.id);
		if (row !== void 0) {
			if (this.pendingCreates.has(header.id)) throw new SessionAlreadyExistsError(header.id);
			return row;
		}
		const pending = this.pendingCreates.get(header.id);
		if (pending === void 0) throw new SessionPersistenceNotFoundError(header.id);
		const head = pending.head;
		this.newSegment(db, head, void 0, 0);
		const storedHeader = materializeHeader(header, SessionLogOffset(pending.inheritedCount));
		this.statement(db, "INSERT INTO traces VALUES (?, ?, ?, ?)").run(header.id, JSON.stringify(storedHeader), head, pending.inheritedCount);
		row = this.row(db, header.id);
		if (row === void 0) throw new HarnessError("Committed Session metadata is unavailable", "SESSION_STORAGE_CORRUPT");
		return row;
	}
	/**
	* Materialize a pending empty Session at its explicit durability barrier.
	* @param header - pending Session metadata.
	*/
	async materialize(header) {
		this.assertHealthy();
		if (this.pendingCreates.get(header.id) === void 0) return;
		const db = await this.database();
		this.transaction(db, () => {
			this.ensureRow(db, header);
		});
		this.pendingCreates.delete(header.id);
		await this.route(header.id);
	}
	/**
	* Observe metadata without querying any event payloads.
	* @param id - selected trace_uuid.
	* @param signal - optional cancellation.
	* @returns header, exact count and revision, or absence.
	*/
	async stat(id, signal) {
		this.check();
		signal?.throwIfAborted();
		const pending = this.pendingCreates.get(id);
		if (pending !== void 0) return {
			header: pending.header,
			revision: SessionPersistenceRevision(`pending:${pending.head}`)
		};
		if (!await this.exists()) return void 0;
		const row = this.row(await this.database(), id);
		if (row === void 0) return void 0;
		return this.snapshot(id, row, this.parseHeader(id, row.header));
	}
	snapshot(id, row, header) {
		if (header.id !== id) throw new HarnessError("SQLite Trace identity mismatch", "SESSION_STORAGE_CORRUPT");
		return {
			header,
			formatStatus: "current",
			eventCount: row.event_count,
			revision: SessionPersistenceRevision(`${row.tail_segment_uuid}:${row.event_count}`)
		};
	}
	async databaseFileExists() {
		try {
			await stat(this.path);
			return true;
		} catch (error) {
			if (isAbsent(error)) return false;
			throw error;
		}
	}
	async exists() {
		return this.ready !== void 0 || this.databaseFileExists();
	}
	/**
	* Whether the configured database file exists without opening or creating it.
	* @returns true when the database file exists.
	*/
	async hasDatabase() {
		return await this.exists();
	}
	/**
	* Open or create the configured database and validate its schema.
	* @returns resolves once the database is ready for session operations.
	*/
	async start() {
		this.check();
		await this.database();
	}
	/**
	* List Sessions, omitting rows whose stored header is corrupt or of an unsupported version.
	* Matching an unreadable JSONL generation header, an omitted row still rejects direct
	* `open` and `stat`. Invalid row metadata and an identity mismatch reject the listing.
	* @param signal - optional cancellation.
	* @returns listed snapshots and the ids of stored rows omitted for their header.
	*/
	async scan(signal) {
		this.check();
		signal?.throwIfAborted();
		const pending = [...this.pendingCreates.keys()];
		const entries = [], omitted = /* @__PURE__ */ new Set(), seen = /* @__PURE__ */ new Set();
		if (await this.exists()) {
			const db = await this.database();
			this.transaction(db, () => {
				for (const trace of this.statement(db, `${TRACE_METADATA_SQL} ORDER BY t.trace_uuid`).all()) {
					signal?.throwIfAborted();
					const id = traceIdentity.parse(trace).trace_uuid;
					seen.add(id);
					const row = this.parseMetadata(trace, id);
					let header;
					try {
						header = this.parseHeader(id, row.header);
					} catch (error) {
						/* v8 ignore next -- parseHeader classifies every header failure; any other error must not be skipped. */
						if (!(error instanceof SessionPersistenceCorruptionError || error instanceof SessionFormatUnsupportedError)) throw error;
						omitted.add(id);
						continue;
					}
					entries.push(this.snapshot(id, row, header));
				}
			}, "DEFERRED");
		}
		for (const id of pending) {
			if (seen.has(id)) continue;
			const entry = await this.stat(id, signal);
			if (entry !== void 0) entries.push(entry);
		}
		return {
			entries,
			omitted
		};
	}
	/**
	* Register live-event and durability listeners for the provider lifetime.
	* @param ctx - owning parent scope, disposed after injected consumers.
	* @param beforeClose - optional admitted-import settlement before handle teardown.
	*/
	install(ctx, beforeClose) {
		ctx.effect(() => async () => {
			await beforeClose?.();
			await this.close();
		});
		ctx.on("session/event", (session, event) => {
			const handle = this.writers.get(session.id);
			if (handle !== void 0) handle.receive(event).catch((error) => {
				ctx.logger.error(`SQLite persistence failed for ${session.id}: ${String(error)}`);
			});
		});
		ctx.on("session/flush", (session) => this.writers.get(session.id)?.flush());
		ctx.on("session/disposed", (session) => {
			const handle = this.writers.get(session.id);
			if (handle !== void 0) handle.close().catch((error) => {
				ctx.logger.error(`SQLite handle close failed for ${session.id}: ${String(error)}`);
			});
		});
	}
	/**
	* Report a background failure while retaining the rejected durability state.
	* @param id - affected Session.
	* @param error - retained failure.
	*/
	reportFailure(id, error) {
		this.report(id, error);
	}
	/** Join all admitted writer operations; commits already use FULL synchronous durability. */
	async flush() {
		this.check();
		const failures = (await Promise.allSettled([...this.writers.values()].map(async (handle) => {
			try {
				await handle.flush();
			} catch (error) {
				if (error instanceof SessionHandleClosedError) await handle.close();
				else throw error;
			}
		}))).filter((result) => result.status === "rejected").map((result) => result.reason);
		if (failures.length > 0) throw new AggregateError(failures, "SQLite flush failed");
	}
	/** Drain admitted handles before closing the database connection. */
	close() {
		return this.closing ??= (async () => {
			const failures = (await Promise.allSettled([...this.handles].map((handle) => handle.close()))).filter((result) => result.status === "rejected").map((result) => result.reason);
			if (this.ready !== void 0) {
				const db = await this.ready.catch((_error) => void 0);
				try {
					db?.close();
				} catch (error) {
					failures.push(error);
				}
			}
			this.statements.clear();
			if (failures.length > 0) throw new AggregateError(failures, "SQLite disposal failed");
		})();
	}
};
/** One SessionHandle over a logical SQLite event stream. */
var SqliteSessionHandle = class {
	header;
	access;
	store;
	release;
	acquireLease;
	checkStorage;
	inheritedEventCount;
	closed = false;
	pending = Promise.resolve();
	closing;
	failure;
	primed;
	buffer;
	constructor(header, access, store, release, acquireLease, checkStorage, inheritedEventCount = SessionLogOffset(0)) {
		this.header = header;
		this.access = access;
		this.store = store;
		this.release = release;
		this.acquireLease = acquireLease;
		this.checkStorage = checkStorage;
		this.inheritedEventCount = inheritedEventCount;
		this.buffer = new LiveWriteBuffer({
			delayMs: LIVE_WRITE_BATCH_MAX_DELAY_MS,
			maxEvents: LIVE_WRITE_BATCH_MAX_EVENTS,
			enqueue: (operation) => this.enqueue(operation),
			persist: (batch) => this.store.append(this.header, batch),
			retry: (error) => {
				if (error instanceof HarnessError && error.code === "SESSION_STORAGE_PUBLICATION") {
					this.failure = error;
					return false;
				}
				return true;
			},
			canSchedule: () => this.failure === void 0 && this.closing === void 0
		});
	}
	get id() {
		return this.header.id;
	}
	/** Completion of an already-started close, including its final durability drain. */
	get closeCompletion() {
		return this.closing;
	}
	check() {
		if (this.closing !== void 0) throw new SessionHandleClosedError(this.id, "access");
		this.checkStorage();
		if (this.failure !== void 0) throw this.failure;
	}
	async read(offset = 0, length = Number.MAX_SAFE_INTEGER, options) {
		this.check();
		options?.signal?.throwIfAborted();
		if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(length) || length < 0) throw new RangeError("read offset and length must be non-negative safe integers");
		await this.pending;
		this.check();
		options?.signal?.throwIfAborted();
		const primed = this.primed;
		this.primed = void 0;
		const events = primed === void 0 ? await this.store.read(this.header, offset, length) : primed.slice(offset, offset + length);
		options?.signal?.throwIfAborted();
		return {
			eventState: "detached",
			events
		};
	}
	/**
	* Retain the validated write-open prefix for the immediate restore read.
	* @param events - exclusively owned validated prefix.
	*/
	prime(events) {
		this.primed = events;
	}
	/**
	* Admit one live event into the bounded batching window, including while close drains the routed producer.
	* @param event - newly emitted event, copied before asynchronous persistence.
	* @returns admission completion; durability requires flush. Rejects once the close drain has finished.
	*/
	receive(event) {
		try {
			this.checkStorage();
		} catch (error) {
			return Promise.reject(asError(error));
		}
		try {
			if (this.closed) throw new SessionHandleClosedError(this.id, "receive");
			this.primed = void 0;
			const batch = materializeAppendBatch([event]);
			this.buffer.append(batch, (error) => {
				this.store.reportFailure(this.id, error);
			});
			return Promise.resolve();
		} catch (error) {
			this.failure = new HarnessError("Session event admission failed", "SESSION_STORAGE_FAILED", { cause: error });
			return Promise.reject(this.failure);
		}
	}
	/** Drain admitted live records without forcing an unused empty Session to materialize. */
	drainLive() {
		if (this.buffer.length === 0 && !this.buffer.active) return this.pending;
		return this.buffer.drain();
	}
	async append(events, options) {
		this.check();
		if (this.access !== "write") throw new SessionReadOnlyError(this.id, "append");
		if (events.length === 0) return;
		options?.signal?.throwIfAborted();
		const batch = materializeAppendBatch(events);
		await this.drainLive();
		/* v8 ignore next -- concurrent admission can follow a completed drain before append resumes. */
		while (this.buffer.length > 0) await this.drainLive();
		options?.signal?.throwIfAborted();
		this.primed = void 0;
		return this.enqueue(async () => {
			options?.signal?.throwIfAborted();
			try {
				await this.store.append(this.header, batch);
			} catch (error) {
				if (error instanceof HarnessError && error.code === "SESSION_STORAGE_PUBLICATION") this.failure = error;
				throw error;
			}
		}, options?.signal);
	}
	async flush(options) {
		this.check();
		if (this.access !== "write") throw new SessionReadOnlyError(this.id, "flush");
		options?.signal?.throwIfAborted();
		do
			await this.drainLive();
		while (this.buffer.length > 0);
		return this.enqueue(async () => {
			options?.signal?.throwIfAborted();
			try {
				await this.store.materialize(this.header);
			} catch (error) {
				if (error instanceof HarnessError && error.code === "SESSION_STORAGE_PUBLICATION") this.failure = error;
				throw error;
			}
		}, options?.signal);
	}
	enqueue(operation, signal) {
		const next = this.pending.then(async () => {
			this.checkStorage();
			if (this.failure !== void 0) throw this.failure;
			signal?.throwIfAborted();
			await this.acquireLease();
			await operation();
		});
		this.pending = next.then(() => void 0, () => void 0);
		return next;
	}
	close() {
		if (this.closing !== void 0) return this.closing;
		const drained = this.drainLive();
		return this.closing = (async () => {
			const failures = [];
			try {
				let draining = drained;
				for (;;) {
					await draining;
					await this.pending;
					if (this.buffer.length === 0) break;
					draining = this.drainLive();
				}
				if (this.failure !== void 0) failures.push(this.failure);
			} catch (error) {
				failures.push(asError(error));
			}
			await this.pending;
			this.closed = true;
			try {
				await this.release();
			} catch (error) {
				failures.push(asError(error));
			}
			if (failures.length > 1) throw new AggregateError(failures, `session "${this.id}": close failed to drain and release`);
			if (failures[0] !== void 0) throw failures[0];
		})();
	}
	[Symbol.asyncDispose]() {
		return this.close();
	}
};
//#endregion
//#region lib/types/migration.js
/** Owns pending legacy opens until import, ownership handoff, and cleanup finish. */
var LegacySessionMigration = class {
	jsonl;
	sqlite;
	selected;
	publish;
	pending = /* @__PURE__ */ new Map();
	closing = false;
	stopped = new AbortController();
	constructor(jsonl, sqlite, selected, publish) {
		this.jsonl = jsonl;
		this.sqlite = sqlite;
		this.selected = selected;
		this.publish = publish;
	}
	/**
	* Serialize legacy opens within this provider. Readers wait for another provider's import; writers reject contention.
	* @param id - legacy Session identity.
	* @param access - requested access after import.
	* @param options - optional cancellation checked when the queued open starts.
	* @returns SQLite handle; a write handle retains the import lease without a release/reacquire gap.
	*/
	open(id, access, options) {
		if (this.closing) return Promise.reject(new HarnessError("Session migration is closing", "SESSION_STORAGE_CLOSED"));
		const next = (this.pending.get(id) ?? Promise.resolve()).catch((_error) => {}).then(() => this.migrate(id, access, options?.signal));
		this.pending.set(id, next);
		const settled = () => {
			if (this.pending.get(id) === next) this.pending.delete(id);
		};
		next.then(settled, settled);
		return next;
	}
	async migrate(id, access, signal) {
		signal?.throwIfAborted();
		const metadata = await this.jsonl.stat(id, signal === void 0 ? void 0 : { signal });
		if (metadata === void 0) {
			if (await this.selected(id)) return this.sqlite.open(id, access, signal);
			await this.jsonl.prepare(id, signal);
			throw new HarnessError("Legacy Session has no readable metadata", "SESSION_STORAGE_CORRUPT");
		}
		let lease;
		const waitingSignal = signal === void 0 ? this.stopped.signal : AbortSignal.any([signal, this.stopped.signal]);
		for (;;) {
			waitingSignal.throwIfAborted();
			if (await this.selected(id)) return this.sqlite.open(id, access, signal);
			try {
				lease = await this.sqlite.acquireSessionLease(metadata.header);
				break;
			} catch (error) {
				if (access !== "read" || !(error instanceof SessionAlreadyOwnedError)) throw error;
				await setTimeout$1(50, void 0, { signal: waitingSignal });
			}
		}
		let handle;
		try {
			signal?.throwIfAborted();
			if (!await this.selected(id)) await (await this.jsonl.prepare(id, signal)).commit((snapshot) => this.sqlite.importLegacy(snapshot.header, snapshot.inheritedEventCount, snapshot.events, signal));
			else await this.publish(id);
			signal?.throwIfAborted();
			handle = await this.sqlite.open(id, access, signal, access === "write" ? lease : void 0);
			if (access === "write") lease = void 0;
			else {
				const imported = lease;
				lease = void 0;
				await imported.release();
			}
			return handle;
		} catch (error) {
			const failures = (await Promise.allSettled([handle?.close(), lease?.release()])).filter((result) => result.status === "rejected").map((result) => result.reason);
			if (failures.length > 0) throw new AggregateError([error, ...failures], "Session migration and cleanup failed");
			throw error;
		}
	}
	/** Stop admission and settle accepted imports before SQLite closes. @returns settled cleanup. */
	async close() {
		this.closing = true;
		this.stopped.abort(new HarnessError("Session migration is closing", "SESSION_STORAGE_CLOSED"));
		await Promise.allSettled([...this.pending.values()]);
	}
};
//#endregion
//#region lib/types/persistence.js
/** SQLite Session persistence and durable takeover of legacy JSONL identities. @module */
const marker = z$1.object({
	id: z$1.string().transform(SessionId),
	database: z$1.string()
}).strict();
/** Routes the existing logical Session API; Segment identifiers never cross this service. */
var SqliteSessionPersistence = class extends SessionPersistence {
	directory;
	sqlite;
	migration;
	rootPath;
	jsonl;
	listLimit;
	publishedRoutes = /* @__PURE__ */ new Set();
	constructor(ctx, owner, config, jsonl) {
		super(ctx);
		this.rootPath = resolve(config.root);
		this.listLimit = pLimit(config.listConcurrency ?? 3);
		this.directory = join(this.rootPath, ".segments");
		this.sqlite = new SqliteStore({
			path: join(this.directory, "sessions.sqlite"),
			legacyRoot: this.rootPath,
			compression: config.compression ?? "zstd",
			frameEvents: config.frameEvents ?? 64,
			publish: (id) => this.publish(id),
			acquireCreationLease: (header) => this.acquireCreationLease(header),
			report: (id, error) => {
				owner.logger.error(`Segment persistence failed for ${id}; durability checkpoint will reject: ${String(error)}`);
			}
		});
		this.jsonl = jsonl;
		this.migration = new LegacySessionMigration(jsonl, this.sqlite, async (id) => await this.selected(id) !== void 0, (id) => this.publish(id));
		this.sqlite.install(owner, () => this.migration.close());
	}
	/**
	* Initialize SQLite before a Session is created or opened.
	* @returns resolves once SQLite is ready.
	*/
	async start() {
		await this.sqlite.start();
	}
	/**
	* Claim the existing artifact lock before a new Session first commits.
	* @param header - pending Session metadata.
	* @returns the held artifact lock.
	*/
	async acquireCreationLease(header) {
		const lease = await SessionWriteLease.acquire(sessionDir(this.rootPath, header.cwd, header.id), header.id);
		try {
			if (await this.jsonl.hasStoredJsonl(header.id)) throw new SessionAlreadyExistsError(header.id);
			return lease;
		} catch (error) {
			try {
				await lease.release();
			} catch (releaseError) {
				throw new AggregateError([error, releaseError], "Session creation and lock release failed");
			}
			throw error;
		}
	}
	markerPath(id) {
		return join(this.directory, `${createHash("sha256").update(id).digest("hex")}.json`);
	}
	/** Decode one routing record and require it to name `id` in the configured database. */
	readMarker(text, path, id) {
		let stored;
		try {
			stored = marker.parse(JSON.parse(text));
		} catch (error) {
			throw new HarnessError(`Stored Segment routing record is invalid: ${path}`, "SESSION_STORAGE_CORRUPT", { cause: error });
		}
		if (stored.id !== id || stored.database !== this.sqlite.path) throw new HarnessError("Recorded Segment storage differs from the configured database; restore the original configuration", "SESSION_STORAGE_IDENTITY");
	}
	async selected(id, signal) {
		let text;
		try {
			text = await readFile(this.markerPath(id), "utf8");
		} catch (error) {
			if (!isAbsent(error)) throw error;
			await this.sqlite.assertRoutingDatabase();
			return this.sqlite.stat(id, signal);
		}
		this.readMarker(text, this.markerPath(id), id);
		await this.sqlite.assertRoutingDatabase();
		const snapshot = await this.sqlite.stat(id, signal);
		if (snapshot === void 0) {
			if (!await this.sqlite.hasDatabase()) throw new HarnessError("Recorded Segment database is missing; restore it before opening the Session", "SESSION_STORAGE_MISSING");
			throw new SessionPersistenceNotFoundError(id);
		}
		return snapshot;
	}
	/**
	* Atomically publish durable backend selection once per Session in this provider after the database commit.
	* @param id - committed Session identity.
	*/
	async publish(id) {
		if (this.publishedRoutes.has(id)) return;
		if (process.platform === "win32") await ensureDurableDirectoryWin32(this.directory);
		else await mkdir(this.directory, {
			recursive: true,
			mode: 448
		});
		const path = this.markerPath(id);
		try {
			this.readMarker(await readFile(path, "utf8"), path, id);
			await this.syncDirectory();
			this.publishedRoutes.add(id);
			return;
		} catch (error) {
			if (!isAbsent(error)) throw error;
		}
		const temporary = join(this.directory, `.route-${randomUUID()}.tmp`);
		const file = await open(temporary, "wx", 384);
		try {
			try {
				await file.writeFile(JSON.stringify({
					id,
					database: this.sqlite.path
				}) + "\n");
				await file.sync();
			} finally {
				await file.close();
			}
			try {
				if (process.platform === "win32") await publishNewFileWin32(temporary, path);
				else await link(temporary, path);
			} catch (error) {
				if (error !== null && typeof error === "object" && "code" in error && error.code === "EEXIST") this.readMarker(await readFile(path, "utf8"), path, id);
				else throw error;
			}
			await this.syncDirectory();
		} finally {
			await rm(temporary, { force: true });
		}
		this.publishedRoutes.add(id);
	}
	async syncDirectory() {
		if (process.platform === "win32") return;
		const directory = await open(this.directory, "r");
		try {
			await directory.sync();
		} finally {
			await directory.close();
		}
	}
	async create(header, options) {
		options?.signal?.throwIfAborted();
		const snapshot = materializeCreateHeader(header);
		await this.start();
		await this.sqlite.assertRoutingDatabase();
		if (await this.jsonl.hasStoredJsonl(snapshot.id)) throw new SessionAlreadyExistsError(snapshot.id);
		return this.sqlite.create(snapshot, options);
	}
	async open(id, access, options) {
		options?.signal?.throwIfAborted();
		await this.start();
		return await this.selected(id) ? this.sqlite.open(id, access, options?.signal) : this.migration.open(id, access, options);
	}
	async stat(id, options) {
		options?.signal?.throwIfAborted();
		const snapshot = await this.selected(id, options?.signal);
		options?.signal?.throwIfAborted();
		return snapshot === void 0 ? this.jsonl.stat(id, options) : snapshot;
	}
	async list(options) {
		options?.signal?.throwIfAborted();
		await this.sqlite.assertRoutingDatabase();
		let names = [];
		try {
			names = await this.listLimit(async () => {
				options?.signal?.throwIfAborted();
				return readdir(this.directory);
			});
		} catch (error) {
			if (!isAbsent(error)) throw error;
		}
		const [{ entries: segmented, omitted }, entries] = await Promise.all([this.sqlite.scan(options?.signal), this.jsonl.list(options)]);
		const known = new Set([...segmented.map((entry) => entry.header.id), ...omitted]);
		const routed = new Set([...known].map((id) => basename(this.markerPath(id))));
		for (const name of names) if (name.endsWith(".json") && !routed.has(name)) throw new HarnessError("Recorded Segment Session is missing; restore its database before listing Sessions", "SESSION_STORAGE_MISSING");
		options?.signal?.throwIfAborted();
		return [...entries.filter((entry) => !known.has(entry.header.id)), ...segmented];
	}
	async flush() {
		await this.sqlite.flush();
	}
};
//#endregion
//#region lib/types/index.js
/** Loader label for the SQLite Session persistence provider. */
const name = "session-persistence-sqlite";
/** Validate the storage root, legacy JSONL reader settings, and frame size. */
const Config = z.object({
	root: z.string().required(),
	compression: JsonlCompressionSchema,
	listConcurrency: z.natural().min(1).default(3),
	frameEvents: z.natural().min(1).default(64)
});
/**
* Provide SQLite persistence and retain storage resources through consumer unload.
* @param ctx - plugin context owning the provider and its resources.
* @param config - storage root and legacy JSONL reader settings.
* @returns resolves after the persistence service is registered.
*/
async function apply(ctx, config) {
	let service;
	ctx.effect(function* () {
		const resources = ctx.plugin({
			name: "session-segment-resources",
			apply() {}
		});
		yield resources.dispose;
		service = ctx.plugin({
			name: "session-persistence-sqlite-service",
			apply(serviceCtx) {
				const legacy = new JsonlSessionPersistence(serviceCtx.isolate("sessionPersistence"), config);
				new SqliteSessionPersistence(serviceCtx, resources.ctx, config, legacy);
			}
		});
		yield service.dispose;
	}, "session-persistence-sqlite resources");
	await service.await();
}
//#endregion
export { Config, apply, name };
