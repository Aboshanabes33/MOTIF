/** Bounded Host failure details sent to the Desktop crash reporter. */
/** Maximum characters carried by one fatal diagnostic, including its truncation notice. */
export declare const MAX_FATAL_DIAGNOSTIC_CHARS: number;
/**
 * Render the original error and explicitly selected startup metadata.
 * Selected metadata excludes configuration values and arbitrary startup logger arguments.
 * @param error - Failure received by the Host entry point.
 * @returns Bounded text with an explicit notice when the report is shortened.
 */
export declare function formatFatalDiagnostic(error: unknown): string;
//# sourceMappingURL=fatal-diagnostic.d.ts.map