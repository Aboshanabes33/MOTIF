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
/** Single-shell, bounded persistence for already-projected operation diagnostics. */
import { mkdir, open, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
/** Owns two known files and one serial writer; the owning shell must exclude other writers. */
export class OperationJournal {
    directory;
    limits;
    queue = [];
    queuedBytes = 0;
    dropped = 0;
    failed = 0;
    repairedSegments = 0;
    disabled = false;
    closed = false;
    writing;
    initialized = false;
    abort = new AbortController();
    /**
     * @param directory - Directory reserved for the shell's operation journal.
     * @param limits - Positive byte budgets, with recordBytes no greater than either other budget.
     */
    constructor(directory, limits) {
        this.directory = directory;
        this.limits = limits;
        if (![limits.segmentBytes, limits.recordBytes, limits.queuedBytes].every(value => Number.isSafeInteger(value) && value > 0)
            || limits.recordBytes > limits.segmentBytes || limits.recordBytes > limits.queuedBytes) {
            throw new RangeError('Invalid operation journal budgets');
        }
    }
    /**
     * Queue one prevalidated, whitelisted JSON record without awaiting disk I/O.
     * @param record - An already serialized JSON object without literal line delimiters.
     * @returns Whether the record was accepted; disk failures are reported separately by status().
     */
    enqueue(record) {
        const line = record + '\n';
        const bytes = Buffer.byteLength(line);
        if (this.closed || this.disabled || bytes > this.limits.recordBytes
            || bytes + this.queuedBytes > this.limits.queuedBytes || /[\r\n]/u.test(record)) {
            this.dropped++;
            return false;
        }
        this.queue.push(line);
        this.queuedBytes += bytes;
        this.startWriter();
        return true;
    }
    /** @returns Current queue occupancy and omission counters. */
    status() {
        return {
            dropped: this.dropped,
            failed: this.failed,
            queuedBytes: this.queuedBytes,
            disabled: this.disabled,
            repairedSegments: this.repairedSegments,
        };
    }
    /** Stop accepting records and await completion of the owned writer. */
    async close() {
        this.closed = true;
        while (this.writing !== undefined)
            await this.writing;
    }
    /**
     * Wait for queued records during shutdown or installer handoff without holding the application indefinitely.
     * @param timeoutMs - Waiting budget before disabling the writer and cancelling subsequent I/O.
     * @returns True after the queue settles successfully; false immediately when disabled, or on failure or deadline.
     * False does not confirm that an issued OS request has settled.
     */
    async drain(timeoutMs) {
        if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1)
            throw new RangeError('Invalid journal drain deadline');
        if (this.disabled)
            return false;
        let timer;
        try {
            return await Promise.race([
                (async () => {
                    while (this.writing !== undefined)
                        await this.writing;
                    return !this.disabled;
                })(),
                new Promise((resolve) => {
                    timer = setTimeout(() => {
                        this.disabled = true;
                        this.abort.abort();
                        resolve(false);
                    }, timeoutMs);
                }),
            ]);
        }
        finally {
            clearTimeout(timer);
        }
    }
    startWriter() {
        this.writing ??= this.writeQueue().finally(() => {
            this.writing = undefined;
            if (this.queue.length > 0)
                this.startWriter();
        });
    }
    async writeQueue() {
        try {
            await mkdir(this.directory, { recursive: true, mode: 0o700 });
            this.abort.signal.throwIfAborted();
            const current = join(this.directory, 'operations.jsonl');
            const previous = join(this.directory, 'operations.previous.jsonl');
            if (!this.initialized) {
                await this.prepareSegments(current, previous);
                this.initialized = true;
            }
            for (let line = this.queue[0]; line !== undefined; line = this.queue[0]) {
                this.abort.signal.throwIfAborted();
                const bytes = Buffer.byteLength(line);
                let size = 0;
                try {
                    size = (await stat(current)).size;
                }
                catch (error) {
                    if (error.code !== 'ENOENT')
                        throw error;
                }
                this.abort.signal.throwIfAborted();
                if (size > this.limits.segmentBytes) {
                    // An oversized pre-existing segment is not copied into the bounded retained history.
                    await writeFile(current, '', { mode: 0o600 });
                    this.repairedSegments++;
                }
                else if (size + bytes > this.limits.segmentBytes) {
                    await rename(current, previous);
                }
                this.abort.signal.throwIfAborted();
                await writeFile(current, line, { flag: 'a', mode: 0o600, signal: this.abort.signal });
                this.queue.shift();
                this.queuedBytes -= bytes;
            }
        }
        catch (_error) {
            // A failed append may have written a partial line; disable this writer rather than concatenate another record.
            this.disabled = true;
            this.failed += this.queue.length;
            this.queue.length = 0;
            this.queuedBytes = 0;
        }
    }
    async prepareSegments(current, previous) {
        try {
            const size = (await stat(previous)).size;
            this.abort.signal.throwIfAborted();
            if (size > this.limits.segmentBytes) {
                await writeFile(previous, '', { mode: 0o600 });
                this.repairedSegments++;
            }
        }
        catch (error) {
            if (error.code !== 'ENOENT')
                throw error;
        }
        this.abort.signal.throwIfAborted();
        {
            const env_1 = { stack: [], error: void 0, hasError: false };
            try {
                const handle = __addDisposableResource(env_1, await open(current, 'r+').catch((error) => {
                    if (error.code !== 'ENOENT')
                        throw error;
                    this.abort.signal.throwIfAborted();
                    return open(current, 'wx+', 0o600);
                }), true);
                this.abort.signal.throwIfAborted();
                const size = (await handle.stat()).size;
                this.abort.signal.throwIfAborted();
                if (size > this.limits.segmentBytes) {
                    await handle.truncate(0);
                    this.repairedSegments++;
                }
                else if (size > 0) {
                    const byte = Buffer.alloc(1);
                    const read = await handle.read(byte, 0, 1, size - 1);
                    if (read.bytesRead !== 1 || byte[0] !== 10) {
                        const buffer = Buffer.alloc(size);
                        let offset = 0;
                        while (offset < size) {
                            this.abort.signal.throwIfAborted();
                            const chunk = await handle.read(buffer, offset, size - offset, offset);
                            if (chunk.bytesRead === 0)
                                break;
                            offset += chunk.bytesRead;
                        }
                        this.abort.signal.throwIfAborted();
                        // Keep committed lines in both segments; only the unfinished append is discarded.
                        await handle.truncate(buffer.subarray(0, offset).lastIndexOf(10) + 1);
                        this.repairedSegments++;
                    }
                }
            }
            catch (e_1) {
                env_1.error = e_1;
                env_1.hasError = true;
            }
            finally {
                const result_1 = __disposeResources(env_1);
                if (result_1)
                    await result_1;
            }
        }
        this.abort.signal.throwIfAborted();
    }
}
//# sourceMappingURL=operation-journal.js.map