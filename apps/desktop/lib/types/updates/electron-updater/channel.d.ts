/** Channel policy applied after electron-updater's channel setter. */
import type { AppUpdater } from 'electron-updater';
/**
 * Select the operator-managed feed, accepting prereleases while preventing downgrades.
 * @param updater - Updater whose prior operations have settled.
 * @param channel - Selected distribution channel.
 */
export declare function selectUpdateChannel(updater: AppUpdater, channel: 'nightly' | 'stable'): void;
//# sourceMappingURL=channel.d.ts.map