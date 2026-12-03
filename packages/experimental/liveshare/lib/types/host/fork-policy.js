/**
 * Who may fork a shared session, at which boundary, and under which permission ceiling.
 *
 * A fork creates a new session that the viewer owns, while the source session stays untouched, so
 * this decision is the security core of the capability: it binds the child to the trusted viewer
 * subject the Relay asserted and to the share that granted it, refuses anything the share did not
 * authorize, and states the ceiling the child runs under.
 */
import { sharedToolNames } from "./shared-tools.js";
/**
 * Whether one mode includes writing the source session.
 * @param mode Share mode.
 * @returns True only for `write`.
 */
export function modeAllowsSessionWrite(mode) {
    return mode === 'write';
}
/**
 * Read one mode from owner input, keeping the compatibility rules in one place.
 * @param input Untrusted request value for `sessionMode`.
 * @returns The mode, or undefined when the value is neither a mode nor absent.
 */
export function parseSessionMode(input) {
    if (input === undefined || input === null)
        return undefined;
    return input === 'view' || input === 'write' ? input : undefined;
}
/**
 * The ceiling for a shared Session's view tier.
 *
 * Every tool here reads files or has no local file effect; the enforcement layers install a confined
 * replacement for each name and refuse the rest. Tools that could act on the owner's machine or the
 * owner's session state stay absent: `bash` is excluded because an arbitrary shell cannot be bounded to
 * a workspace here, and the schedule, computer-use, and plugin-manager capabilities are capabilities the
 * Host itself owns rather than workspace file operations. Paths every listed tool declares are
 * resolved and checked against the granted workspace before it runs.
 */
export const READ_ONLY_FORK_CEILING = {
    readOnly: true,
    allowedTools: sharedToolNames('view'),
    deniedCapabilities: [
        'bash',
        'pwsh',
        'cua',
        'plugin_manager',
        'schedule_create',
        'schedule_list',
        'schedule_delete',
        'schedule_update',
        'write',
        'edit',
        'settings-write',
        'credentials',
        'plugin-self-modification',
        'subagent',
        'workspace-write',
        'share-management',
    ],
};
/**
 * The ceiling a write-mode scope runs under: the same read surface, plus the two file-mutation tools the
 * installation bounds itself. The installation replaces the deployment's `write` and `edit` with bodies
 * that publish only inside the granted workspace, so "may write" never means "may write anywhere the
 * owner can".
 */
export const WRITE_FORK_CEILING = {
    ...READ_ONLY_FORK_CEILING,
    allowedTools: sharedToolNames('write'),
    deniedCapabilities: READ_ONLY_FORK_CEILING.deniedCapabilities.filter(name => name !== 'write' && name !== 'edit'),
};
/**
 * Decide one fork request.
 * @param share Share state the Relay vouched for.
 * @param request Fork request, including the session the caller named.
 * @param now Current epoch milliseconds, so expiry is judged against the caller's clock source.
 * @returns An allowed decision carrying the boundary and ceiling, or a typed refusal.
 */
export function decideFork(share, request, now) {
    if (share === undefined || share.shareId !== request.shareId) {
        return { ok: false, code: 'share-not-found', message: 'share is not registered' };
    }
    if (share.stopped)
        return { ok: false, code: 'share-stopped', message: 'share is stopped' };
    if (isExpired(share.expiresAt, now)) {
        return { ok: false, code: 'share-expired', message: 'share has expired' };
    }
    if (!share.allowsFork) {
        return {
            ok: false,
            code: 'fork-not-permitted',
            message: 'the owner has not allowed forking this share',
        };
    }
    if (!share.viewerAdmitted) {
        return { ok: false, code: 'viewer-not-authorized', message: 'viewer may not fork this share' };
    }
    // The share names its own sources, so a caller cannot point a fork at another session it can name.
    if (!share.sessionIds.includes(request.sourceSessionId)) {
        return {
            ok: false,
            code: 'source-session-mismatch',
            message: 'the requested session is not one this share carries',
        };
    }
    return { ok: true, boundary: request.atSeq ?? 0, ceiling: READ_ONLY_FORK_CEILING, requestKey: request.requestKey };
}
/**
 * Whether one share's deadline has passed.
 *
 * Exported because every path that acts on a share's behalf re-reads that share before it acts: a fork
 * decision and a shared Session's own prompt both have to refuse an expired share the same way.
 * @param expiresAt - ISO deadline the owner set, or undefined when the share never expires.
 * @param now - Epoch milliseconds to judge against.
 * @returns True when the deadline exists and has passed.
 */
export function isExpired(expiresAt, now) {
    if (expiresAt === undefined)
        return false;
    const parsed = Date.parse(expiresAt);
    return Number.isFinite(parsed) && parsed <= now;
}
//# sourceMappingURL=fork-policy.js.map