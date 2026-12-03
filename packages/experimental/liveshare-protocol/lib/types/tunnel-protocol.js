/** IPC frames between the owner host plugin and its one tunnel worker, plus the Relay wire frames. */
export * from "./viewer-states.js";
/** Relay wire version; Host/worker IPC ships together and is not negotiated by this number. */
export const LIVESHARE_PROTOCOL_VERSION = 1;
/**
 * Optional behaviors this build offers the Relay, beyond the frames themselves.
 *
 * A peer that declares none is a build older than this one. Each name states behavior the peer can
 * observe on the wire, so a Relay relies only on what it has been told rather than on the release it
 * happens to run beside.
 */
export const LIVESHARE_CAPABILITIES = [
    'session-mode',
    'fork',
    'acl-subjects',
    'expiry',
    'owner-credential',
    'scoped-rpc-response',
    'unsupported-frame-refusal',
    'share-access-state',
    'actor-credential',
    'direct-connection',
];
/**
 * Operating systems an owner may report at registration.
 *
 * A fixed enum rather than free text: the Relay matches three names instead of normalising spellings
 * that drift between peers, the picker renders an icon and a label from the same table, and the value
 * names a display class rather than a kernel, distribution, or architecture.
 */
export const LIVESHARE_OWNER_PLATFORMS = ['macos', 'windows', 'linux'];
/**
 * Routing fields an opaque viewer request carries, for logging only.
 *
 * The Relay and the owner worker both forward the same request body without reading it, and both
 * need the same two fields to correlate one read across hops; every other field stays opaque.
 * @param body Request body as forwarded.
 * @returns The operation name and stream id, or placeholders when the body carries neither.
 */
export function viewerRequestFields(body) {
    if (typeof body !== 'object' || body === null)
        return { op: 'unknown', streamId: '-' };
    const value = body;
    return {
        op: typeof value.op === 'string' ? value.op : 'unknown',
        streamId: typeof value.id === 'number' ? String(value.id) : '-',
    };
}
/** `WebSocket.OPEN`, restated so the shared protocol package carries no socket dependency. */
const SOCKET_OPEN = 1;
/**
 * Send one frame when the socket is open.
 * @param socket Owner gateway or viewer socket.
 * @param frame Wire frame.
 */
export function sendFrame(socket, frame) {
    if (socket.readyState === SOCKET_OPEN)
        socket.send(JSON.stringify(frame));
}
/**
 * Decode one WebSocket data frame without relying on its representation.
 * @param data Message bytes supplied by ws.
 * @returns UTF-8 text for one complete message.
 */
export function rawText(data) {
    if (Array.isArray(data))
        return Buffer.concat(data).toString('utf8');
    if (data instanceof ArrayBuffer)
        return Buffer.from(data).toString('utf8');
    return Buffer.from(data).toString('utf8');
}
/**
 * Read the envelope every accepted frame carries from an already-decoded value.
 *
 * Both directions state the same envelope, so one decoder owns it — a frame's id is what correlates an
 * answer with its request, and a second copy of these rules is a second place for that to drift.
 * @param value - Decoded JSON value.
 * @returns The value with its id, or undefined when the value is not an accepted envelope.
 */
function frameEnvelope(value) {
    if (!isRecord(value) || !Number.isSafeInteger(value.id) || Number(value.id) <= 0)
        return undefined;
    return { value, id: Number(value.id) };
}
/**
 * Decode one raw frame's envelope: the JSON value and the request id every accepted frame carries.
 * @param text - Raw socket text.
 * @returns The decoded value with its id, or undefined when the text is not an accepted envelope.
 */
function decodeFrameEnvelope(text) {
    let value;
    try {
        value = JSON.parse(text);
    }
    catch {
        return undefined;
    }
    return frameEnvelope(value);
}
/**
 * Parse one gateway-to-Relay frame; unknown or malformed frames are dropped.
 * @param text Raw socket text.
 * @returns Parsed frame, or undefined when the frame is not accepted.
 */
export function parseGatewayFrame(text) {
    const envelope = decodeFrameEnvelope(text);
    if (envelope === undefined)
        return undefined;
    const { value, id } = envelope;
    if (value.type === 'share-rpc-res') {
        if (!Number.isSafeInteger(value.status) || Number(value.status) < 100 || Number(value.status) > 599) {
            return undefined;
        }
        return {
            type: 'share-rpc-res',
            id,
            status: Number(value.status),
            ...(value.body === undefined ? {} : { body: value.body }),
        };
    }
    return undefined;
}
/**
 * Parse one already-decoded Relay-to-gateway value; unknown or malformed frames are dropped.
 * @param value Decoded JSON value.
 * @returns Parsed frame, or undefined when the frame is not accepted.
 */
function parseRelayValue(value) {
    const state = parseShareAccessState(value);
    if (state !== undefined)
        return state;
    const envelope = frameEnvelope(value);
    if (envelope === undefined)
        return undefined;
    const { value: frame, id } = envelope;
    if (frame.type === 'share-rpc') {
        if (frame.body === undefined)
            return undefined;
        // A frame without the Relay's asserted actor is refused, so an owner never sees a request whose
        // caller it cannot attribute.
        if (!isShareRpcActor(frame.actor))
            return undefined;
        return { type: 'share-rpc', id, body: frame.body, actor: frame.actor };
    }
    if (frame.type === 'share-rpc-cancel')
        return { type: 'share-rpc-cancel', id };
    return undefined;
}
/**
 * Parse one Relay-to-gateway frame; unknown or malformed frames are dropped.
 * @param text Raw socket text.
 * @returns Parsed frame, or undefined when the frame is not accepted.
 */
export function parseRelayFrame(text) {
    let value;
    try {
        value = JSON.parse(text);
    }
    catch (_error) {
        // Invalid wire JSON carries neither a lifecycle state nor an RPC.
        return undefined;
    }
    return parseRelayValue(value);
}
/**
 * The refusal this build answers with when it reads a frame it cannot serve.
 *
 * A frame whose type this build does not know, or a known request whose fields it refuses, otherwise
 * leaves the peer waiting for an answer that will never come: the read holds until the peer's own
 * budget expires, and a version mismatch reaches the reader as a timeout rather than as a fact.
 * Answering states the one thing the peer can act on — this build cannot serve that frame — while a
 * frame with no usable envelope states no request id to correlate an answer with, and a frame that
 * answers or cancels something is not a request to answer at all.
 * @param text Raw socket text the Relay sent.
 * @returns The refusal to send, or undefined when this frame is not one to answer.
 */
export function unsupportedFrameRefusal(text) {
    let value;
    try {
        value = JSON.parse(text);
    }
    catch (_error) {
        // Text that is not JSON states no frame to answer.
        return undefined;
    }
    // A frame this build serves is not one to refuse, so the answer holds whoever calls this.
    if (parseRelayValue(value) !== undefined)
        return undefined;
    const envelope = frameEnvelope(value);
    if (envelope === undefined)
        return undefined;
    const type = envelope.value.type;
    if (type === 'share-rpc') {
        // The Relay's own request frame, carrying fields the gateway refuses: the peer sent something
        // this build reads and rejects, so the answer names that rather than an unknown frame.
        return {
            type: 'share-rpc-res',
            id: envelope.id,
            status: 400,
            body: { error: 'invalid-request' },
        };
    }
    if (type === 'share-rpc-res' || type === 'share-rpc-cancel')
        return undefined;
    if (typeof type !== 'string' || type === '')
        return undefined;
    // A frame type this build does not know: the peer is newer, and saying so is what lets the Relay
    // report a version mismatch instead of holding the read.
    return {
        type: 'share-rpc-res',
        id: envelope.id,
        status: 501,
        body: { error: 'unsupported-frame' },
    };
}
/**
 * The share one rejected IPC command names, so its host learns the command was refused.
 *
 * A command this build does not accept is otherwise dropped in silence: an interactive share then
 * fails after its own wait, and a share restored at startup stays offline with nothing said.
 * @param value Raw IPC message payload the worker refused.
 * @returns The share the command named, or undefined when the payload names none.
 */
export function rejectedCommandShareId(value) {
    if (!isRecord(value))
        return undefined;
    if (typeof value.shareId === 'string' && value.shareId !== '')
        return value.shareId;
    const share = value.share;
    if (isRecord(share) && typeof share.shareId === 'string' && share.shareId !== '')
        return share.shareId;
    return undefined;
}
/**
 * Parse one host-to-worker IPC command; unknown or malformed commands are dropped.
 *
 * The worker and its host run in separate processes, so the message crosses a process boundary and
 * every field the worker reads is checked here rather than asserted.
 * @param value Raw IPC message payload.
 * @returns Parsed command, or undefined when the payload is not an accepted command.
 */
export function parseTunnelWorkerCommand(value) {
    if (!isRecord(value))
        return undefined;
    switch (value.type) {
        case 'shutdown':
            return { type: 'shutdown' };
        case 'remove-share':
            return typeof value.shareId === 'string' && value.shareId !== ''
                ? { type: 'remove-share', shareId: value.shareId }
                : undefined;
        case 'add-share':
            return isRegistrationToken(value.registrationToken) && isTunnelShareSpec(value.share)
                ? {
                    type: 'add-share',
                    registrationToken: value.registrationToken,
                    share: { ...value.share, connection: value.share.connection ?? { mode: 'relay' } },
                } : undefined;
        case 'share-rpc-response': {
            if (!isTunnelRequestIdentity(value) || !Number.isSafeInteger(value.status)
                || Number(value.status) < 100 || Number(value.status) > 599)
                return undefined;
            return {
                type: 'share-rpc-response',
                registrationToken: value.registrationToken,
                token: value.token,
                id: value.id,
                shareId: value.shareId,
                status: Number(value.status),
                ...(value.body === undefined ? {} : { body: value.body }),
            };
        }
        default:
            return undefined;
    }
}
/**
 * Parse one worker-to-host IPC event; unknown or malformed events are dropped.
 * @param value Raw IPC message payload.
 * @returns Parsed event, or undefined when the payload is not an accepted event.
 */
export function parseTunnelWorkerEvent(value) {
    if (!isRecord(value))
        return undefined;
    switch (value.type) {
        case 'ready':
            return { type: 'ready' };
        case 'share-connected':
        case 'share-closed': {
            const type = value.type;
            return isTunnelRegistrationIdentity(value)
                ? { type, registrationToken: value.registrationToken, shareId: value.shareId }
                : undefined;
        }
        case 'share-access-state': {
            const state = parseShareAccessState(value);
            return state !== undefined && isTunnelRegistrationIdentity(value)
                ? { ...state, registrationToken: value.registrationToken, shareId: value.shareId } : undefined;
        }
        case 'share-error':
            return isTunnelRegistrationIdentity(value) && typeof value.message === 'string'
                ? { type: 'share-error', registrationToken: value.registrationToken, shareId: value.shareId, message: value.message }
                : undefined;
        case 'share-rpc-cancel':
            return isTunnelRequestIdentity(value)
                ? { type: 'share-rpc-cancel', registrationToken: value.registrationToken, token: value.token, id: value.id, shareId: value.shareId }
                : undefined;
        case 'share-rpc-request':
            return isTunnelRequestIdentity(value) && value.body !== undefined && isShareRpcActor(value.actor)
                ? {
                    type: 'share-rpc-request', registrationToken: value.registrationToken, token: value.token, id: value.id,
                    shareId: value.shareId, body: value.body, actor: value.actor,
                }
                : undefined;
        default:
            return undefined;
    }
}
/**
 * Validate one share spec the owner host asked its worker to carry.
 *
 * Optional fields are checked against the same rules the frame parsers apply; an expiry must be a
 * parseable ISO time, so a registration cannot carry a deadline no reader can enforce.
 * @param value Candidate spec.
 * @returns True when every required field is present with the declared type.
 */
function isTunnelShareSpec(value) {
    if (!isRecord(value))
        return false;
    const mode = value.sessionMode;
    return typeof value.shareId === 'string' && value.shareId !== ''
        && typeof value.sessionId === 'string'
        && typeof value.sessionTitle === 'string'
        && (value.accessMode === 'open' || value.accessMode === 'selected')
        && typeof value.relay === 'string'
        && typeof value.gatewayToken === 'string'
        && typeof value.ownerDisplayName === 'string'
        && (value.ownerProviderId === undefined || typeof value.ownerProviderId === 'string')
        && (value.ownerTenantId === undefined || typeof value.ownerTenantId === 'string')
        && (value.dshVersion === undefined || typeof value.dshVersion === 'string')
        && isOwnerPlatform(value.platform)
        && (value.ownerInstanceId === undefined || typeof value.ownerInstanceId === 'string')
        && (value.allowsFork === undefined || typeof value.allowsFork === 'boolean')
        && (mode === undefined || mode === 'view' || mode === 'write')
        && (value.connection === undefined
            || (isRecord(value.connection) && (value.connection.mode === 'relay' || value.connection.mode === 'direct')))
        && (value.ownerCredential === undefined || typeof value.ownerCredential === 'string')
        && Array.isArray(value.allowedSubjectIds)
        && value.allowedSubjectIds.every(subject => typeof subject === 'string' && subject !== '')
        && (value.expiresAt === undefined
            || (typeof value.expiresAt === 'string' && Number.isFinite(Date.parse(value.expiresAt))));
}
/**
 * Validate a reported owner platform at the IPC parser.
 * @param value Candidate field.
 * @returns True when it is absent or names one of {@link LIVESHARE_OWNER_PLATFORMS}.
 */
function isOwnerPlatform(value) {
    return value === undefined
        || LIVESHARE_OWNER_PLATFORMS.some(platform => platform === value);
}
/**
 * Validate the actor the Relay asserts on one forwarded request.
 * @param value Candidate actor.
 * @returns True when it carries a non-empty provider, tenant, and subject.
 */
function isShareRpcActor(value) {
    if (typeof value !== 'object' || value === null)
        return false;
    const actor = value;
    return typeof actor.providerId === 'string' && actor.providerId !== ''
        && typeof actor.tenantId === 'string' && actor.tenantId !== ''
        && typeof actor.subjectId === 'string' && actor.subjectId !== ''
        && (actor.displayName === undefined || (typeof actor.displayName === 'string' && actor.displayName !== ''))
        && (actor.credential === undefined || typeof actor.credential === 'string');
}
function isRegistrationToken(value) {
    return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function isTunnelRegistrationIdentity(value) {
    return isRegistrationToken(value.registrationToken) && typeof value.shareId === 'string' && value.shareId !== '';
}
/** Validate request correlation fields at the IPC parser. */
function isTunnelRequestIdentity(value) {
    return isTunnelRegistrationIdentity(value) && typeof value.token === 'string' && value.token !== ''
        && Number.isSafeInteger(value.id) && Number(value.id) > 0;
}
/**
 * Validate a committed Relay authority snapshot at wire, IPC, or authenticated HTTP ingress.
 * @param value - Untrusted snapshot fields.
 * @returns Owned snapshot fields, or undefined when any authority field is invalid.
 */
export function parseShareAccessState(value) {
    if (!isRecord(value) || value.type !== 'share-access-state'
        || !Number.isSafeInteger(value.version) || Number(value.version) < 0
        || (value.accessMode !== 'open' && value.accessMode !== 'selected')
        || !isSubjectIds(value.allowedSubjectIds)
        || (value.sessionMode !== 'view' && value.sessionMode !== 'write')
        || (value.allowsFork !== undefined && typeof value.allowsFork !== 'boolean')
        || (value.expiresAt !== undefined && (typeof value.expiresAt !== 'string' || !Number.isFinite(Date.parse(value.expiresAt))))) {
        return undefined;
    }
    return { type: 'share-access-state', version: Number(value.version), accessMode: value.accessMode,
        allowedSubjectIds: [...value.allowedSubjectIds], sessionMode: value.sessionMode,
        ...(value.allowsFork === undefined ? {} : { allowsFork: value.allowsFork }),
        ...(value.expiresAt === undefined ? {} : { expiresAt: value.expiresAt }) };
}
function isSubjectIds(value) {
    return Array.isArray(value) && value.every(id => typeof id === 'string' && id !== '');
}
function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
//# sourceMappingURL=tunnel-protocol.js.map