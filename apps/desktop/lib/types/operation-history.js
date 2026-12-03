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
import { open } from 'node:fs/promises';
import { join } from 'node:path';
import { setImmediate, setTimeout as wait } from 'node:timers/promises';
import { parsePluginOperationRecord } from '@deepseek-ai/dsh-plugin-manager/diagnostic';
/** Windows reports these while another handle temporarily owns an otherwise readable file. */
const WINDOWS_TRANSIENT_OPEN_ERRORS = new Set(['EACCES', 'EBUSY', 'EPERM']);
const WINDOWS_OPEN_RETRY_INITIAL_MS = 10;
const WINDOWS_OPEN_RETRY_MAX_MS = 40;
const WINDOWS_OPEN_RETRY_LIMIT = 4;
/**
 * Exact two-name key for one file; BigInt stats keep a Windows 64-bit file ID at its
 * value instead of the 53-bit Number form, where two adjacent IDs can coincide.
 * @param info - Stats of the opened history segment.
 * @returns Device and inode as one comparable string.
 */
function fileIdentity(info) {
    return `${String(info.dev)}:${String(info.ino)}`;
}
/** Whether Windows reported temporary interference with opening a history segment. */
function isTransientWindowsOpenError(error) {
    if (process.platform !== 'win32')
        return false;
    return WINDOWS_TRANSIENT_OPEN_ERRORS.has(error?.code ?? '');
}
/**
 * Open one segment, retrying the temporary Windows sharing and permission failures a scanner
 * causes on a freshly written file. One persistent failure would otherwise drop the whole
 * segment from the report. A signal aborted during the bounded wait ends the retries without
 * another open.
 * @param filename - Absolute path of the owned segment.
 * @param signal - Caller-owned collection deadline or shutdown cancellation.
 * @returns The opened read handle.
 */
async function openSegment(filename, signal) {
    // A call keeps the post-wait check outside the catch's narrowing to the pre-wait value.
    const aborted = () => signal.aborted;
    let delay = WINDOWS_OPEN_RETRY_INITIAL_MS;
    for (let retries = 0;; retries += 1) {
        try {
            return await open(filename, 'r');
        }
        catch (error) {
            if (!isTransientWindowsOpenError(error) || retries >= WINDOWS_OPEN_RETRY_LIMIT || aborted())
                throw error;
            await wait(delay);
            if (aborted())
                throw error;
            delay = Math.min(delay * 2, WINDOWS_OPEN_RETRY_MAX_MS);
        }
    }
}
/**
 * Read only the bounded tails of the two owned history files, newest segment first.
 * Cancellation is observed between bounded records after yielding to Worker messages and stops subsequent I/O and parsing.
 * A segment is deduplicated as already read when its handle reports the exact bigint identity of
 * the segment already read; the predecessor is skipped, so its records are not collected twice and
 * records appended to it after the read are not collected.
 * An already-issued OS read must settle before its handle closes.
 * @param directory - Desktop's operation history directory; unrelated files are never enumerated.
 * @param limits - Positive byte, record-size and record-count budgets.
 * @param signal - Caller-owned collection deadline or shutdown cancellation.
 * @returns Partial records and explicit omissions; filesystem failures never reject the collection.
 */
export async function readOperationHistory(directory, limits, signal) {
    if (![limits.bytes, limits.recordBytes, limits.records].every(value => Number.isSafeInteger(value) && value > 0)) {
        throw new RangeError('Operation history budgets must be positive safe integers');
    }
    await setImmediate();
    const cancelled = () => signal.aborted;
    const records = [];
    let bytesRead = 0;
    let filesRead = 0;
    let lastReadIdentity;
    let truncated = false;
    let invalidRecords = 0;
    let unavailableFiles = 0;
    for (const name of ['operations.jsonl', 'operations.previous.jsonl']) {
        if (cancelled())
            break;
        try {
            const env_1 = { stack: [], error: void 0, hasError: false };
            try {
                const handle = __addDisposableResource(env_1, await openSegment(join(directory, name), signal), true);
                if (cancelled())
                    break;
                const fileStat = await handle.stat({ bigint: true });
                if (cancelled())
                    break;
                if (!fileStat.isFile()) {
                    unavailableFiles++;
                    continue;
                }
                const identity = fileIdentity(fileStat);
                const size = Number(fileStat.size);
                if (lastReadIdentity !== undefined && identity === lastReadIdentity) {
                    truncated = true;
                    continue;
                }
                if (size > 0 && (bytesRead >= limits.bytes || records.length >= limits.records)) {
                    truncated = true;
                    break;
                }
                const readLength = Math.min(size, limits.bytes - bytesRead);
                const readStart = size - readLength;
                const buffer = Buffer.alloc(readLength);
                let readOffset = 0;
                while (readOffset < readLength && !cancelled()) {
                    const read = await handle.read(buffer, readOffset, Math.min(16 * 1024, readLength - readOffset), readStart + readOffset);
                    bytesRead += read.bytesRead;
                    if (read.bytesRead === 0)
                        break;
                    readOffset += read.bytesRead;
                }
                if (readOffset > 0) {
                    filesRead++;
                    lastReadIdentity = identity;
                }
                if (cancelled())
                    break;
                truncated ||= readStart > 0 || readOffset < readLength;
                // An unterminated last record can still be in flight; never parse it as a committed record.
                if (readOffset === 0)
                    continue;
                let lineEnd = buffer.lastIndexOf(10, readOffset - 1);
                if (lineEnd !== readOffset - 1)
                    truncated = true;
                while (lineEnd >= 0 && records.length < limits.records && !cancelled()) {
                    await setImmediate();
                    if (cancelled())
                        break;
                    const previousLineEnd = lineEnd === 0 ? -1 : buffer.lastIndexOf(10, lineEnd - 1);
                    if (previousLineEnd < 0 && readStart > 0) {
                        truncated = true;
                        break;
                    }
                    const recordBytes = lineEnd - previousLineEnd - 1;
                    if (recordBytes > limits.recordBytes) {
                        invalidRecords++;
                    }
                    else if (recordBytes > 0) {
                        try {
                            const value = JSON.parse(buffer.subarray(previousLineEnd + 1, lineEnd).toString('utf8'));
                            const record = parsePluginOperationRecord(value);
                            if (record === undefined)
                                invalidRecords++;
                            else
                                records.push(record);
                        }
                        catch (_error) {
                            // A corrupt record does not invalidate independently delimited older records.
                            invalidRecords++;
                        }
                    }
                    lineEnd = previousLineEnd;
                }
                if (lineEnd >= 0)
                    truncated = true;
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
        catch (error) {
            if (error.code !== 'ENOENT')
                unavailableFiles++;
        }
    }
    return { records, bytesRead, filesRead, truncated, invalidRecords, unavailableFiles, cancelled: cancelled() };
}
//# sourceMappingURL=operation-history.js.map