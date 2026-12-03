import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Schema from "@deepseek-ai/schemastery";
import { installCua } from "@deepseek-ai/dsh-cua";
import { CuaConfigFields } from "@deepseek-ai/dsh-cua/config";
import { z } from "zod";
import { constants } from "node:fs";
import { access, lstat, mkdir, readFile, realpath } from "node:fs/promises";
import { buildNativeExecutable, sourceNativePackage } from "@deepseek-ai/dsh-cua/native-build";
import { createHash, randomUUID } from "node:crypto";
import { Socket } from "node:net";
import { userInfo } from "node:os";
import { PassThrough, Writable } from "node:stream";
import { setTimeout as setTimeout$1 } from "node:timers/promises";
import { NativeError } from "@deepseek-ai/dsh-cua/native-client";
import { RUN_CODE_NAME } from "@deepseek-ai/dsh-tools";
import { COMMON_GUIDANCE } from "@deepseek-ai/dsh-cua/guidance";
z.object({ settingsMessage: z.string().min(1) }).extend({
	instruction: z.string().min(1),
	backLabel: z.string().min(1),
	finderLabel: z.string().min(1),
	unavailableMessage: z.string().min(1),
	pollIntervalMs: z.number().int().min(100).max(2 ** 31 - 1)
});
const en = {
	instruction: "Drag {application} to the list above to allow {permission}",
	backLabel: "Back",
	finderLabel: "Show in Finder",
	unavailableMessage: "Application unavailable. Enable Computer Use again and retry.",
	settingsMessage: "Open System Settings > Privacy & Security > {permission} manually.",
	accessibility: "Accessibility",
	screenRecording: "Screen Recording"
};
const dictionaries = new Map(Object.entries({
	en,
	zh: {
		instruction: "将 {application} 拖入上方列表以允许{permission}",
		backLabel: "返回",
		finderLabel: "在 Finder 中显示",
		unavailableMessage: "找不到此应用。请重新启用 Computer Use 后重试",
		settingsMessage: "请手动打开系统设置 > 隐私与安全性 > {permission}",
		accessibility: "辅助功能",
		screenRecording: "屏幕录制"
	},
	ja: {
		instruction: "{permission}を許可するには、{application}を上の一覧にドラッグしてください",
		backLabel: "戻る",
		finderLabel: "Finder で表示",
		unavailableMessage: "アプリが見つかりません。Computer Use を再度有効にしてください。",
		settingsMessage: "システム設定 > プライバシーとセキュリティ > {permission} を開いてください。",
		accessibility: "アクセシビリティ",
		screenRecording: "画面収録"
	},
	es: {
		instruction: "Arrastra {application} a la lista de arriba para permitir {permission}",
		backLabel: "Volver",
		finderLabel: "Mostrar en Finder",
		unavailableMessage: "Aplicación no disponible. Vuelve a activar Computer Use e inténtalo de nuevo.",
		settingsMessage: "Abre Configuración del sistema > Privacidad y seguridad > {permission}.",
		accessibility: "Accesibilidad",
		screenRecording: "Grabación de pantalla"
	},
	fr: {
		instruction: "Glissez {application} dans la liste ci-dessus pour autoriser {permission}",
		backLabel: "Retour",
		finderLabel: "Afficher dans le Finder",
		unavailableMessage: "Application introuvable. Réactivez Computer Use et réessayez.",
		settingsMessage: "Ouvrez Réglages Système > Confidentialité et sécurité > {permission}.",
		accessibility: "Accessibilité",
		screenRecording: "Enregistrement d'écran"
	},
	de: {
		instruction: "Ziehe {application} in die Liste oben, um {permission} zu erlauben",
		backLabel: "Zurück",
		finderLabel: "Im Finder anzeigen",
		unavailableMessage: "Anwendung nicht verfügbar. Aktiviere Computer Use erneut.",
		settingsMessage: "Öffne Systemeinstellungen > Datenschutz & Sicherheit > {permission}.",
		accessibility: "Barrierefreiheit",
		screenRecording: "Bildschirmaufzeichnung"
	},
	ru: {
		instruction: "Перетащите {application} в список выше, чтобы разрешить {permission}",
		backLabel: "Назад",
		finderLabel: "Показать в Finder",
		unavailableMessage: "Приложение недоступно. Снова включите Computer Use и повторите попытку.",
		settingsMessage: "Откройте Системные настройки > Конфиденциальность и безопасность > {permission}.",
		accessibility: "Доступность",
		screenRecording: "Запись экрана"
	},
	pt: {
		instruction: "Arraste {application} para a lista acima para permitir {permission}",
		backLabel: "Voltar",
		finderLabel: "Mostrar no Finder",
		unavailableMessage: "Aplicativo indisponível. Ative Computer Use novamente e tente de novo.",
		settingsMessage: "Abra Ajustes do Sistema > Privacidade e Segurança > {permission}.",
		accessibility: "Acessibilidade",
		screenRecording: "Gravação de tela"
	}
}));
/**
* Resolve native permission copy from the Client language; unsupported languages use English.
* @param pollIntervalMs Interval between native guide permission and position checks.
* @returns Provider-owned parameters for the selected permission action.
*/
function createPermissionParameters(pollIntervalMs) {
	return (method, permission, locale) => {
		const language = locale.toLowerCase().replace(/-.*/, "");
		const text = dictionaries.get(language) ?? en;
		const settingsMessage = text.settingsMessage.replace("{permission}", text[permission]);
		if (method === "openPermissionSettings") return {
			permission,
			settingsMessage
		};
		return {
			permission,
			settingsMessage,
			pollIntervalMs,
			instruction: text.instruction.replace("{permission}", text[permission]),
			backLabel: text.backLabel,
			finderLabel: text.finderLabel,
			unavailableMessage: text.unavailableMessage
		};
	};
}
//#endregion
//#region lib/types/native-build.js
/** Source-checkout preparation and installed macOS application resolution. */
const NativeApplication = z.object({ bundle: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
/**
* Validate the host before preparing a platform-specific application.
* @param platform - Node host platform.
* @param architecture - Node host architecture.
* @returns Supported macOS architecture.
* @throws When the current host has no native implementation.
*/
function nativeHostArchitecture(platform, architecture) {
	if (platform !== "darwin" || architecture !== "arm64" && architecture !== "x64") throw new Error("The macOS Computer Use provider requires macOS on Apple silicon or Intel");
	return architecture;
}
/**
* Resolve the immutable application selected by a packaged or source-build receipt.
* @param directory - Architecture-specific directory containing current.json and application generations.
* @param variant - Development or release application filename selected by the build or installation.
* @returns Executable inside the selected application bundle.
* @throws When the receipt is invalid or the application executable is missing.
*/
async function nativeExecutablePath(directory, variant) {
	const receipt = NativeApplication.parse(JSON.parse(await readFile(join(directory, "current.json"), "utf8")));
	const application = variant === "dev" ? "DSH Computer Use Dev.app" : "DSH Computer Use.app";
	const executable = join(directory, receipt.bundle, application, "Contents", "MacOS", "dsh-cua-native");
	await access(executable, constants.X_OK);
	return executable;
}
/**
* Recognize the repository-owned package location before allowing local compilation.
* @param packageRoot - Real directory containing the CUA package manifest.
* @returns True only for a CUA package in a DSH source checkout.
*/
async function isSourcePackage(packageRoot) {
	return sourceNativePackage(packageRoot, "packages/experimental/cua-macos");
}
/**
* Build and sign an immutable development helper application with the selected Apple developer tools.
* The development variant has its own bundle identifier and the signature selected by `spec.sourceSigning`.
* @param spec - Checkout, target, managed process provider and cancellation/deadline limits.
* @returns Executable inside the prepared application, after complete compiler cleanup.
* @throws When preparation, cancellation, resource cleanup or receipt validation fails.
*/
async function buildNativeExecutable$1(spec) {
	const nativeRoot = join(spec.packageRoot, "native");
	const directory = join(nativeRoot, ".build", "prepared", spec.architecture);
	const signing = spec.sourceSigning;
	const signingArgs = typeof signing === "string" ? ["--identity", "-"] : [
		"--identity",
		signing.identity,
		"--keychain",
		signing.keychain
	];
	return buildNativeExecutable({
		...spec,
		lockPath: join(nativeRoot, ".build", "application-build"),
		argv: [
			"/usr/bin/xcrun",
			"python3",
			join(nativeRoot, "build_app.py"),
			"--scratch-path",
			join(nativeRoot, ".build", `runtime-${spec.architecture}`),
			"--output-directory",
			directory,
			"--arch",
			spec.architecture === "x64" ? "x86_64" : "arm64",
			"--variant",
			"dev",
			...signingArgs
		],
		resolveExecutable: () => nativeExecutablePath(directory, "dev")
	});
}
/**
* Prepare source builds on activation; installed packages carry their signed application.
* A package inside an Electron `app.asar` archive reads its application from the sibling `app.asar.unpacked`
* directory, which the Desktop installer populates so LaunchServices and process spawning can open the bundle.
* @param spec - Native preparation inputs for this host.
* @returns Executable inside a ready application without compiling or re-signing an installed package.
* @throws When an installed package carries no application receipt, naming the directory that was expected to hold it.
*/
async function prepareNativeExecutable(spec) {
	if (await isSourcePackage(spec.packageRoot)) return buildNativeExecutable$1(spec);
	const directory = join(spec.packageRoot.replace(/([\\/])app\.asar(?=[\\/])/u, "$1app.asar.unpacked"), "native", "bin", `darwin-${spec.architecture}`);
	let executable;
	try {
		executable = await nativeExecutablePath(directory, "release");
	} catch (error) {
		if (error.code !== "ENOENT" || error.path !== join(directory, "current.json")) throw error;
		throw new Error(`Computer use helper application is missing from ${directory}; this installation does not include the signed helper`, { cause: error });
	}
	spec.signal.throwIfAborted();
	return executable;
}
//#endregion
//#region lib/types/shared-native.js
/** Per-Agent byte connections to the per-user native screenshot process. */
const Ready = z.object({
	type: z.literal("ready"),
	protocol: z.literal(1),
	runtimeKey: z.string(),
	pid: z.number().int().positive(),
	instanceId: z.string().min(1)
}).strict();
const Refusal = z.object({
	type: z.literal("error"),
	code: z.string().min(1),
	message: z.string()
}).strict();
const handshakeByteLimit = 8192;
function transportError(code, message, cause) {
	return Object.assign(new Error(message, { cause }), { code });
}
function asError(error) {
	return error instanceof Error ? error : transportError("NATIVE_CONNECT", "Native connection failed", error);
}
async function untilAbort(operation, signal) {
	const cancelled = Promise.withResolvers();
	const abort = () => {
		cancelled.reject(signal.reason);
	};
	if (signal.aborted) abort();
	else signal.addEventListener("abort", abort, { once: true });
	try {
		return await Promise.race([operation, cancelled.promise]);
	} finally {
		signal.removeEventListener("abort", abort);
	}
}
var SharedNativeChannel = class {
	owner;
	config;
	stdin;
	stdout = new PassThrough();
	done;
	ready = Promise.withResolvers();
	closed = Promise.withResolvers();
	startup = new AbortController();
	startupTimer;
	launcher;
	launcherExit;
	launcherFinished = false;
	socket;
	socketClosed;
	connected = false;
	closing = false;
	cleanupTimer;
	cleanupFailure;
	constructor(owner, config) {
		this.owner = owner;
		this.config = config;
		this.stdin = new Writable({
			write: (chunk, encoding, callback) => {
				this.ready.promise.then((socket) => {
					if (this.closing) callback(transportError("NATIVE_CLOSED", "Native connection is closing"));
					else try {
						socket.write(chunk, encoding, callback);
					} catch (error) {
						callback(asError(error));
					}
				}, callback);
			},
			final: (callback) => {
				this.close();
				callback();
			},
			destroy: (error, callback) => {
				this.close();
				callback(error);
			}
		});
		this.stdin.on("error", () => {});
		this.stdout.on("error", () => {});
		this.ready.promise.catch(() => {});
		this.closed.promise.catch(() => {});
		this.startupTimer = setTimeout(() => {
			this.startup.abort(transportError("NATIVE_CONNECT_TIMEOUT", `Native connection exceeded ${config.connectTimeoutMs}ms`));
		}, config.connectTimeoutMs);
		this.done = this.run();
		this.done.catch(() => {});
	}
	close() {
		if (this.closing) return;
		this.closing = true;
		clearTimeout(this.startupTimer);
		if (!this.connected) {
			this.startup.abort(transportError("NATIVE_CLOSED", "Native connection closed before it became ready"));
			this.socket?.destroy();
			if (!this.launcherFinished) this.launcher?.terminate();
		} else {
			this.socket?.end();
			this.cleanupTimer = setTimeout(() => {
				this.cleanupFailure = transportError("NATIVE_CLEANUP", `Native connection did not finish cleanup within ${this.config.graceMs}ms`);
				this.socket?.destroy(this.cleanupFailure);
			}, this.config.graceMs);
		}
	}
	waitForClose() {
		return this.closed.promise;
	}
	async run() {
		let failure;
		try {
			const socket = await this.connect(await this.prepare());
			this.startup.signal.throwIfAborted();
			clearTimeout(this.startupTimer);
			this.connected = true;
			this.ready.resolve(socket);
			await this.socketClosed;
		} catch (error) {
			failure = asError(this.startup.signal.aborted ? this.startup.signal.reason : error);
			this.ready.reject(failure);
			if (!this.closing) this.stdout.destroy(failure);
		} finally {
			clearTimeout(this.startupTimer);
			clearTimeout(this.cleanupTimer);
			this.closing = true;
			this.socket?.destroy();
			try {
				await this.cleanup();
			} catch (error) {
				this.cleanupFailure ??= asError(error);
			}
			this.stdin.destroy();
			if (this.cleanupFailure) {
				this.stdout.destroy(this.cleanupFailure);
				this.closed.reject(this.cleanupFailure);
			} else {
				this.stdout.end();
				this.closed.resolve();
			}
		}
		if (this.cleanupFailure) throw this.cleanupFailure;
		if (failure) throw failure;
	}
	async prepare() {
		const helperPath = await realpath(this.config.helperPath);
		const runtimeKey = createHash("sha256").update(await readFile(helperPath, { signal: this.startup.signal })).digest("hex");
		const uid = userInfo().uid;
		const directory = `/tmp/dsh-cua-${uid}`;
		try {
			await mkdir(directory, { mode: 448 });
		} catch (error) {
			if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
		}
		const stat = await lstat(directory);
		if (!stat.isDirectory() || stat.uid !== uid || (stat.mode & 511) !== 448) throw transportError("NATIVE_RUNTIME_DIRECTORY", "Native runtime directory must be a real, owner-only directory owned by the current user");
		return {
			helperPath,
			runtimeKey,
			directory
		};
	}
	async ensureShared({ helperPath, runtimeKey, directory }) {
		this.startup.signal.throwIfAborted();
		this.launcherFinished = false;
		this.launcher = this.owner.subprocess.spawn({
			argv: [
				helperPath,
				"--ensure-shared",
				"--runtime-key",
				runtimeKey,
				"--runtime-directory",
				directory,
				"--startup-timeout-ms",
				String(this.config.connectTimeoutMs)
			],
			cwd: this.config.cwd,
			graceMs: this.config.graceMs,
			signal: this.startup.signal,
			stdio: {
				stdin: "ignore",
				stdout: { maxBytes: 8192 },
				stderr: { maxBytes: 8192 }
			}
		});
		this.launcherExit = Promise.allSettled([this.launcher.done, this.launcher.waitForExit()]);
		const [outcome, range] = await untilAbort(this.launcherExit, this.startup.signal);
		this.launcherFinished = true;
		if (range.status === "rejected") throw range.reason;
		if (!range.value) throw transportError("NATIVE_CLEANUP", "Native launcher process range did not close");
		if (outcome.status === "rejected") throw outcome.reason;
		if (outcome.value.exitCode !== 0 || outcome.value.signal !== null) {
			const stdout = this.launcher.collected.stdout?.readFrom(0).text ?? "";
			let response;
			try {
				response = JSON.parse(stdout);
			} catch (_error) {}
			const refusal = Refusal.safeParse(response);
			if (refusal.success) throw transportError(refusal.data.code, refusal.data.message);
			const stderr = this.launcher.collected.stderr?.readFrom(0).text ?? "";
			throw transportError("NATIVE_STARTUP", `Native launcher failed (exit ${outcome.value.exitCode}, signal ${outcome.value.signal})${stderr ? `: ${stderr}` : ""}`);
		}
	}
	async connect(location) {
		for (;;) {
			await this.ensureShared(location);
			const socket = await this.connectOnce(join(location.directory, `${location.runtimeKey}.sock`), location.runtimeKey);
			if (socket) return socket;
			await setTimeout$1(25, void 0, { signal: this.startup.signal });
		}
	}
	async connectOnce(path, runtimeKey) {
		this.startup.signal.throwIfAborted();
		const socket = new Socket();
		this.socket = socket;
		const handshake = Promise.withResolvers();
		const ended = Promise.withResolvers();
		this.socketClosed = ended.promise;
		ended.promise.catch(() => {});
		let peerEnded = false;
		let socketError;
		let bytes = Buffer.alloc(0);
		const admission = { status: "pending" };
		const abort = () => {
			socket.destroy(asError(this.startup.signal.reason));
		};
		this.startup.signal.addEventListener("abort", abort, { once: true });
		socket.on("error", (error) => {
			socketError = error;
			handshake.reject(error);
		});
		socket.on("end", () => {
			peerEnded = true;
		});
		socket.on("close", () => {
			this.startup.signal.removeEventListener("abort", abort);
			const error = socketError ?? (peerEnded ? void 0 : transportError("NATIVE_EOF", "Native socket closed without cleanup acknowledgement"));
			handshake.reject(error ?? transportError("NATIVE_EOF", "Native socket ended before its handshake"));
			if (error) ended.reject(error);
			else ended.resolve();
		});
		socket.once("connect", () => {
			const { maxRequestBytes, maxResponseBytes, axTimeoutMs, textEventIntervalMs, maxClickHoldMs, screenshotTimeoutMs, timeoutMs, graceMs } = this.config;
			socket.write(JSON.stringify({
				type: "hello",
				protocol: 1,
				runtimeKey,
				config: {
					maxRequestBytes,
					maxResponseBytes,
					axTimeoutMs,
					textEventIntervalMs,
					maxClickHoldMs,
					screenshotTimeoutMs,
					timeoutMs,
					graceMs
				}
			}) + "\n");
		});
		const receive = (chunk) => {
			const newline = chunk.indexOf(10);
			const length = newline < 0 ? chunk.length : newline + 1;
			if (bytes.length + length > handshakeByteLimit) {
				admission.status = "refused";
				socket.destroy(transportError("NATIVE_PROTOCOL", "Native handshake exceeded its byte limit"));
				return;
			}
			bytes = Buffer.concat([bytes, chunk.subarray(0, length)]);
			if (newline < 0) return;
			try {
				const value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, -1)));
				const refusal = Refusal.safeParse(value);
				if (refusal.success) {
					admission.status = "refused";
					socket.destroy(transportError(refusal.data.code, refusal.data.message));
					return;
				}
				if (Ready.parse(value).runtimeKey !== runtimeKey) throw transportError("NATIVE_PROTOCOL", "Native handshake returned a different runtime identity");
				admission.status = "accepted";
				socket.removeListener("data", receive);
				this.startup.signal.removeEventListener("abort", abort);
				if (chunk.length > length) this.stdout.write(chunk.subarray(length));
				socket.pipe(this.stdout, { end: false });
				handshake.resolve();
			} catch (error) {
				admission.status = "refused";
				socket.destroy(transportError("NATIVE_PROTOCOL", "Native helper refused or returned an invalid handshake", error));
			}
		};
		socket.on("data", receive);
		socket.connect(path);
		try {
			await untilAbort(handshake.promise, this.startup.signal);
			return socket;
		} catch (error) {
			socket.destroy();
			await ended.promise.catch(() => {});
			if (admission.status === "pending" && error instanceof Error && "code" in error && [
				"ENOENT",
				"ECONNREFUSED",
				"ECONNRESET",
				"NATIVE_EOF"
			].includes(String(error.code))) return void 0;
			throw error;
		} finally {
			if (admission.status !== "accepted") socket.removeListener("data", receive);
		}
	}
	async cleanup() {
		if (!this.launcherFinished) this.launcher?.terminate();
		const controller = new AbortController();
		const timer = setTimeout(() => {
			controller.abort(transportError("NATIVE_CLEANUP", `Native startup cleanup exceeded ${this.config.graceMs}ms`));
		}, this.config.graceMs);
		try {
			const [, launcher] = await untilAbort(Promise.allSettled([Promise.resolve(this.socketClosed), Promise.resolve(this.launcherExit)]), controller.signal);
			if (launcher.status === "fulfilled" && launcher.value) {
				const range = launcher.value[1];
				if (range.status === "rejected") throw range.reason;
				if (!range.value) throw transportError("NATIVE_CLEANUP", "Native launcher process range did not close");
			}
		} finally {
			clearTimeout(timer);
		}
	}
};
/**
* Prepare or join the native process; writes wait for identity-checked readiness.
* @param owner - Provider owning the short-lived native startup command.
* @param config - Native runtime identity, operation limits and connection deadlines.
* @returns One independently disposable Agent connection, without operation replay.
*/
function createSharedNativeChannel(owner, config) {
	return new SharedNativeChannel(owner, config);
}
//#endregion
//#region lib/types/held-keys.js
/** Directional input belongs to the enclosing program, including while its worker calls other tools. */
/**
* Keep native key ownership until program settlement or its Agent's native connection closes.
* @param ctx - Provider scope owning the tool execution listener.
* @returns Directional input handler; each native connection owns cleanup of the runs that use it.
*/
function installHeldKeys(ctx) {
	const runs = /* @__PURE__ */ new Map();
	ctx.on("tools/execute", async (execution, next) => {
		if (execution.name !== RUN_CODE_NAME && execution.name !== "cua_run_code") return next();
		let cleanup;
		const run = {
			id: randomUUID(),
			released: false,
			release(canRequest = true) {
				run.released = true;
				return cleanup ??= Promise.resolve().then(async () => {
					try {
						if (canRequest) await run.client?.requestCleanup("releaseHeldKeys", { runId: run.id });
					} finally {
						run.removeCleanup?.();
						runs.delete(execution.token);
					}
				});
			}
		};
		runs.set(execution.token, run);
		const onAbort = () => {
			run.release().catch(() => void 0);
		};
		const signal = execution.signal;
		signal.addEventListener("abort", onAbort, { once: true });
		try {
			return await next();
		} finally {
			signal.removeEventListener("abort", onAbort);
			await run.release();
		}
	});
	return (client, params, execution) => {
		const run = execution.parent && runs.get(execution.parent);
		if (!run || run.released) throw new NativeError("INVALID_ARGUMENT", "Use sendKeyEvent inside an active run_code or cua_run_code execution");
		if (run.client !== void 0 && run.client !== client) throw new NativeError("INVALID_ARGUMENT", "The native connection changed; start a new program before holding keys");
		if (run.client === void 0) {
			run.removeCleanup = client.registerCleanup((canRequest) => run.release(canRequest));
			run.client = client;
		}
		return client.request("sendKeyEvent", {
			...params,
			runId: run.id
		}, execution.signal, execution.callId);
	};
}
//#endregion
//#region lib/types/ax-limits.js
/** Largest traversal budgets accepted by the macOS helper. */
const AX_TRAVERSAL_MAX = {
	maxElements: 1e5,
	maxDepth: 512
};
//#endregion
//#region lib/types/guidance.js
/** Platform setup guidance prefixed to the shared application and window instructions. */
/** macOS operation levels, permissions, selectors, and native measurement units. */
const PLATFORM_GUIDANCE = "macOS: accessibility tree operations are available at app or window level. Simulated keyboard input is available at app level. Simulated mouse input is available at window level. pressKey, click, and drag accept command, control (or ctrl), option (or alt), shift, and fn. pressKey also accepts cmd for command. For pointer input on a sheet, select its window ID with app.getWindow(id). For menu items outside a window, use app.invoke(id). findApps searches /Applications, /System/Applications, and ~/Applications. Use the Computer Use permission page to grant the helper application Accessibility and Screen Recording permissions in System Settings. Native window and AX bounds use macOS points, while delivered screenshots carry their own pixel dimensions. show does not switch Spaces, and Stage Manager can present reduced window geometry; explain any required foreground step before calling app.activate() or performing an advertised AXRaise action.";
function operationGuidance(treeAdvice) {
	const catalog = COMMON_GUIDANCE.replace("## Simulated mouse\n", `## Simulated mouse\nLeave useSystemPointer unset for ordinary mouseMove, drag, and toggleMouse calls, even after approval. Prefer selectText for a supported text range and ordinary window-directed drag for a draggable control. If the effect is unclear, inspect the window before choosing another action. Request the system pointer only when the user explicitly asks for it or the intended effect requires it.\n\n`);
	const methodDetails = new Map([
		["cua.listApps", "Each row represents one running process. To select one of several instances with the same name or bundle ID, pass String(row.pid) to cua.getApp."],
		["cua.findApps", "Running installation matches include their process ID. Stopped matches have no pid."],
		["sendKeyEvent", "Send 'down' to hold a key across tool calls in one program, for example W down, D down, D up, W up. Holding a key on a physical keyboard can produce repeated key-down events after a delay. To send one such repeat for a non-modifier key this run already holds, send 'down' again. Each call posts one event. A control can filter repeats. Use the app's response to decide whether and when to repeat or release the key. When this program returns, throws, or the user pauses it, macOS releases only its remaining keys at their original recipients."],
		["getAccessibilityTree", `macOS accepts maxElements up to 100000 and maxDepth up to 512. If the tree is truncated, select a narrower window or raise the reported limit on the next read. ${treeAdvice} Use element ids from the file only while that observation is current.`],
		["mouseMove", "With useSystemPointer omitted or false, macOS uses accessibility hover without asking for mouse control. This requires both AXShowAlternateUI and AXShowDefaultUI on an enabled element or ancestor. Without that route, HOVER_UNAVAILABLE is returned before sending input. Physical movement requires an unobscured foreground target. Explain any necessary activation and observe the target again."],
		["toggleMouse", "Press over the selected foreground window. By default the window receives the events, even a release outside it, and the system button stays up. For a system hold, pass useSystemPointer: true on both down and up. Physical moves can then drag, including your own mouse movements. The turn ending or the connection closing releases a remaining system hold."],
		["drag", "Omitting useSystemPointer or passing false directs the drag to the window without asking for mouse control. An explicit system drag shares the session decision with mouseMove and holds the chosen button along the path in the unobscured foreground window."],
		["click", "click is a Window method: select a window with const win = await app.getWindow(windowId), then call win.click(target). For a background control’s default action, use app.invoke(id). For a mouse click on a background app, call app.activate() first and re-read the target. Both target forms send mouse-down and mouse-up events. click(id) uses the center of the full element bounds. If that center is outside the window, take a fresh win.getScreenshot() and use click([x, y]) on a visible part of the control in screenshot pixels. A background app can ignore the events even when dispatched is true. Verify the expected effect, such as a changed selection, before typing or retrying."]
	]);
	return `${PLATFORM_GUIDANCE}

${catalog.replace(/^- ([\w.]+)\(.*$/gm, (entry, method) => {
		const detail = methodDetails.get(method);
		const signature = method === "drag" ? entry.replace("relative?: boolean }", "relative?: boolean, useSystemPointer?: boolean }") : method === "toggleMouse" ? entry.replace("'up')", "'up', options?: { useSystemPointer?: boolean })") : entry;
		return detail ? `${signature} ${detail}` : signature;
	})}`;
}
/** Native PTC operation instructions with registered file tools for large observations. */
const GUIDANCE = operationGuidance("In persistent PTC, capture a large tree with const tree = await win.getAccessibilityTree(). Filter its lines in memory, or save it with await tools.write({ file_path: path, content: tree }) to a new workspace file. Search its contents with tools.grep({ path, pattern }) and use tools.read around a matching line. Use inspect to display the matches you need.");
/** CUA-only program instructions; other session tools remain outside the program. */
const PROGRAM_GUIDANCE = operationGuidance("Capture a large tree with const tree = await win.getAccessibilityTree(). Filter its lines in memory and use inspect to display the matches you need. If needed, save it to a new workspace file with node:fs/promises and use the session’s file tools to search it.");
//#endregion
//#region lib/types/index.js
/** macOS native CUA provider using the shared application and window API. */
const CAPABILITIES = {
	platform: "macos",
	systemPointer: true,
	methods: [
		"activate",
		"click",
		"drag",
		"findApps",
		"getApp",
		"getCapabilities",
		"getState",
		"invoke",
		"listActions",
		"listApps",
		"listWindows",
		"mouseMove",
		"paste",
		"performAction",
		"pressKey",
		"screenshot",
		"scroll",
		"selectText",
		"sendKeyEvent",
		"setValue",
		"show",
		"toggleMouse",
		"typeText"
	],
	appLevelAccessibility: true,
	keyboard: ["app"],
	browser: false,
	coordinateSpace: "screenshot-pixels"
};
/** Loader plugin identity. */
const name = "cua-macos";
/** Services required by the shared CUA executor and the native launcher. */
const inject = [
	"computerUse",
	"tools",
	"systemPrompt",
	"subprocess",
	"agents"
];
/** Validate shared operation bounds and macOS source signing before preparing the helper. */
const Config = Schema.object({
	...CuaConfigFields,
	maxElements: CuaConfigFields.maxElements.max(AX_TRAVERSAL_MAX.maxElements).default(5e3),
	maxDepth: CuaConfigFields.maxDepth.max(AX_TRAVERSAL_MAX.maxDepth).default(50),
	permissionPollIntervalMs: Schema.number().step(1).min(100).max(2 ** 31 - 1).default(1e3),
	sourceSigning: Schema.union([Schema.const("ad-hoc"), Schema.object({
		identity: Schema.string().pattern(/^[^-\s]/).required(),
		keychain: Schema.string().pattern(/^\/.+/).required()
	})]).default("ad-hoc")
});
/**
* Mount logged native operations with separate Agent connections to the shared helper.
* @param ctx - Host context with computer-use, subprocess and tool services.
* @param config - Validated native preparation and operation bounds.
* @returns Completion after native preparation and tool registration.
*/
async function apply(ctx, config) {
	const backend = {
		createChannel: createSharedNativeChannel,
		sendKeyEvent: installHeldKeys(ctx),
		getGuidance: (kind) => kind === "raw" ? GUIDANCE : PROGRAM_GUIDANCE,
		capabilities: CAPABILITIES,
		acceptsPidSelector: true,
		permissionParameters: createPermissionParameters(config.permissionPollIntervalMs)
	};
	if (config.helperPath !== void 0) {
		if (!isAbsolute(config.helperPath)) throw new Error("macOS CUA helperPath must be absolute");
		installCua(ctx, config, {
			helperPath: config.helperPath,
			...backend
		});
		return;
	}
	const architecture = nativeHostArchitecture(process.platform, process.arch);
	const controller = new AbortController();
	const prepared = prepareNativeExecutable({
		packageRoot: resolve(fileURLToPath(new URL("..", import.meta.url))),
		architecture,
		sourceSigning: config.sourceSigning,
		subprocess: ctx.subprocess,
		timeoutMs: config.buildTimeoutMs,
		graceMs: config.graceMs,
		signal: controller.signal
	});
	ctx.effect(() => async () => {
		controller.abort();
		await prepared.catch(() => {});
	}, "cua-macos.native-preparation");
	const helperPath = await prepared;
	controller.signal.throwIfAborted();
	installCua(ctx, config, {
		helperPath,
		...backend
	});
}
//#endregion
export { Config, GUIDANCE, apply, inject, name };
