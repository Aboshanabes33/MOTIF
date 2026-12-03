/**
 * Viewer read channel: one request the Relay forwards unread and the owner's answer to it.
 *
 * The viewer page speaks this channel instead of the owner's HTTP API, so the Relay stays
 * ignorant of DSH endpoints and payloads. Both halves of the package import these types; the
 * Relay only moves the encoded values.
 *
 * @module @deepseek-ai/dsh-experimental-liveshare/src/viewer-channel
 */
/**
 * Page global the Relay's carrier installs on a viewer page. The carrier writes the same name in
 * `@deepseek-ai/dsh-experimental-liveshare-protocol`; it is restated here because a client bundle may
 * not import that package's values.
 */
export const LIVESHARE_VIEWER_GLOBAL = '__DSH_LIVESHARE_VIEWER__';
/**
 * Refusal code for an endpoint a share reader may not call: the reason the `share-viewer` remote access
 * policy gives, and the code of the reader's own refusal of a stream another identity opened.
 */
export const VIEWER_READ_ONLY_CODE = 'liveshare/read-only';
/**
 * Build the owner's refusal answer for one request the reader handler refuses itself.
 * @param endpoint - Refused endpoint, stream name, or stream operation.
 * @returns A 403 answer carrying an ordinary Connection failure result.
 */
export function viewerReadOnlyAnswer(endpoint) {
    return {
        status: 403,
        body: {
            ok: false,
            error: {
                code: VIEWER_READ_ONLY_CODE,
                message: `liveshare: ${endpoint} is not readable through a share`,
                details: {},
            },
        },
    };
}
/**
 * Validate one decoded viewer request.
 * @param value Decoded JSON body the Relay forwarded.
 * @returns The request, or undefined when the body is not one.
 */
export function parseViewerRequest(value) {
    if (!isRecord(value))
        return undefined;
    switch (value.op) {
        case 'call':
            return typeof value.path === 'string' && value.path.startsWith('/') && value.body !== undefined
                ? { op: 'call', path: value.path, body: value.body }
                : undefined;
        case 'stream-open': {
            const id = streamId(value.id);
            if (id === undefined || typeof value.endpoint !== 'string' || value.endpoint === '')
                return undefined;
            if (value.payload === undefined)
                return undefined;
            return { op: 'stream-open', id, endpoint: value.endpoint, payload: value.payload };
        }
        case 'stream-next': {
            const id = streamId(value.id);
            return id === undefined ? undefined : { op: 'stream-next', id };
        }
        case 'stream-cancel': {
            const id = streamId(value.id);
            return id === undefined ? undefined : { op: 'stream-cancel', id };
        }
        case 'asset':
            return typeof value.path === 'string' ? { op: 'asset', path: value.path } : undefined;
        default:
            return undefined;
    }
}
function streamId(value) {
    return Number.isSafeInteger(value) && Number(value) > 0 ? Number(value) : undefined;
}
/**
 * Read the request object one envelope addresses.
 *
 * The client writes the same request in two shapes — a unary envelope carrying `payload`, or a
 * stream payload whose `args.request` holds it — and both faces of the channel have to find the
 * Session it names. The unwrapping lives beside the request types so the two faces cannot drift.
 * @param envelope - Client request envelope, or one stream payload carrying `args.request`.
 * @returns The innermost request record, or undefined when the value carries none.
 */
export function viewerRequestTarget(envelope) {
    if (!isRecord(envelope))
        return undefined;
    const payload = isRecord(envelope.payload) ? envelope.payload : envelope;
    const args = isRecord(payload.args) ? payload.args : undefined;
    return args !== undefined && isRecord(args.request) ? args.request : payload;
}
function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
//# sourceMappingURL=viewer-channel.js.map