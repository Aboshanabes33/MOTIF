/**
 * The tool surface a shared Session and its fork children may use.
 *
 * The source-session sandbox and each fork child's limit read this one table, so both admit the same
 * tools at the same tiers. Each entry states how that tool's own arguments name workspace paths and how
 * a checked call is handed back with canonical paths; a tool the table does not name is refused.
 * @module @deepseek-ai/dsh-experimental-liveshare/src/host/shared-tools
 */
import { isRecord } from "./wire-json.js";
/**
 * Name of the PTC transport the selected executor reserves.
 *
 * Liveshare names it locally so its tool surface takes no runtime dependency on the tools package; the
 * suite pins this value against the registry's own reservation of the name.
 */
export const RUN_CODE_NAME = 'run_code';
/**
 * Read and validate one edit call's arguments.
 *
 * A bounded edit body replaces the deployment tool's execution, so it runs that tool's own argument
 * checks itself: the file must be named, and the replaced text must be non-empty and actually change.
 * @param args - Call arguments exactly as the runtime presents them.
 * @returns The validated arguments, or undefined when the call names no usable edit.
 */
export function sharedEditArguments(args) {
    const input = isRecord(args) ? args : {};
    const filePath = input.file_path;
    const oldString = input.old_string;
    const newString = input.new_string;
    if (typeof filePath !== 'string' || filePath === ''
        || typeof oldString !== 'string' || oldString === ''
        || typeof newString !== 'string' || oldString === newString) {
        return undefined;
    }
    return { filePath, oldString, newString, replaceAll: input.replace_all === true };
}
/**
 * Read a call whose only path argument is `file_path`.
 * @param args - Parsed call arguments.
 * @returns The call naming that file, or undefined when it names none.
 */
function filePathCall(args) {
    const path = args.file_path;
    if (typeof path !== 'string' || path === '')
        return undefined;
    return { paths: [path], rewrite: canonical => ({ ...args, file_path: canonical[0] }) };
}
/**
 * Read a search call whose optional `path` argument selects its root.
 * @param args - Parsed call arguments.
 * @returns The call, with no declared path when it searches the workspace default.
 */
function searchPathCall(args) {
    const path = args.path;
    if (path === undefined)
        return { paths: [], rewrite: canonical => ({ ...args, path: canonical[0] }) };
    if (typeof path !== 'string' || path === '')
        return undefined;
    return { paths: [path], rewrite: canonical => ({ ...args, path: canonical[0] }) };
}
/**
 * Read a delivery call whose `files` entries each name a path.
 * @param args - Parsed call arguments.
 * @returns The call naming every presented file, or undefined when any entry names none.
 */
function presentedFilesCall(args) {
    const files = args.files;
    if (!Array.isArray(files))
        return undefined;
    const entries = [];
    const paths = [];
    for (const file of files) {
        if (!isRecord(file))
            return undefined;
        const path = file.path;
        if (typeof path !== 'string' || path === '')
            return undefined;
        entries.push(file);
        paths.push(path);
    }
    return {
        paths,
        rewrite: canonical => ({
            ...args,
            files: entries.map((file, index) => ({ ...file, path: canonical[index] })),
        }),
    };
}
/**
 * Read a call the tool declares has no filesystem effect.
 * @param args - Parsed call arguments.
 * @returns The call, unchanged and naming no path.
 */
function noFileCall(args) {
    return { paths: [], rewrite: () => args };
}
/** Every tool the shared surface admits, in the order replacements are installed. */
export const SHARED_TOOL_PROFILES = [
    { name: 'read', tier: 'view', noFileEffect: false, defaultsToWorkspace: false, call: filePathCall },
    { name: 'read_image', tier: 'view', noFileEffect: false, defaultsToWorkspace: false, call: filePathCall },
    { name: 'glob', tier: 'view', noFileEffect: false, defaultsToWorkspace: true, call: searchPathCall },
    { name: 'grep', tier: 'view', noFileEffect: false, defaultsToWorkspace: true, call: searchPathCall },
    { name: 'present', tier: 'view', noFileEffect: false, defaultsToWorkspace: false, call: presentedFilesCall },
    { name: 'todo_write', tier: 'view', noFileEffect: true, defaultsToWorkspace: false, call: noFileCall },
    { name: 'skill', tier: 'view', noFileEffect: true, defaultsToWorkspace: false, call: noFileCall },
    { name: 'web_search', tier: 'view', noFileEffect: true, defaultsToWorkspace: false, call: noFileCall },
    { name: 'web_fetch', tier: 'view', noFileEffect: true, defaultsToWorkspace: false, call: noFileCall },
    // The PTC transport declares no path of its own: the program runs under the owner's standing file
    // policy, and every nested call is a separate execution this same guard and replacement set judge.
    { name: RUN_CODE_NAME, tier: 'view', noFileEffect: true, defaultsToWorkspace: false, call: noFileCall },
    { name: 'edit', tier: 'write', noFileEffect: false, defaultsToWorkspace: false, call: filePathCall },
    { name: 'write', tier: 'write', noFileEffect: false, defaultsToWorkspace: false, call: filePathCall },
];
/**
 * Look up one tool on the shared surface.
 * @param name - Tool name.
 * @returns Its profile, or undefined when the surface does not admit that name.
 */
export function sharedToolProfile(name) {
    return SHARED_TOOL_PROFILES.find(profile => profile.name === name);
}
/**
 * List the names the shared surface admits at one tier.
 * @param tier - Highest tier whose tools to list; `write` includes the `view` tools.
 * @returns Every admitted tool name, in table order.
 */
export function sharedToolNames(tier) {
    return SHARED_TOOL_PROFILES.filter(profile => profile.tier === 'view' || tier === 'write')
        .map(profile => profile.name);
}
/**
 * Describe one call for an enforcement guard.
 * @param name - Tool name.
 * @param args - Call arguments exactly as the runtime presents them.
 * @returns The paths the call names and whether the tool has no file effect; a name the surface does
 *   not admit, or arguments it cannot read, establish no path.
 */
export function describeSharedTool(name, args) {
    const profile = sharedToolProfile(name);
    if (profile === undefined)
        return { paths: undefined, noFileEffect: false };
    if (profile.noFileEffect)
        return { paths: [], noFileEffect: true };
    const call = isRecord(args) ? profile.call(args) : undefined;
    return call === undefined
        ? { paths: undefined, noFileEffect: false }
        : { paths: call.paths, noFileEffect: false };
}
/**
 * Supply the granted workspace as the search root of a call that omitted its path.
 *
 * A call that names no path still reads files, so a guard that checks only named paths would refuse it
 * for having nothing to check. The default is the Session's working directory, which the replacement
 * resolves against the granted root like any other path.
 * @param described - Paths an argument reader established.
 * @param name - Tool name.
 * @param workspace - Directory the tool searches when the call names none.
 * @returns The described paths, with the workspace substituted for a pathless default-root call.
 */
export function withDefaultSearchRoot(described, name, workspace) {
    const profile = sharedToolProfile(name);
    if (profile?.defaultsToWorkspace !== true || described.paths === undefined || described.paths.length > 0) {
        return described;
    }
    return { paths: [workspace], noFileEffect: false };
}
//# sourceMappingURL=shared-tools.js.map