/**
 * Owner share-management operations behind the `liveshareShares` Remote.
 *
 * The implementation stays inside the Host's `apply()` closure, where it reads the same share map,
 * Relay authority, worker channel, and persistence queue the sign-in routes and the viewer reader
 * use. This module states the one interface the Remote service calls, so no surface owns a second
 * copy of a side effect.
 * @module @deepseek-ai/dsh-experimental-liveshare/src/host/share-operations
 */
export {};
//# sourceMappingURL=share-operations.js.map