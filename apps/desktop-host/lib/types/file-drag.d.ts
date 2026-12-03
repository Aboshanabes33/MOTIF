import type { Context } from '@deepseek-ai/cordis';
/** Private Host-to-main answer; never exposed to renderer JavaScript. */
export interface LocalDragResource {
    readonly path: string;
    readonly sha256: string;
    readonly size: number;
}
/**
 * Authorize an unmodified local file through the composed filesystem's actual read operations.
 * Relative paths resolve from the same workspace root the workspace file service uses for the Session.
 * @param ctx - booted Desktop Host.
 * @param address - Session-scoped resource reference.
 * @param cancellation - caller cancellation, combined with the read deadline.
 * @returns verified Host-local path and content identity, or null for nonlocal resources.
 */
export declare function localDragResource(ctx: Context, address: string, cancellation?: AbortSignal): Promise<LocalDragResource | null>;
//# sourceMappingURL=file-drag.d.ts.map