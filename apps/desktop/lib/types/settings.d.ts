/** Startup policy for optional Electron shell preferences, independent of the Host. */
import { type DesktopUpdatePreferences } from './settings-file.ts';
/** Resolved popup preference; channel failures do not disable a valid popup preference. */
export interface DesktopSettings {
    readonly updates: Pick<DesktopUpdatePreferences, 'allowTestAuthPopupWindow'>;
}
/**
 * Initialize the shared document explicitly at startup, then resolve the popup preference.
 * @param userData - Electron userData, independent of DSH_HOME.
 * @returns Validated popup preference, or false with a diagnostic on failure; changes require restart.
 */
export declare function readDesktopSettings(userData: string): Promise<DesktopSettings>;
//# sourceMappingURL=settings.d.ts.map