/** Filesystem operation on a retired target; not evidence that a future download will fail. */
export interface UpdateCleanupFailure {
    readonly operation: 'list' | 'remove';
    readonly path: string;
    readonly error: unknown;
}
/**
 * Flush one cleanup warning to disk; diagnostic failure falls back to stderr without reviving a target.
 * @param directory - Shell-owned log directory, outside the update cache.
 * @param failure - Failed cleanup operation; no update URL or settings contents.
 */
export declare function recordUpdateCleanupFailure(directory: string, failure: UpdateCleanupFailure): void;
//# sourceMappingURL=update-cleanup-log.d.ts.map