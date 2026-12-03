/**
 * The guard a forked child's own scoped tool runtime runs before every dispatch.
 *
 * It is registered on one child's context, so it speaks for that child alone: it refuses anything the
 * ceiling does not permit, and it decides paths through the host's real filesystem authorization
 * rather than by comparing strings or trusting a tool name. A refusal is a `ToolGuard` denial: the
 * model-facing reason with the structured error identity the tool runtime records, and it is
 * monotonic — nothing downstream can turn it back into an allow.
 */
import { forkToolDecision } from "./fork-ceiling.js";
import { forkToolDenial, outsideWorkspaceDenial } from "./fork-errors.js";
/** The recorded code for each grant refusal a fork tool decision names; a path outside the workspace is a filesystem refusal. */
const REFUSAL_CODES = {
    'fork-ceiling-uninstalled': 'FORK_LIMITS_UNINSTALLED',
    'fork-tool-not-permitted': 'FORK_TOOL_NOT_PERMITTED',
    'fork-child-mismatch': 'FORK_CHILD_MISMATCH',
    'fork-paths-unknown': 'FORK_PATHS_UNKNOWN',
};
/**
 * Decide one tool execution for one child.
 *
 * A name this child's own scope registered is refused before the ceiling reads it, so shadowing a
 * permitted name cannot smuggle in a different tool. A permitted read tool is then allowed only when
 * every path it names is authorized; a tool whose effect cannot be established, or whose paths cannot
 * be authorized, is refused rather than allowed by default. An empty path set is not evidence of no
 * paths: it is allowed only when the tool itself declares that it has no filesystem effect, so an
 * unparsed argument list cannot slip through. `bash` and the other acting capabilities never reach
 * the path check.
 * @param ceiling Ceiling enforced for that child.
 * @param request Execution facts the host extracted.
 * @param ports Host filesystem and enforcement services.
 * @returns Allowed, or the reason to refuse.
 */
export function decideForkToolUse(ceiling, request, ports) {
    const decision = forkToolDecision(ceiling, {
        childSessionId: request.childSessionId,
        sessionId: request.childSessionId,
        tool: request.tool,
    });
    if (!decision.ok)
        return decision;
    if (!ports.toolIsTrusted(request.childSessionId, request.tool)) {
        return {
            ok: false,
            code: 'fork-tool-not-permitted',
            message: `a fork may not use ${request.tool}, which this host did not install`,
        };
    }
    if (request.paths === undefined) {
        return {
            ok: false,
            code: 'fork-paths-unknown',
            message: 'a fork may not run a tool whose paths could not be established',
        };
    }
    if (request.paths.length === 0 && !request.noFileEffect) {
        return {
            ok: false,
            code: 'fork-paths-unknown',
            message: 'a fork may not run a tool whose filesystem effect could not be established',
        };
    }
    for (const path of request.paths) {
        if (!ports.authorizeReadPath(request.childSessionId, path, request.token)) {
            return {
                ok: false,
                code: 'fork-path-outside-workspace',
                message: 'a fork may only read inside the workspace it was granted',
            };
        }
    }
    return { ok: true };
}
/**
 * Build the guard one child's tool runtime registers.
 *
 * The returned function matches `ToolGuard` structurally — a denial with its error identity or undefined — so the host
 * registers it with `tools.guard(...)` on the child's own context without this package depending on the
 * tool runtime.
 * @param ports Host services the guard cannot decide for itself.
 * @param ceilingOf Ceiling installed for one child.
 * @param describe Names that tool's arguments, from its own description: the paths it touches, or
 * undefined when they cannot be established, and whether it touches no filesystem at all.
 * @returns The guard to register, which refuses whenever the child cannot be attributed.
 */
export function forkToolGuard(ports, ceilingOf, describe) {
    return (execution) => {
        const childSessionId = ports.childOf(execution);
        // An execution this guard cannot attribute to a child is refused: the guard speaks for children,
        // and an unattributed call is not one it can vouch for.
        if (childSessionId === undefined)
            return forkToolDenial('a fork may not act without a child session', 'FORK_CHILD_UNKNOWN');
        if (!ports.enforcementInstalled(childSessionId)) {
            return forkToolDenial('read-only execution limits are not installed for this fork', 'FORK_LIMITS_UNINSTALLED');
        }
        const decision = decideForkToolUse(ceilingOf(childSessionId), {
            childSessionId,
            tool: execution.name,
            ...describe(execution),
            ...(execution.token === undefined ? {} : { token: execution.token }),
        }, ports);
        if (decision.ok)
            return undefined;
        return decision.code === 'fork-path-outside-workspace'
            ? outsideWorkspaceDenial(decision.message)
            : forkToolDenial(decision.message, REFUSAL_CODES[decision.code]);
    };
}
/**
 * Install one child's execution limit and return its disposer.
 *
 * The child context owns one persistent guard. Reinstallation replaces its verdict source and
 * decision together, without retaining the previous installation's path verdicts. Calls fail closed
 * while no installation is published, including registration failure and release.
 *
 * The enforcement record is written only after both runtime registrations succeed. Release drops
 * that record and the verdict producer, but leaves the context's guard registered; an obsolete
 * disposer cannot release a successor. Scope teardown owns the persistent guard's removal.
 * @param input Child to enforce, the ceiling to enforce, and the guard to register.
 * @param ports Host context lookup, guard registration, and enforcement record.
 * @returns The disposer that releases the limit, or undefined when nothing was installed.
 */
export function installChildEnforcement(input, ports) {
    const context = ports.contextOf(input.childSessionId);
    if (context === undefined)
        return undefined;
    const scoped = context;
    let owner = Object.hasOwn(scoped, 'liveshareForkToolGuard') ? scoped.liveshareForkToolGuard : undefined;
    owner?.installation?.dispose();
    const disposeVerdicts = ports.registerVerdictSource(context, input.verdictSource);
    if (disposeVerdicts === undefined)
        return undefined;
    if (owner === undefined) {
        const created = {};
        if (ports.registerGuard(context, execution => created.installation === undefined
            ? forkToolDenial('read-only execution limits are not installed for this fork', 'FORK_LIMITS_UNINSTALLED')
            : created.installation.guard(execution)) === undefined) {
            disposeVerdicts();
            return undefined;
        }
        // An inherited context must not reuse its ancestor's guard owner.
        Object.defineProperty(scoped, 'liveshareForkToolGuard', { value: created });
        owner = created;
    }
    if (!ports.recordEnforcement(input.childSessionId, input.ceiling)) {
        disposeVerdicts();
        return undefined;
    }
    const held = owner;
    const installation = {
        guard: input.guard,
        dispose: () => {
            if (held.installation !== installation)
                return;
            delete held.installation;
            disposeVerdicts();
            ports.releaseEnforcement(input.childSessionId);
        },
    };
    held.installation = installation;
    return installation.dispose;
}
//# sourceMappingURL=fork-tool-guard.js.map