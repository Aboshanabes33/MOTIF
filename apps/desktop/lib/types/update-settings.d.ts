/** Channel-specific default and failure policy over the shared shell settings document. */
import { DesktopSettingsFileError } from './settings-file.ts';
import type { DesktopUpdateChannel } from './update-channel.ts';
/** Invalid explicit channels suspend ordinary updates; only absence uses the package default. */
export type DesktopUpdateSettingsResult = {
    kind: 'ready';
    channel: DesktopUpdateChannel;
} | {
    kind: 'error';
    error: DesktopSettingsFileError;
};
/** No file watching; loading and explicit UI saves share shell storage and validation. */
export declare class DesktopUpdateSettings {
    private readonly packagedChannel;
    private readonly file;
    readonly path: string;
    /**
     * @param userData - Electron userData, independent of Host and DSH_HOME.
     * @param packagedChannel - Default selected by the installer build input.
     */
    constructor(userData: string, packagedChannel: DesktopUpdateChannel);
    /** @returns Startup channel or an error requiring suspension; never creates a missing file. */
    load(): Promise<DesktopUpdateSettingsResult>;
    /**
     * Save a selection while preserving other fields; never changes the runtime selection itself.
     * @param channel - Validated UI selection.
     * @returns After a confirmed write, including logged lock-release failures.
     * Uncertain writes reject without retry; diagnostics are appended to settings.json.save.jsonl.
     */
    save(channel: DesktopUpdateChannel): Promise<void>;
}
//# sourceMappingURL=update-settings.d.ts.map