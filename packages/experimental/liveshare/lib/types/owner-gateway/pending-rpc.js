/** Correlate IPC requests by worker-issued tokens and Relay ids by their exact socket. */
import { randomUUID } from 'node:crypto';
/** Request identities remain distinct when a Relay reconnects and reuses its numeric ids. */
export class PendingRpc {
    tokens = new Map();
    owners = new Map();
    /**
     * Register a request with a new IPC token.
     * @param shareId Share carrying the request.
     * @param id Relay id on this socket.
     * @param owner Exact socket that received the request.
     * @returns Registered request; an existing id must be cancelled before reuse on the same socket.
     */
    add(shareId, id, owner) {
        const request = { token: randomUUID(), shareId, id, owner, since: Date.now() };
        let requests = this.owners.get(owner);
        if (requests === undefined) {
            requests = new Map();
            this.owners.set(owner, requests);
        }
        if (requests.has(id))
            throw new Error('Relay request id is already pending on this socket');
        requests.set(id, request);
        this.tokens.set(request.token, request);
        return request;
    }
    /**
     * Claim an answer only when all IPC correlation fields match.
     * @param answer Token, share and Relay id echoed by the Host.
     * @returns The request removed from pending state, or undefined for a stale or mismatched answer.
     */
    take(answer) {
        const request = this.tokens.get(answer.token);
        if (request === undefined || request.shareId !== answer.shareId || request.id !== answer.id)
            return undefined;
        return this.cancel(request.owner, request.id);
    }
    /**
     * Remove one socket-local request.
     * @param owner Socket receiving the cancellation.
     * @param id Relay id on that socket.
     * @returns Removed request for cancellation notification, or undefined if it already settled.
     */
    cancel(owner, id) {
        const requests = this.owners.get(owner);
        const request = requests?.get(id);
        if (request === undefined)
            return undefined;
        this.tokens.delete(request.token);
        requests?.delete(id);
        if (requests?.size === 0)
            this.owners.delete(owner);
        return request;
    }
    /**
     * Remove all requests on a closed socket.
     * @param owner Socket being disposed.
     * @returns Removed requests for Host cancellation notifications.
     */
    clear(owner) {
        const requests = [...(this.owners.get(owner)?.values() ?? [])];
        for (const request of requests)
            this.tokens.delete(request.token);
        this.owners.delete(owner);
        return requests;
    }
}
//# sourceMappingURL=pending-rpc.js.map