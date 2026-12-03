/**
 * Owner-side reader for one share's viewer requests: assembly and the host services it reads.
 *
 * The Relay forwards each request unread, so this module is its only reader on the owner side. The
 * reader is assembled from three cooperating parts: {@link createViewerLifecycle} owns streams, calls,
 * Peers, and lifecycle refusals; {@link createViewerFork} owns fork orchestration and branch facts;
 * {@link createViewerDispatch} classifies and answers each request. This module states the services
 * those parts read and the interface the host mounts, so a host sees one reader with one contract.
 * @module @deepseek-ai/dsh-experimental-liveshare/src/host/viewer-read
 */
import { createViewerDispatch } from "./viewer-dispatch.js";
import { createViewerFork } from "./viewer-fork.js";
import { createViewerLifecycle } from "./viewer-lifecycle.js";
export { VIEWER_STREAM_IDLE_TTL_MS } from "./viewer-lifecycle.js";
/**
 * Build the owner-side reader.
 * @param deps - Host services and the share-to-Session lookup.
 * @returns Reader answering viewer requests for every share this host publishes.
 */
export function createViewerReadService(deps) {
    const lifecycle = createViewerLifecycle(deps);
    // The fork and the dispatch call each other: a fork call goes through the dispatch, and a
    // dispatched fork request goes through the fork orchestrator. Each side asks for the other only
    // while answering a request, so one late binding breaks the construction cycle.
    const fork = createViewerFork({ deps, lifecycle, dispatch: () => dispatch });
    const dispatch = createViewerDispatch({ deps, lifecycle, fork: () => fork });
    return {
        answer: (shareId, request, actor, signal) => dispatch.answer(shareId, request, actor, signal),
        cancelPendingCalls: (shareId) => { lifecycle.cancelPendingCalls(shareId); },
        recheckAdmission: (shareId) => { lifecycle.recheckAdmission(shareId); },
        closeShare: (shareId) => { lifecycle.closeShare(shareId); },
        closeViewerStreams: (shareId, viewer) => lifecycle.closeViewerStreams(shareId, viewer),
        close: () => { lifecycle.close(); },
    };
}
//# sourceMappingURL=viewer-read.js.map