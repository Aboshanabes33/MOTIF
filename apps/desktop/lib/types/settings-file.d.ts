import { z } from 'zod';
declare const preferencesSchema: z.ZodObject<{
    allowTestAuthPopupWindow: z.ZodBoolean;
    channel: z.ZodEnum<{
        nightly: "nightly";
        stable: "stable";
    }>;
}, z.core.$strip>;
declare const documentSchema: z.ZodObject<{
    updates: z.ZodOptional<z.ZodObject<{}, z.core.$loose>>;
}, z.core.$loose>;
/** Known field values before consumers supply defaults for absent fields. */
export type DesktopUpdatePreferences = z.infer<typeof preferencesSchema>;
/** Unknown root and updates fields survive a read-modify-write operation. */
export type DesktopSettingsDocument = z.infer<typeof documentSchema>;
/** Handling-relevant failure details; validation failures never include document contents. */
export type DesktopSettingsProblem = {
    kind: 'read';
} | {
    kind: 'invalid';
    reason: 'json' | 'structure';
} | {
    kind: 'invalid';
    reason: 'field';
    field: keyof DesktopUpdatePreferences;
} | {
    kind: 'write';
    operation: 'initialize' | 'save';
    effect: 'unchanged' | 'unknown' | 'written';
};
/** A storage or validation failure; business consumers decide fallback or suspension. */
export declare class DesktopSettingsFileError extends Error {
    readonly problem: DesktopSettingsProblem;
    readonly path: string;
    /**
     * @param problem - Stable failure classification and mutation outcome, when applicable.
     * @param path - Settings file location, never file contents.
     * @param options - Original filesystem error, when available.
     */
    constructor(problem: DesktopSettingsProblem, path: string, options?: ErrorOptions);
}
/** Absence permits a caller default; an invalid explicit field does not. */
export type DesktopSettingsField<T> = {
    kind: 'absent';
} | {
    kind: 'valid';
    value: T;
} | {
    kind: 'invalid';
    error: DesktopSettingsFileError;
};
/** File state and independent field results; a missing file is never implicitly created. */
export type DesktopSettingsRead = {
    kind: 'missing';
} | {
    kind: 'error';
    error: DesktopSettingsFileError;
} | {
    kind: 'ready';
    document: DesktopSettingsDocument;
    fields: {
        [K in keyof DesktopUpdatePreferences]: DesktopSettingsField<DesktopUpdatePreferences[K]>;
    };
};
/**
 * Validate a channel at the IPC boundary using the same schema as file loading.
 * @param value - Untrusted input.
 * @returns Whether the input is a supported channel.
 */
export declare function isDesktopUpdateChannel(value: unknown): value is DesktopUpdatePreferences['channel'];
/** File operations do not watch, cache, choose defaults or apply runtime preferences. */
export declare class DesktopSettingsFile {
    readonly path: string;
    /** @param userData - Electron userData, independent of Host and DSH_HOME. */
    constructor(userData: string);
    /** @returns Fresh file and field states; performs no creation or repair. */
    read(): Promise<DesktopSettingsRead>;
    private inspect;
    /**
     * Explicit startup initialization; existing files, including invalid ones, are never replaced.
     * @returns Current file state after exclusive creation if missing, or a structured failure.
     */
    initialize(): Promise<DesktopSettingsRead>;
    /**
     * Patch known fields under the shared writer lock, preserving unknown and unrelated invalid fields.
     * Malformed JSON/structure is rejected; a missing document starts empty. External editors must
     * not write concurrently. No runtime settings change here. Write errors distinguish unchanged,
     * uncertain write completion, and a committed write whose lock cleanup failed; no rollback is attempted.
     * @param updates - Typed fields to replace; omitted keys remain unchanged.
     * @returns After atomic replacement and lock release; otherwise throws DesktopSettingsFileError.
     */
    saveUpdates(updates: Partial<DesktopUpdatePreferences>): Promise<void>;
    private mutate;
}
export {};
//# sourceMappingURL=settings-file.d.ts.map