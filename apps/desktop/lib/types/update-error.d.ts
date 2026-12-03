/** Localized update preparation failures with separately displayed diagnostics. */
import type { DesktopUpdatePreparationFailureKind, DesktopUpdateState } from './ipc.ts';
/** Only explicitly safe main-process facts may be exposed as technical details. */
export declare class DesktopUpdatePreparationError extends Error {
    readonly kind: DesktopUpdatePreparationFailureKind;
    readonly technicalDetails?: string | undefined;
    /**
     * @param kind - Stable preparation cause shared by native and Web presentations.
     * @param message - Locale-owned recovery guidance.
     * @param technicalDetails - Main-owned facts, excluding raw subprocess output and credentials.
     */
    constructor(kind: DesktopUpdatePreparationFailureKind, message: string, technicalDetails?: string | undefined);
}
/**
 * Preserve current download diagnostics; never infer a cause from an older cleanup failure.
 * @param error - Rejected updater download or filesystem error.
 * @returns Structured filesystem cause when supplied by the failing operation.
 */
export declare function downloadFailureDetails(error: unknown): Pick<DesktopUpdateState, 'downloadFailure' | 'technicalDetails'>;
//# sourceMappingURL=update-error.d.ts.map