/** Safe user-facing classifications for shell update settings failures. */
import type { DesktopChannelChangeResult, DesktopChannelState } from '@deepseek-ai/dsh-client-ui-settings-general/types';
import { DesktopSettingsFileError } from './settings-file.ts';
import type { DesktopMessages } from './locale.ts';
/**
 * Classify an unreadable startup selection without exposing file contents.
 * @param error - Validated storage failure.
 * @returns The persistent reason updates are suspended.
 */
export declare function configurationFailure(error: DesktopSettingsFileError): NonNullable<DesktopChannelState['error']>;
/**
 * Reduce an operation failure to a short, trustworthy toast reason.
 * @param error - Failed save or channel transition.
 * @returns Safe detail for the initiating settings view.
 */
export declare function channelSaveFailure(error: unknown): Extract<DesktopChannelChangeResult, {
    kind: 'failed';
}>['reason'];
/**
 * Explain an actual suspension and its recovery action.
 * @param reason - Persistent updater configuration failure.
 * @param messages - Current desktop locale.
 * @returns Localized dialog message.
 */
export declare function configurationMessage(reason: NonNullable<DesktopChannelState['error']>, messages: DesktopMessages): string;
//# sourceMappingURL=update-configuration.d.ts.map