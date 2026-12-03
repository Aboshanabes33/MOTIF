/**
 * Lifecycle state of one viewer reader: streams, calls, reader Peers, and share refusals.
 *
 * Every viewer request is admitted against the share's lifecycle here, and every resource a request
 * opens — a reader Peer, an open stream, an in-flight call, a child's enforcement — is released from
 * this module. Closing a share or a viewer walks exactly the resources that belong to it.
 * @module @deepseek-ai/dsh-experimental-liveshare/src/host/viewer-lifecycle
 */
import { identityKeyOf } from '@deepseek-ai/dsh-experimental-liveshare-protocol';
import { isExpired } from "./fork-policy.js";
import { shareViewerPrincipal } from "./viewer-principal.js";
function sameActor(left, right) {
    return identityKeyOf(left) === identityKeyOf(right);
}
/**
 * How long one open viewer stream may stay unpolled before this host releases it.
 *
 * A page polls each open stream without pause and one poll's hold is {@link STREAM_POLL_HOLD_MS}, so a
 * stream nothing has polled for this long belongs to a page that is gone: closed, discarded by the
 * browser, or offline past its own reconnect backoff. Releasing it stops this host holding the stream
 * and the upstream subscription the owner's gateway opened for it. The value is many poll holds, so an
 * ordinary reconnect or one slow answer never costs a stream the page is still reading.
 */
export const VIEWER_STREAM_IDLE_TTL_MS = 120_000;
/** How often open streams are checked against {@link VIEWER_STREAM_IDLE_TTL_MS}. */
const STREAM_SWEEP_INTERVAL_MS = 30_000;
/**
 * The refusal one share's own lifecycle applies, whatever a viewer asks through it.
 *
 * A share the owner stopped and one whose deadline passed authorize nothing. The write path reads these
 * two verdicts before it drives a Session; every read path reads them here, so a viewer cannot keep
 * reading a share the owner ended. Share state this host cannot read — a host that publishes none — is
 * not a refusal this function may name.
 * @param share - Share state as the owner host holds it, when it holds one.
 * @returns The refusal, or undefined while the share may serve.
 */
export function shareLifecycleRefusal(share) {
    if (share === undefined)
        return undefined;
    if (share.stopped) {
        return { status: 403, body: { error: 'share-stopped', message: 'this share is stopped' } };
    }
    if (isExpired(share.expiresAt, Date.now())) {
        return { status: 403, body: { error: 'share-expired', message: 'this share has expired' } };
    }
    return undefined;
}
/**
 * Build the lifecycle state of one viewer reader.
 * @param deps - Host services and the share-to-Session lookup.
 * @returns Lifecycle state and refusal answers.
 */
export function createViewerLifecycle(deps) {
    const streams = new Map();
    const calls = new Set();
    // The current call reports the refreshed refusal itself; other work still loses admission immediately.
    const refreshAdmission = async (shareId, signal) => {
        const current = [...calls].find(call => call.signal === signal);
        if (current !== undefined)
            current.refreshing = true;
        try {
            await deps.refreshAdmission?.(shareId, signal);
        }
        finally {
            if (current !== undefined)
                current.refreshing = false;
        }
    };
    const cancelCalls = (shareId, actor) => {
        for (const call of calls) {
            if (call.shareId !== shareId || (actor !== undefined && !sameActor(call.actor, actor)))
                continue;
            calls.delete(call);
            call.controller.abort(new Error(actor === undefined ? 'Share access ended' : 'Viewer access ended'));
        }
    };
    const opening = new Map();
    /** Live enforcement per child, released with the child's share so a disposal refuses again. */
    const enforcement = new Map();
    const key = (shareId, id) => `${shareId}\u0000${String(id)}`;
    const streamIsCurrent = (shareId, id, stream) => !stream.controller.signal.aborted && streams.get(key(shareId, id)) === stream;
    /**
     * One Peer per share and reader, created on its first dispatch.
     *
     * Every page and tab of one reader shares it: the viewer channel carries no connection identity. A
     * disposed Peer is replaced on the reader's next admitted request, and a call still in flight on the
     * disposed one is refused by the Gateway.
     */
    const peers = new Map();
    const peerKey = (shareId, actor) => `${shareId}\u0000${identityKeyOf(actor)}`;
    const peerFor = (shareId, actor) => {
        const connection = deps.connection;
        if (connection === undefined)
            return undefined;
        const held = peers.get(peerKey(shareId, actor));
        if (held !== undefined && !held.peer.signal.aborted)
            return held.peer;
        const peer = connection.createPeer({ principal: shareViewerPrincipal(shareId, actor) });
        peers.set(peerKey(shareId, actor), { shareId, actor, peer });
        return peer;
    };
    const disposePeers = (matches) => {
        for (const [entryKey, entry] of peers) {
            if (!matches(entry))
                continue;
            peers.delete(entryKey);
            entry.peer.dispose().catch((error) => {
                // Disposal failures belong to the registrations the Peer carried; the reader is already detached.
                console.warn(`[liveshare] viewer peer disposal failed share=${entry.shareId}`
                    + ` error=${error instanceof Error ? error.message : String(error)}`);
            });
        }
    };
    /** Timer sweeping streams nothing polls; armed while this reader holds at least one stream. */
    let sweepTimer;
    const stopSweep = () => {
        if (sweepTimer === undefined)
            return;
        clearInterval(sweepTimer);
        sweepTimer = undefined;
    };
    /**
     * Release every stream no page has polled within {@link VIEWER_STREAM_IDLE_TTL_MS}.
     *
     * A page that closed, crashed, or lost its network leaves its streams behind: the client's own
     * `stream-cancel` travels the same request/poll channel as its reads and is dropped with them, so
     * nothing else tells this host the reader is gone. Idleness is that signal, and releasing a stream
     * aborts the upstream subscription the owner's gateway opened for it.
     */
    const sweepIdleStreams = () => {
        const now = Date.now();
        for (const [streamKey, stream] of streams) {
            const idleMs = now - stream.lastPolledAt;
            if (idleMs <= VIEWER_STREAM_IDLE_TTL_MS)
                continue;
            streams.delete(streamKey);
            stream.controller.abort();
            void stream.iterator.return?.(undefined).catch(() => undefined);
            console.warn(`[liveshare] viewer stream reclaimed share=${stream.shareId}`
                + ` streamId=${String(stream.id)} idleMs=${String(idleMs)}`);
        }
        if (streams.size === 0)
            stopSweep();
    };
    const armSweep = () => {
        if (sweepTimer !== undefined)
            return;
        const timer = setInterval(sweepIdleStreams, STREAM_SWEEP_INTERVAL_MS);
        // Idle cleanup is not work the process owes anyone: it must never hold a host open by itself.
        timer.unref();
        sweepTimer = timer;
    };
    /** Drop the sweep timer once the last stream is gone, so an idle reader keeps no timer at all. */
    const stopSweepWhenIdle = () => {
        if (streams.size === 0)
            stopSweep();
    };
    const release = (shareId, id) => {
        const streamKey = key(shareId, id);
        const reserved = opening.get(streamKey);
        if (reserved !== undefined) {
            opening.delete(streamKey);
            reserved.controller.abort();
        }
        const stream = streams.get(streamKey);
        if (stream === undefined)
            return;
        streams.delete(streamKey);
        stream.controller.abort();
        void stream.iterator.return?.(undefined).catch(() => undefined);
        stopSweepWhenIdle();
    };
    /**
     * The answer refusing one viewer request over a share this host may no longer serve it through.
     *
     * The verdicts are the write path's own, so one share state reads the same whatever a viewer asks:
     * a stopped share is `share-stopped`, a share past its deadline is `share-expired`, and a viewer whose
     * grant ended is `viewer-not-authorized`. Each is a stable code the served page already classifies as
     * terminal, so a refused read states the reason instead of reconnecting around it. A host with no
     * share state to read — the focused reader tests — invents no refusal.
     * @param shareId - Share the request arrived through.
     * @param actor - Viewer identity the Relay asserted.
     * @returns The refusal, or undefined while the share may still serve this viewer.
     */
    const shareRefusal = (shareId, actor) => {
        const lifecycle = shareLifecycleRefusal(deps.forkStateOf?.(shareId));
        if (lifecycle !== undefined)
            return lifecycle;
        if (deps.viewerStillAdmitted === undefined)
            return undefined;
        return deps.viewerStillAdmitted(shareId, actor)
            ? undefined
            : {
                status: 403,
                body: {
                    error: 'viewer-not-authorized',
                    message: 'this viewer no longer holds access to this share',
                },
            };
    };
    /**
     * The policy's refusal of one reader prompt or cancel on one Session, as the page's refusal answer.
     * @param shareId - Share the request arrived through.
     * @param actor - Viewer identity the Relay asserted.
     * @param action - `session/prompt` or `session/cancel`.
     * @param sessionId - Session the request names.
     * @param concrete - True for the call about to be dispatched, false for the snapshot rule.
     * @returns The refusal, or undefined while the policy allows the request.
     */
    const accessRefusal = (shareId, actor, action, sessionId, concrete) => {
        const reason = deps.writeRefusal?.(shareViewerPrincipal(shareId, actor), action, sessionId, concrete);
        return reason === undefined ? undefined : { reason, status: 403, body: { error: reason } };
    };
    function cancelPendingCalls(shareId) {
        cancelCalls(shareId);
    }
    function recheckAdmission(shareId) {
        for (const call of calls) {
            if (call.shareId === shareId && !call.refreshing && shareRefusal(shareId, call.actor) !== undefined) {
                call.controller.abort(new Error('Viewer access ended'));
            }
        }
        for (const held of [...opening.values(), ...streams.values()]) {
            if (held.shareId === shareId && shareRefusal(shareId, held.actor) !== undefined) {
                for (const [streamKey, candidate] of opening) {
                    if (candidate === held) {
                        opening.delete(streamKey);
                        candidate.controller.abort();
                    }
                }
                for (const candidate of streams.values()) {
                    if (candidate === held)
                        release(shareId, candidate.id);
                }
            }
        }
        disposePeers(entry => entry.shareId === shareId && shareRefusal(shareId, entry.actor) !== undefined);
    }
    function closeShare(shareId) {
        cancelCalls(shareId);
        for (const [streamKey, reserved] of opening) {
            if (reserved.shareId !== shareId)
                continue;
            opening.delete(streamKey);
            reserved.controller.abort();
        }
        for (const [streamKey, stream] of streams) {
            if (stream.shareId === shareId) {
                streams.delete(streamKey);
                stream.controller.abort();
                void stream.iterator.return?.(undefined).catch(() => undefined);
            }
        }
        stopSweepWhenIdle();
        disposePeers(entry => entry.shareId === shareId);
        // A share going away takes its children's limits with it, so a child that outlives its share
        // refuses again rather than running under a limit nobody can attribute.
        for (const [childSessionId, releaseEnforcement] of enforcement) {
            if (deps.forks?.find(childSessionId)?.shareId !== shareId)
                continue;
            releaseEnforcement();
            enforcement.delete(childSessionId);
        }
    }
    function closeViewerStreams(shareId, viewer) {
        cancelCalls(shareId, viewer);
        let released = 0;
        for (const [streamKey, reserved] of opening) {
            if (reserved.shareId !== shareId || !sameActor(reserved.actor, viewer))
                continue;
            opening.delete(streamKey);
            reserved.controller.abort();
            released += 1;
        }
        for (const [streamKey, stream] of streams) {
            if (stream.shareId !== shareId || !sameActor(stream.actor, viewer))
                continue;
            streams.delete(streamKey);
            stream.controller.abort();
            void stream.iterator.return?.(undefined).catch(() => undefined);
            released += 1;
        }
        stopSweepWhenIdle();
        disposePeers(entry => entry.shareId === shareId && sameActor(entry.actor, viewer));
        return released;
    }
    function close() {
        for (const call of calls)
            call.controller.abort(new Error('Viewer service disposed'));
        calls.clear();
        for (const reserved of opening.values())
            reserved.controller.abort();
        opening.clear();
        for (const stream of streams.values()) {
            stream.controller.abort();
            void stream.iterator.return?.(undefined).catch(() => undefined);
        }
        streams.clear();
        stopSweep();
        disposePeers(() => true);
        for (const releaseEnforcement of enforcement.values())
            releaseEnforcement();
        enforcement.clear();
    }
    /** The share's lifecycle refusal followed by the policy's write refusal. */
    const trustedState = (shareId, actor, action, source) => shareRefusal(shareId, actor) ?? accessRefusal(shareId, actor, action, source, true);
    function beginCall(shareId, actor, controller, signal) {
        const call = { shareId, actor, controller, signal, refreshing: false };
        calls.add(call);
        return call;
    }
    function endCall(call) {
        calls.delete(call);
    }
    function streamOf(shareId, id) {
        return streams.get(key(shareId, id));
    }
    function openingOf(shareId, id) {
        return opening.get(key(shareId, id));
    }
    function reserveOpening(shareId, id, reservation) {
        opening.set(key(shareId, id), reservation);
    }
    function releaseOpening(shareId, id, reservation) {
        const streamKey = key(shareId, id);
        if (opening.get(streamKey) !== reservation)
            return false;
        opening.delete(streamKey);
        return true;
    }
    function registerStream(stream) {
        streams.set(key(stream.shareId, stream.id), stream);
        armSweep();
    }
    function holdEnforcement(childSessionId, releaseEnforcement) {
        enforcement.set(childSessionId, releaseEnforcement);
    }
    return {
        shareRefusal,
        accessRefusal,
        trustedState,
        refreshAdmission,
        beginCall,
        endCall,
        peerFor,
        disposePeers,
        streamOf,
        openingOf,
        reserveOpening,
        releaseOpening,
        registerStream,
        release,
        streamIsCurrent,
        armSweep,
        holdEnforcement,
        cancelPendingCalls,
        recheckAdmission,
        closeShare,
        closeViewerStreams,
        close,
    };
}
//# sourceMappingURL=viewer-lifecycle.js.map