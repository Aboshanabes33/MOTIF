/**
 * Upload route: one authenticated POST carries the complete export archive,
 * which is buffered in memory, imported, and released when the import ends.
 * The answer streams `application/x-ndjson` progress lines and one outcome
 * line. Nothing from the upload is written to disk.
 */
import { ExportSourceError } from "./archive.js";
const NDJSON_HEADERS = {
    'content-type': 'application/x-ndjson; charset=utf-8',
    // Compression middleware honors no-transform, so progress lines are not held back.
    'cache-control': 'no-store, no-transform',
    'x-content-type-options': 'nosniff',
};
/**
 * Serve uploads one at a time through the owning service's import slot.
 * @param handler - service operations behind the route.
 * @returns the Fetch handler registered on the Connection route.
 */
export function createUploadRoute(handler) {
    return async (request) => {
        const mediaType = request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
        if (mediaType !== 'application/octet-stream') {
            return new Response('content type must be application/octet-stream', { status: 415 });
        }
        const workspaceId = new URL(request.url).searchParams.get('workspaceId');
        if (workspaceId === null || workspaceId === '')
            return new Response('workspaceId is required', { status: 400 });
        const claim = handler.claim();
        if (claim === undefined) {
            await request.body?.cancel();
            return failure('busy', 'another import is running');
        }
        let streaming = false;
        try {
            const workspace = handler.workspace(workspaceId);
            if (workspace === undefined) {
                await request.body?.cancel();
                return failure('workspace-not-found', `workspace ${workspaceId} does not exist`);
            }
            const cancel = new AbortController();
            const signal = AbortSignal.any([claim.signal, request.signal, cancel.signal]);
            const archive = await readBounded(request, handler.maxUploadBytes, signal);
            if (archive === undefined)
                return failure('too-large', `the archive exceeds ${handler.maxUploadBytes} bytes`);
            streaming = true;
            return new Response(importStream(handler, archive, workspace, claim, cancel, signal), { status: 200, headers: NDJSON_HEADERS });
        }
        finally {
            if (!streaming)
                claim.release();
        }
    };
}
/**
 * Run one import behind the response body: progress lines, then one outcome
 * line. Cancelling the body aborts the import; the claim is released when the
 * import settles.
 */
function importStream(handler, archive, workspace, claim, cancel, signal) {
    let open = true;
    return new ReadableStream({
        start: (controller) => {
            const send = (line) => { if (open)
                controller.enqueue(encodeLine(line)); };
            const end = () => {
                if (open)
                    controller.close();
                open = false;
            };
            handler.import(archive, workspace, (done, total) => { send({ type: 'progress', done, total }); }, signal).then((value) => {
                send({ type: 'outcome', outcome: { ok: true, value } });
                end();
            }, (error) => {
                if (signal.aborted) {
                    end();
                }
                else if (error instanceof ExportSourceError) {
                    send(outcomeLine(error.reason, error.message));
                    end();
                }
                else {
                    // Not cancelled, so the body is still open.
                    handler.failed(error);
                    controller.error(error);
                    open = false;
                }
            }).finally(() => { claim.release(); });
        },
        cancel: () => {
            open = false;
            cancel.abort();
        },
    });
}
/**
 * Read the whole body into one buffer sized from a valid `content-length`,
 * growing only when the body is longer than declared; undefined as soon as it
 * would exceed `limit` bytes.
 */
async function readBounded(request, limit, signal) {
    const declared = Number(request.headers.get('content-length') ?? Number.NaN);
    if (declared > limit) {
        await request.body?.cancel();
        return undefined;
    }
    let buffer = new Uint8Array(Number.isSafeInteger(declared) && declared >= 0 ? declared : 0);
    let total = 0;
    if (request.body !== null) {
        const reader = request.body.getReader();
        // Cancelling closes the body and ends the pending read even when the body's source then fails to cancel.
        const stop = () => { reader.cancel(signal.reason).catch(() => undefined); };
        signal.addEventListener('abort', stop, { once: true });
        try {
            for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
                const end = total + chunk.value.byteLength;
                if (end > limit) {
                    await reader.cancel();
                    return undefined;
                }
                if (end > buffer.byteLength) {
                    const grown = new Uint8Array(Math.min(limit, Math.max(end, buffer.byteLength * 2)));
                    grown.set(buffer.subarray(0, total));
                    buffer = grown;
                }
                buffer.set(chunk.value, total);
                total = end;
            }
        }
        finally {
            signal.removeEventListener('abort', stop);
        }
    }
    signal.throwIfAborted();
    return total === buffer.byteLength ? buffer : buffer.subarray(0, total);
}
function encodeLine(line) {
    return new TextEncoder().encode(`${JSON.stringify(line)}\n`);
}
function outcomeLine(reason, message) {
    return { type: 'outcome', outcome: { ok: false, error: { reason, message } } };
}
function failure(reason, message) {
    return new Response(encodeLine(outcomeLine(reason, message)), { status: 200, headers: NDJSON_HEADERS });
}
//# sourceMappingURL=upload.js.map