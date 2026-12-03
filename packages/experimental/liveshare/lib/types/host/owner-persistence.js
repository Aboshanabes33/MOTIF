/**
 * Owner state file: the Relay override, the shares this host restores, and the Relay rows it owes.
 *
 * One JSON document holds everything this host must survive a restart with, and every write is
 * serialized per file so the newest content is the one that lands last.
 * @module @deepseek-ai/dsh-experimental-liveshare/src/host/owner-persistence
 */
import { randomBytes } from 'node:crypto';
import { base64Url } from "./base64-url.js";
import { existsSync, readFileSync } from 'node:fs';
import { writeFileAtomic } from '@deepseek-ai/dsh-atomic-write';
import { normalizeRelayUrl } from "./relay-url.js";
import { isRecord } from "./wire-json.js";
/**
 * Read this host's owner state file, creating an empty state when it does not exist.
 *
 * Every stored share names the Relay it was published to, and a record without one is invalid: this
 * build has no configured address to read such a share against, and LiveShare has never shipped a
 * state file that omits the field.
 * @param file - Owner state file path.
 * @returns The loaded saved address, instance id, shares, and owed Relay rows.
 */
export function loadOwnerState(file) {
    if (!existsSync(file))
        return { instanceId: newInstanceId(), shares: new Map(), pendingRemovals: new Map() };
    let parsed;
    try {
        parsed = JSON.parse(readFileSync(file, 'utf8'));
    }
    catch {
        throw new Error(`liveshare-share-host: invalid owner state file ${file}`);
    }
    if (!isRecord(parsed) || !Array.isArray(parsed.shares)) {
        throw new Error(`liveshare-share-host: invalid owner state file ${file}`);
    }
    const relayUrl = persistedRelayUrl(parsed.relayUrl, file);
    const persistedInstanceId = parsed.instanceId;
    const instanceId = typeof persistedInstanceId === 'string' && persistedInstanceId !== ''
        ? persistedInstanceId
        : newInstanceId();
    const shares = new Map(parsed.shares.map((value) => {
        if (!isPersistedOwnerShare(value)) {
            throw new Error(`liveshare-share-host: invalid owner state file ${file}`);
        }
        const relay = normalizeRelayUrl(value.relay);
        return [value.shareId, {
                shareId: value.shareId,
                sessionIds: restoredSessionIds(value),
                sessionTitle: value.sessionTitle,
                accessMode: storedAccessMode(value.accessMode),
                link: `${relay}/?shareId=${encodeURIComponent(value.shareId)}`,
                relay,
                gatewayToken: value.gatewayToken,
                allowedSubjectIds: [...value.allowedSubjectIds],
                ...(value.access === undefined ? {} : { access: { ...value.access, mode: storedAccessMode(value.access.mode) } }),
                revision: 1,
                createdAt: value.createdAt,
                ...(value.expiresAt === undefined ? {} : { expiresAt: value.expiresAt }),
                // A record with no tier reads back as `view`; the record's own switch decides forking.
                sessionMode: value.sessionMode === 'write' ? 'write' : 'view',
                allowsFork: value.allowsFork === true,
                ...(viewerPluginsOf(value).length === 0 ? {} : { viewerPlugins: viewerPluginsOf(value) }),
                viewerPluginAccess: accessOf(value),
                online: false,
            }];
    }));
    const pendingRemovals = new Map();
    const persistedRemovals = parsed.pendingRemovals;
    for (const value of Array.isArray(persistedRemovals) ? persistedRemovals : []) {
        if (!isPendingRelayRemoval(value)) {
            throw new Error(`liveshare-share-host: invalid owner state file ${file}`);
        }
        pendingRemovals.set(value.shareId, {
            relay: normalizeRelayUrl(value.relay),
            shareId: value.shareId,
            gatewayToken: value.gatewayToken,
        });
    }
    return { instanceId, ...(relayUrl === undefined ? {} : { relayUrl }), shares, pendingRemovals };
}
/**
 * Write this host's owner state, serialized per file so the newest content lands last.
 * @param file - Owner state file path.
 * @param relayUrl - Relay override currently in force, when the owner set one.
 * @param instanceId - Identity of this owner instance.
 * @param shares - Shares to store.
 * @param pendingRemovals - Relay rows this host still owes a deletion.
 * @returns Completion of this write, including any failure the caller reports.
 */
export function writeOwnerState(file, relayUrl, instanceId, shares, pendingRemovals) {
    const persisted = [...shares.values()].map(share => ({
        shareId: share.shareId,
        sessionIds: [...share.sessionIds],
        sessionTitle: share.sessionTitle,
        accessMode: share.accessMode,
        relay: share.relay,
        gatewayToken: share.gatewayToken,
        allowedSubjectIds: [...share.allowedSubjectIds],
        ...(share.access === undefined ? {} : { access: share.access }),
        createdAt: share.createdAt,
        ...(share.expiresAt === undefined ? {} : { expiresAt: share.expiresAt }),
        ...(share.allowsFork ? { allowsFork: true } : {}),
        sessionMode: share.sessionMode,
        ...(share.viewerPlugins === undefined ? {} : { viewerPlugins: share.viewerPlugins }),
        ...(share.viewerPluginAccess === undefined ? {} : { viewerPluginAccess: share.viewerPluginAccess }),
    }));
    const removals = [...pendingRemovals.values()].map(entry => ({
        relay: entry.relay,
        shareId: entry.shareId,
        gatewayToken: entry.gatewayToken,
    }));
    const content = JSON.stringify({
        instanceId,
        ...(relayUrl === undefined ? {} : { relayUrl }),
        shares: persisted,
        ...(removals.length === 0 ? {} : { pendingRemovals: removals }),
    }, null, 2);
    // The map holds only chains whose failures are already absorbed below, so the next write chained
    // on them can never observe a rejection.
    const write = (ownerStateWrites.get(file) ?? Promise.resolve())
        .then(() => writeFileAtomic(file, content, { mode: 0o600, dirMode: 0o700 }));
    ownerStateWrites.set(file, write.catch(() => undefined));
    return write;
}
/** One state file's in-flight writes, so the newest content is the one that lands last. */
const ownerStateWrites = new Map();
/**
 * Whether one stored value is a Relay row this host still owes a deletion.
 * @param value - Parsed state file entry.
 * @returns True when the entry names a Relay, a share, and the token that deletes its row.
 */
function isPendingRelayRemoval(value) {
    return isRecord(value)
        && typeof value.relay === 'string' && value.relay !== ''
        && typeof value.shareId === 'string' && value.shareId !== ''
        && typeof value.gatewayToken === 'string' && value.gatewayToken !== '';
}
/** One owner DSH instance id, minted on first use and kept in the owner state file. */
function newInstanceId() {
    return base64Url(randomBytes(9));
}
function persistedRelayUrl(value, file) {
    if (value === undefined)
        return undefined;
    if (typeof value !== 'string' || value === '') {
        throw new Error(`liveshare-share-host: invalid owner state file ${file}`);
    }
    return normalizeRelayUrl(value);
}
/**
 * Whether one stored value is a group of plugin endpoints a share exposed.
 *
 * The names are only checked as strings: the `share-viewer` policy intersects them with the plugins'
 * live declarations, so a name nothing declares can never expose an endpoint.
 * @param value - Parsed state file entry.
 * @returns True when the entry names a plugin and its endpoint lists.
 */
function isViewerPluginPolicy(value) {
    return isRecord(value)
        && typeof value.plugin === 'string' && value.plugin !== ''
        && (value.mode === 'all' || value.mode === 'none' || value.mode === 'selected')
        && (value.endpoints === undefined
            || (Array.isArray(value.endpoints) && value.endpoints.every(action => typeof action === 'string')));
}
/**
 * Read the mode a state file stored, mapping the retired `approval` spelling to `selected`.
 * @param mode - Access mode as the state file recorded it.
 * @returns The mode this build's runtime and wire surfaces use.
 */
export function storedAccessMode(mode) {
    return mode === 'approval' ? 'selected' : mode;
}
function isPersistedOwnerShare(value) {
    return isRecord(value)
        && typeof value.shareId === 'string' && value.shareId !== ''
        && (value.sessionIds === undefined
            ? typeof value.sessionId === 'string' && value.sessionId !== ''
            : isSessionIdList(value.sessionIds))
        && typeof value.sessionTitle === 'string'
        && (value.accessMode === 'open' || value.accessMode === 'selected' || value.accessMode === 'approval')
        && typeof value.relay === 'string' && value.relay !== ''
        && typeof value.gatewayToken === 'string' && value.gatewayToken !== ''
        && Array.isArray(value.allowedSubjectIds)
        && value.allowedSubjectIds.every(subject => typeof subject === 'string')
        && (value.access === undefined || isShareAccessSummary(value.access))
        && typeof value.createdAt === 'string'
        && (value.expiresAt === undefined || typeof value.expiresAt === 'string')
        && (value.allowsFork === undefined || typeof value.allowsFork === 'boolean')
        && (value.viewerPlugins === undefined
            || (Array.isArray(value.viewerPlugins) && value.viewerPlugins.every(isViewerPluginPolicy)))
        && (value.viewerPluginAccess === undefined || value.viewerPluginAccess === 'all'
            || value.viewerPluginAccess === 'none' || value.viewerPluginAccess === 'custom')
        && (value.sessionMode === undefined || value.sessionMode === 'view' || value.sessionMode === 'write');
}
/**
 * Whether one stored source list names non-empty Session ids with the primary first.
 * @param value - Parsed field.
 * @param primary - The record's own primary Session id.
 * @returns True when the field is a usable source list.
 */
function isSessionIdList(value) {
    return Array.isArray(value)
        && value.length > 0
        && value.every(id => typeof id === 'string' && id !== '');
}
/**
 * Read a stored source list, deriving it from the legacy field for records written before it existed.
 * @param value - Stored share record, already validated.
 * @returns The source list, primary first.
 */
function restoredSessionIds(value) {
    if (value.sessionIds !== undefined)
        return [...value.sessionIds];
    /* v8 ignore next 3 -- the validator admits a record only with one of the two fields. */
    if (value.sessionId === undefined) {
        throw new Error('liveshare-share-host: a stored share carries no source Session');
    }
    return [value.sessionId];
}
/**
 * Read one stored share's per-plugin policies.
 * @param value - Stored share record.
 * @returns The stored policies, or an empty list.
 */
function viewerPluginsOf(value) {
    return value.viewerPlugins ?? [];
}
/**
 * Read one stored share's global plugin switch, migrating records written before `custom` existed.
 * @param value - Stored share record.
 * @returns `all`/`custom` as stated; any other value follows nonempty per-plugin policies.
 */
function accessOf(value) {
    if (value.viewerPluginAccess === 'all' || value.viewerPluginAccess === 'custom')
        return value.viewerPluginAccess;
    return (value.viewerPlugins?.length ?? 0) > 0 ? 'custom' : 'none';
}
function isShareAccessSummary(value) {
    if (!isRecord(value))
        return false;
    return (value.mode === 'open' || value.mode === 'selected' || value.mode === 'approval')
        && Array.isArray(value.selected)
        && value.selected.every(isShareAccessSelection)
        && Array.isArray(value.deploymentAllowedSubjectIds)
        && value.deploymentAllowedSubjectIds.every(subject => typeof subject === 'string')
        && Array.isArray(value.shareAllowedSubjectIds)
        && value.shareAllowedSubjectIds.every(subject => typeof subject === 'string')
        && typeof value.broadenedByDeploymentSubjects === 'boolean'
        && value.identityKeyAcl === true;
}
function isShareAccessSelection(value) {
    return isRecord(value)
        && typeof value.providerId === 'string' && value.providerId !== ''
        && typeof value.tenantId === 'string' && value.tenantId !== ''
        && typeof value.subjectId === 'string' && value.subjectId !== ''
        && typeof value.identityKey === 'string' && value.identityKey !== '';
}
//# sourceMappingURL=owner-persistence.js.map