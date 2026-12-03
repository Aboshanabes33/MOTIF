var __addDisposableResource = (this && this.__addDisposableResource) || function (env, value, async) {
    if (value !== null && value !== void 0) {
        if (typeof value !== "object" && typeof value !== "function") throw new TypeError("Object expected.");
        var dispose, inner;
        if (async) {
            if (!Symbol.asyncDispose) throw new TypeError("Symbol.asyncDispose is not defined.");
            dispose = value[Symbol.asyncDispose];
        }
        if (dispose === void 0) {
            if (!Symbol.dispose) throw new TypeError("Symbol.dispose is not defined.");
            dispose = value[Symbol.dispose];
            if (async) inner = dispose;
        }
        if (typeof dispose !== "function") throw new TypeError("Object not disposable.");
        if (inner) dispose = function() { try { inner.call(this); } catch (e) { return Promise.reject(e); } };
        env.stack.push({ value: value, dispose: dispose, async: async });
    }
    else if (async) {
        env.stack.push({ async: true });
    }
    return value;
};
var __disposeResources = (this && this.__disposeResources) || (function (SuppressedError) {
    return function (env) {
        function fail(e) {
            env.error = env.hasError ? new SuppressedError(e, env.error, "An error was suppressed during disposal.") : e;
            env.hasError = true;
        }
        var r, s = 0;
        function next() {
            while (r = env.stack.pop()) {
                try {
                    if (!r.async && s === 1) return s = 0, env.stack.push(r), Promise.resolve().then(next);
                    if (r.dispose) {
                        var result = r.dispose.call(r.value);
                        if (r.async) return s |= 2, Promise.resolve(result).then(next, function(e) { fail(e); return next(); });
                    }
                    else s |= 1;
                }
                catch (e) {
                    fail(e);
                }
            }
            if (s === 1) return env.hasError ? Promise.reject(env.error) : Promise.resolve();
            if (env.hasError) throw env.error;
        }
        return next();
    };
})(typeof SuppressedError === "function" ? SuppressedError : function (error, suppressed, message) {
    var e = new Error(message);
    return e.name = "SuppressedError", e.error = error, e.suppressed = suppressed, e;
});
/** Host-owned connector and independently disposable Agent connections to a shared Windows helper. */
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, createReadStream, fstatSync, openSync, readSync } from 'node:fs';
import { addAbortListener } from 'node:events';
import { realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { PassThrough, Writable } from 'node:stream';
import assert from 'node:assert/strict';
import { NativeError } from '@deepseek-ai/dsh-cua/native-client';
import { z } from 'zod';
import { connectWindowsPipe } from "./native-transport.js";
const Ready = z.object({
    type: z.literal('ready'), protocol: z.literal(1), runtimeKey: z.string().min(1), instanceId: z.string().min(1),
});
const Started = Ready.extend({ endpoint: z.string().min(1), launcherId: z.string().min(1) });
// Private transport control frames have fixed encoding; operation replies pass through unchanged.
const closedFrame = Buffer.from('{"type":"closed"}\n');
function failure(error) { return error instanceof Error ? error : new Error(String(error)); }
const windowsLogAttached = Symbol('windows-native-log-attached');
/* v8 ignore start -- Temporary VM diagnostics; current transport fixtures do not exercise real log tails. */
function readWindowsLogTail(logPath) {
    const file = openSync(logPath, 'r');
    try {
        const size = fstatSync(file).size;
        const start = Math.max(0, size - 64 * 1024);
        const buffer = Buffer.alloc(size - start);
        let length = 0;
        while (length < buffer.length) {
            const count = readSync(file, buffer, length, buffer.length - length, start + length);
            if (count === 0)
                break;
            length += count;
        }
        let offset = 0;
        // A tail may start inside a UTF-8 character.
        if (start > 0)
            while (offset < length && (buffer.readUInt8(offset) & 0xc0) === 0x80)
                offset++;
        const contents = buffer.subarray(offset, length).toString('utf8');
        return start > 0 ? `[Earlier log content omitted; showing the tail.]\n${contents}` : contents;
    }
    finally {
        closeSync(file);
    }
}
/* v8 ignore stop */
function withWindowsLog(error, logPath) {
    const original = failure(error);
    const cause = original instanceof NativeError ? original : new NativeError('NATIVE_IO', original.message, { cause: original });
    if (Object.hasOwn(cause, windowsLogAttached))
        return cause;
    let diagnostics;
    // The shared client can reject immediately when a stream error or write callback fires.
    try {
        diagnostics = readWindowsLogTail(logPath);
    }
    catch (logError) {
        diagnostics = `Could not read the exception log: ${failure(logError).message}`;
    }
    cause.message += `\nWindows CUA exception log (${logPath}):\n${diagnostics}`;
    Object.defineProperty(cause, windowsLogAttached, { value: true });
    return cause;
}
async function interruptible(operation, signal) {
    const env_1 = { stack: [], error: void 0, hasError: false };
    try {
        const cancelled = Promise.withResolvers();
        const _listener = __addDisposableResource(env_1, addAbortListener(signal, () => { cancelled.reject(signal.reason); }), false);
        return await Promise.race([operation, cancelled.promise]);
    }
    catch (e_1) {
        env_1.error = e_1;
        env_1.hasError = true;
    }
    finally {
        __disposeResources(env_1);
    }
}
function firstFrame(stream, signal) {
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
        let bytes = Buffer.alloc(0);
        const clean = () => {
            stream.off('data', data).off('error', rejectFrame).off('end', ended).off('close', ended);
            signal.removeEventListener('abort', aborted);
        };
        const rejectFrame = (error) => { clean(); reject(error); };
        const ended = () => { rejectFrame(new NativeError('NATIVE_EOF', 'Helper ended before native readiness')); };
        const aborted = () => { rejectFrame(failure(signal.reason)); };
        const data = (chunk) => {
            const newline = chunk.indexOf(10);
            const size = newline < 0 ? chunk.length : newline + 1;
            if (bytes.length + size > 8192) {
                rejectFrame(new NativeError('NATIVE_PROTOCOL', 'Native readiness exceeded its byte limit'));
                return;
            }
            bytes = Buffer.concat([bytes, chunk.subarray(0, size)]);
            if (newline < 0)
                return;
            stream.pause();
            clean();
            try {
                resolve({ value: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, -1))), rest: chunk.subarray(size) });
            }
            catch (error) {
                reject(new NativeError('NATIVE_PROTOCOL', 'Invalid native readiness frame', { cause: error }));
            }
        };
        stream.on('data', data).on('error', rejectFrame).on('end', ended).on('close', ended);
        signal.addEventListener('abort', aborted, { once: true });
    });
}
class WindowsHelper {
    owner;
    config;
    logPath;
    ready;
    done;
    sockets = new Set();
    readiness = Promise.withResolvers();
    startup = new AbortController();
    handle;
    phase = 'starting';
    stopTimer;
    error;
    constructor(owner, config) {
        this.owner = owner;
        this.config = config;
        this.logPath = join(dirname(config.helperPath), 'dsh-cua-windows.log');
        this.ready = this.readiness.promise;
        void this.ready.catch(() => { });
        this.done = this.run();
        void this.done.catch(() => { });
    }
    get ended() { return this.phase === 'closing' || this.phase === 'closed'; }
    async stop() {
        if (!this.ended) {
            this.phase = 'closing';
            this.startup.abort(new NativeError('NATIVE_CLOSED', 'Computer Use is shutting down'));
            this.handle?.stdin?.end();
            this.stopTimer = setTimeout(() => { this.handle?.terminate(); }, this.config.graceMs);
        }
        await this.done;
    }
    async run() {
        const startupTimer = setTimeout(() => {
            this.startup.abort(new NativeError('NATIVE_CONNECT_TIMEOUT', 'Windows helper did not become ready before connectTimeoutMs; check helper diagnostics and Windows application-control policy'));
        }, this.config.connectTimeoutMs);
        try {
            const helperPath = await realpath(this.config.helperPath);
            this.logPath = join(dirname(helperPath), 'dsh-cua-windows.log');
            const digest = createHash('sha256');
            for await (const chunk of createReadStream(helperPath, { signal: this.startup.signal }))
                digest.update(chunk);
            const runtimeKey = digest.digest('hex');
            const instanceId = randomUUID().replaceAll('-', '');
            this.startup.signal.throwIfAborted();
            const handle = this.owner.subprocess.spawn({
                argv: [helperPath, '--serve', '--instance-id', instanceId, '--runtime-key', runtimeKey,
                    '--connect-timeout-ms', String(this.config.connectTimeoutMs), '--grace-ms', String(this.config.graceMs)],
                cwd: this.config.cwd, graceMs: this.config.graceMs,
                stdio: { stdin: 'pipe', stdout: 'pipe', stderr: { maxBytes: 65_536 } },
            });
            this.handle = handle;
            assert(handle.stdin && handle.stdout, 'The helper requested piped control and readiness streams');
            handle.stdout.on('error', (error) => { this.error ??= error; this.startup.abort(error); });
            const exit = handle.done.then((outcome) => {
                const diagnostic = handle.collected.stderr?.readFrom(0).text.trim() || 'no diagnostic output';
                throw new NativeError('NATIVE_EXITED', `Windows helper exited before readiness (${String(outcome.exitCode)}): ${diagnostic}. Check Windows application-control policy and helper signing.`);
            });
            let frame;
            try {
                frame = await Promise.race([firstFrame(handle.stdout, this.startup.signal), exit]);
            }
            catch (error) {
                // EOF can precede process settlement and its final collected stderr.
                if (error instanceof NativeError && error.code === 'NATIVE_EOF')
                    await interruptible(exit, this.startup.signal);
                throw error;
            }
            const ready = Started.parse(frame.value);
            if (ready.runtimeKey !== runtimeKey || ready.launcherId !== instanceId || frame.rest.length !== 0)
                throw new NativeError('NATIVE_PROTOCOL', 'Windows helper readiness has another identity or unexpected output');
            this.startup.signal.throwIfAborted();
            handle.stdout.on('data', () => {
                this.error ??= new NativeError('NATIVE_PROTOCOL', 'Windows helper wrote unsolicited readiness data');
                void this.stop().catch((error) => { this.error ??= failure(error); });
            });
            handle.stdout.resume();
            clearTimeout(startupTimer);
            this.phase = 'ready';
            this.readiness.resolve(ready);
            const outcome = await handle.done;
            if (!this.ended)
                this.error ??= new NativeError('NATIVE_EXITED', `Windows helper stopped (${String(outcome.exitCode)}, ${String(outcome.signal)}); select applications again`);
        }
        catch (error) {
            this.error ??= failure(error);
        }
        finally {
            clearTimeout(startupTimer);
            this.phase = 'closing';
            const error = this.error ? withWindowsLog(this.error, this.logPath)
                : new NativeError('NATIVE_CLOSED', 'Windows helper closed; select applications again');
            for (const socket of this.sockets)
                socket.destroy(error);
            const handle = this.handle;
            try {
                if (handle) {
                    handle.stdin?.end();
                    const timer = setTimeout(() => { handle.terminate(); }, this.config.graceMs);
                    try {
                        await handle.done;
                        if (!await handle.waitForExit())
                            throw new NativeError('NATIVE_CLEANUP', 'Windows helper process range did not exit');
                    }
                    finally {
                        clearTimeout(timer);
                    }
                }
            }
            catch (cleanupError) {
                throw withWindowsLog(cleanupError, this.logPath);
            }
            finally {
                clearTimeout(this.stopTimer);
                this.phase = 'closed';
                this.readiness.reject(error);
            }
        }
    }
}
class WindowsChannel {
    logPath;
    stdout = new PassThrough();
    stdin;
    done;
    startup = new AbortController();
    readiness = Promise.withResolvers();
    closed = Promise.withResolvers();
    socket;
    closing = false;
    closeTimer;
    constructor(helper, config, pollIntervalMs, launchWaitMs, owner, transport) {
        this.logPath = join(dirname(config.helperPath), 'dsh-cua-windows.log');
        this.stdin = new Writable({
            write: (chunk, _encoding, callback) => {
                void this.readiness.promise.then((socket) => {
                    if (this.closing) {
                        callback(new NativeError('NATIVE_CLOSED', 'Native connection is closing'));
                        return;
                    }
                    /* v8 ignore start -- Temporary VM diagnostics; current transport fixtures do not inject socket write failures. */
                    try {
                        socket.write(chunk, (error) => { callback(error ? withWindowsLog(error, this.logPath) : error); });
                    }
                    catch (error) {
                        callback(withWindowsLog(error, this.logPath));
                    }
                    /* v8 ignore stop */
                }, callback);
            },
            final: (callback) => { this.close(); callback(); },
            destroy: (error, callback) => { this.close(); callback(error); },
        });
        for (const stream of [this.stdin, this.stdout])
            stream.on('error', () => { });
        void this.readiness.promise.catch(() => { });
        void this.closed.promise.catch(() => { });
        this.done = this.run(helper, config, pollIntervalMs, launchWaitMs, owner, transport);
        void this.done.catch(() => { });
    }
    close() {
        if (this.closing)
            return;
        this.closing = true;
        this.startup.abort(new NativeError('NATIVE_CLOSED', 'Native connection closed before readiness'));
        if (this.socket && !this.socket.destroyed)
            this.socket.write('{"type":"close"}\n');
    }
    waitForClose() { return this.closed.promise; }
    async run(helperPromise, config, pollIntervalMs, launchWaitMs, owner, transport) {
        let helper;
        let connection;
        let closed;
        let caught;
        let admitted = false;
        const observation = { acknowledged: false };
        const timer = setTimeout(() => {
            this.startup.abort(new NativeError('NATIVE_CONNECT_TIMEOUT', 'Windows native connection exceeded connectTimeoutMs; check helper diagnostics and Windows application-control policy'));
        }, config.connectTimeoutMs);
        try {
            helper = await interruptible(helperPromise, this.startup.signal);
            const ready = await interruptible(helper.ready, this.startup.signal);
            this.logPath = helper.logPath;
            this.startup.signal.throwIfAborted();
            connection = connectWindowsPipe(owner.subprocess, config, ready.endpoint, ready.runtimeKey, transport);
            const socket = connection.stream;
            this.socket = socket;
            helper.sockets.add(socket);
            let socketError;
            closed = new Promise((resolve, reject) => {
                socket.on('error', (error) => { socketError = error; });
                socket.on('close', () => {
                    if (socketError)
                        reject(socketError);
                    else if (!observation.acknowledged)
                        reject(new NativeError('NATIVE_EOF', 'Windows pipe closed without cleanup acknowledgement'));
                    else
                        resolve();
                });
            });
            void closed.catch(() => { });
            const abort = () => { socket.destroy(failure(this.startup.signal.reason)); };
            this.startup.signal.addEventListener('abort', abort, { once: true });
            try {
                const frame = firstFrame(socket, this.startup.signal);
                void frame.catch(() => { });
                await connection.connected;
                this.startup.signal.throwIfAborted();
                {
                    const { maxRequestBytes, maxResponseBytes, axTimeoutMs, textEventIntervalMs, screenshotTimeoutMs, timeoutMs, graceMs, maxClickHoldMs } = config;
                    socket.write(JSON.stringify({ type: 'hello', protocol: 1, runtimeKey: ready.runtimeKey,
                        config: { maxRequestBytes, maxResponseBytes, axTimeoutMs, textEventIntervalMs, screenshotTimeoutMs, timeoutMs, graceMs, pollIntervalMs, launchWaitMs, maxClickHoldMs } }) + '\n');
                }
                const response = await frame;
                const accepted = Ready.parse(response.value);
                if (accepted.runtimeKey !== ready.runtimeKey || accepted.instanceId !== ready.instanceId)
                    throw new NativeError('NATIVE_PROTOCOL', 'Windows pipe belongs to another helper instance');
                this.startup.signal.throwIfAborted();
                admitted = true;
                this.startup.signal.removeEventListener('abort', abort);
                clearTimeout(timer);
                const close = () => {
                    this.closeTimer ??= setTimeout(() => { socket.destroy(new NativeError('NATIVE_CLEANUP', 'Windows pipe did not acknowledge cleanup')); }, config.graceMs);
                };
                this.startup.signal.addEventListener('abort', close, { once: true });
                let prefix = Buffer.alloc(0);
                const receive = (chunk) => {
                    let offset = 0;
                    while (offset < chunk.length) {
                        const newline = chunk.indexOf(10, offset);
                        const end = newline < 0 ? chunk.length : newline + 1;
                        const piece = chunk.subarray(offset, end);
                        if (prefix !== undefined)
                            prefix = prefix.length + piece.length <= closedFrame.length
                                ? Buffer.concat([prefix, piece]) : undefined;
                        if (newline >= 0) {
                            if (prefix?.equals(closedFrame)) {
                                if (!this.closing) {
                                    socket.destroy(new NativeError('NATIVE_PROTOCOL', 'Unexpected Windows cleanup acknowledgement'));
                                    return;
                                }
                                observation.acknowledged = true;
                            }
                            prefix = Buffer.alloc(0);
                        }
                        offset = end;
                    }
                    if (!this.closing)
                        this.stdout.write(chunk);
                };
                socket.on('data', receive);
                if (response.rest.length !== 0)
                    receive(response.rest);
                socket.resume();
                this.readiness.resolve(socket);
                try {
                    await closed;
                }
                finally {
                    this.startup.signal.removeEventListener('abort', close);
                }
            }
            finally {
                this.startup.signal.removeEventListener('abort', abort);
            }
        }
        catch (error) {
            if (helper)
                this.logPath = helper.logPath;
            const cause = failure(error);
            if (!this.closing || admitted)
                caught = withWindowsLog(cause, this.logPath);
            this.readiness.reject(caught ?? cause);
        }
        finally {
            if (helper)
                this.logPath = helper.logPath;
            clearTimeout(timer);
            clearTimeout(this.closeTimer);
            this.closing = true;
            this.socket?.destroy();
            if (closed) {
                try {
                    await closed;
                }
                catch (error) {
                    if (admitted)
                        caught ??= withWindowsLog(error, this.logPath);
                }
            }
            if (this.socket)
                helper?.sockets.delete(this.socket);
            let cleanupError;
            try {
                await connection?.dispose();
            }
            catch (error) {
                cleanupError = withWindowsLog(error, this.logPath);
                caught ??= cleanupError;
            }
            if (admitted && !observation.acknowledged) {
                cleanupError = withWindowsLog(new NativeError('NATIVE_CLEANUP', 'Windows pipe ended without native cleanup acknowledgement'), this.logPath);
            }
            this.stdin.destroy();
            if (caught)
                this.stdout.destroy(caught);
            else
                this.stdout.end();
            if (cleanupError)
                this.closed.reject(cleanupError);
            else
                this.closed.resolve();
        }
        if (caught)
            throw caught;
    }
}
/** One provider owns a service lease; Agent connections own only their application and snapshot state. */
export class WindowsNativeRuntime {
    owner;
    pollIntervalMs;
    launchWaitMs;
    transport;
    helper;
    disposal;
    channels = new Set();
    /**
     * @param owner Managed subprocess provider.
     * @param pollIntervalMs Clipboard and application-readiness polling interval.
     * @param launchWaitMs Maximum observation wait after a Shell launch; expiry is not a launch failure.
     * @param transport Resolved native Windows or WSL connection method.
     */
    constructor(owner, pollIntervalMs, launchWaitMs, transport = 'pipe') {
        this.owner = owner;
        this.pollIntervalMs = pollIntervalMs;
        this.launchWaitMs = launchWaitMs;
        this.transport = transport;
    }
    /**
     * Connect one Agent without transferring process ownership to that Agent.
     * @param config Executable identity and per-connection limits.
     * @returns The byte stream used by the shared native request client.
     */
    connect(config) {
        if (this.disposal)
            throw new NativeError('NATIVE_CLOSED', 'Windows Computer Use is disposed');
        const acquire = async () => {
            if (this.helper?.ended)
                await this.helper.done;
            if (this.disposal)
                throw new NativeError('NATIVE_CLOSED', 'Windows Computer Use is disposed');
            if (!this.helper || this.helper.ended)
                this.helper = new WindowsHelper(this.owner, config);
            return this.helper;
        };
        const channel = new WindowsChannel(acquire(), config, this.pollIntervalMs, this.launchWaitMs, this.owner, this.transport);
        this.channels.add(channel);
        void channel.done.then(() => this.channels.delete(channel), () => this.channels.delete(channel));
        return channel;
    }
    /** Close Agent pipes and join this Host's connector; other Hosts retain their service leases. */
    dispose() {
        return this.disposal ??= (async () => {
            for (const channel of this.channels)
                channel.close();
            const channels = await Promise.allSettled([...this.channels].map(channel => channel.waitForClose()));
            let processError;
            try {
                await this.helper?.stop();
            }
            catch (error) {
                processError = error;
            }
            const errors = [];
            for (const result of channels) {
                if (result.status === 'rejected')
                    errors.push(result.reason);
            }
            if (processError !== undefined)
                errors.push(processError);
            if (errors.length)
                throw new AggregateError(errors, 'Windows Computer Use cleanup failed');
        })();
    }
}
//# sourceMappingURL=native-runtime.js.map