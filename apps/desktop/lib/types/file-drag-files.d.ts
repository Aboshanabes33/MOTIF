import { type DragFileName, type FileDragHandle } from '@deepseek-ai/dsh-util-file-drag';
/** Borrowed files are never deleted; temporary exports retain cleanup ownership until removal succeeds. */
export declare class DragFiles {
    private readonly temporaryDirectory;
    private readonly files;
    private readonly pending;
    private readonly releasing;
    private stagedBytes;
    private disposed;
    /** @param temporaryDirectory - OS directory for private temporary exports. */
    constructor(temporaryDirectory: string);
    /** @param bytes - complete file bytes. @param naming - desired export name. @returns an opaque preparation handle. */
    prepare(bytes: Uint8Array, naming: DragFileName): Promise<FileDragHandle>;
    private write;
    /**
     * Register an authorized source without owning its content.
     * @param path - verified local source.
     * @returns borrowed handle.
     */
    borrow(path: string): FileDragHandle;
    /** @param handle - preparation identity. @param retain - whether the OS accepted this file. @returns path only while ready and owned. */
    take(handle: unknown, retain?: boolean): string | undefined;
    /** Release unused preparations immediately; used exports have a bounded read grace period. @param handle - preparation identity. */
    release(handle: unknown): Promise<void>;
    private remove;
    /** Stop preparation, await every write/release, and retry all tracked removals before reporting failure. */
    dispose(): Promise<void>;
}
//# sourceMappingURL=file-drag-files.d.ts.map