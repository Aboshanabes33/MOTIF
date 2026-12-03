/**
 * What a forked child may actually do, decided per request rather than per session.
 *
 * A ceiling that is only a list of settings is not a limit: the child would run with the owner's
 * tools and only be asked not to use them. This decides each attempted tool use against the installed
 * ceiling, so the permitted set is what a child can do — read inside the bounded workspace — and
 * everything that could reach the owner's machine, session, permissions, or another child is refused
 * by name.
 */
/**
 * Decide one tool use by a forked child.
 * @param ceiling Ceiling installed on this host, or undefined when none is.
 * @param request The attempted use.
 * @returns Allowed, or the named reason it is refused.
 */
export function forkToolDecision(ceiling, request) {
    if (ceiling === undefined) {
        return {
            ok: false,
            code: 'fork-ceiling-uninstalled',
            message: 'read-only execution limits are not installed on this host',
        };
    }
    // The page may only use the tools of the child it holds: one child reaching into another, or into
    // the source session, is the crossing this refuses.
    if (request.sessionId !== request.childSessionId) {
        return {
            ok: false,
            code: 'fork-child-mismatch',
            message: 'this session is not the fork this tool use came from',
        };
    }
    if (!ceiling.allowedTools.includes(request.tool)
        || ceiling.deniedCapabilities.includes(request.tool)) {
        return {
            ok: false,
            code: 'fork-tool-not-permitted',
            message: `a fork may not use ${request.tool}`,
        };
    }
    return { ok: true };
}
//# sourceMappingURL=fork-ceiling.js.map