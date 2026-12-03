import { DesktopSettingsFileError } from "./settings-file.js";
/**
 * Classify an unreadable startup selection without exposing file contents.
 * @param error - Validated storage failure.
 * @returns The persistent reason updates are suspended.
 */
export function configurationFailure(error) {
    const problem = error.problem;
    if (problem.kind !== 'invalid')
        return 'read';
    return problem.reason === 'field' && problem.field === 'channel' ? 'channel' : 'format';
}
/**
 * Reduce an operation failure to a short, trustworthy toast reason.
 * @param error - Failed save or channel transition.
 * @returns Safe detail for the initiating settings view.
 */
export function channelSaveFailure(error) {
    if (!(error instanceof DesktopSettingsFileError))
        return 'apply';
    if (error.problem.kind === 'write' && error.problem.effect === 'unknown')
        return 'uncertain';
    if (error.problem.kind === 'invalid')
        return 'format';
    const cause = error.cause;
    if (cause instanceof Error && 'code' in cause && (cause.code === 'EACCES' || cause.code === 'EPERM'))
        return 'permission';
    return 'save';
}
/**
 * Explain an actual suspension and its recovery action.
 * @param reason - Persistent updater configuration failure.
 * @param messages - Current desktop locale.
 * @returns Localized dialog message.
 */
export function configurationMessage(reason, messages) {
    const key = {
        read: 'updateConfigurationRead',
        format: 'updateConfigurationFormat',
        channel: 'updateConfigurationChannel',
        cleanup: 'updateConfigurationCleanup',
    };
    return messages[key[reason]];
}
//# sourceMappingURL=update-configuration.js.map