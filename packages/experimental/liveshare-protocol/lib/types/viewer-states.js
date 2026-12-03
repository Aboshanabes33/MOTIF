/**
 * The conditions one viewer read can end in, and the answer that carries each.
 *
 * A page that cannot name why a read failed states one failure for every cause: a link that never
 * named a share, a share the owner stopped, an owner whose machine is asleep, and a sign-in that
 * expired all reach a reader as the same silence. These are the conditions the Relay may answer a
 * viewer with, each paired with the answer that means it and nothing else, so a page, a test, and an
 * operator all read the same name for what happened.
 *
 * @module @deepseek-ai/dsh-experimental-liveshare-protocol
 */
/**
 * Whether the page may ask again, or the answer is the peer's verdict, for every condition.
 *
 * This is the whole vocabulary the protocol layer publishes: HTTP statuses and error codes belong to
 * the Relay, and copy keys belong to the client. A page, a test, and an operator read one name per
 * condition from here and get the retry decision with it.
 */
export const VIEWER_STATE_REACH = {
    'share-not-found': 'terminal',
    'share-stopped': 'terminal',
    'share-expired': 'terminal',
    'owner-offline': 'retryable',
    'sign-in-expired': 'terminal',
    'access-denied': 'terminal',
    'relay-unreachable': 'retryable',
};
//# sourceMappingURL=viewer-states.js.map