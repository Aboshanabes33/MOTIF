/**
 * Transactional Brand setup: the folder and its Workspace registration
 * succeed together or the folder this operation created is rolled back.
 * A rollback only ever removes what this operation created - never a
 * pre-existing folder - and a registration that reached the registry is
 * unregistered again.
 *
 * @module @deepseek-ai/dsh-motif-core/create-brand-workspace
 */
import type { MotifBrandCreateRequest, MotifBrandCreateResult } from './types.ts';
/** The registry half of Workspace setup, as the Brand flow needs it. */
export interface BrandWorkspaceRegistry {
    /** Register one existing directory as a Workspace. */
    create(path: string): Promise<{
        id: string;
        setTitle(title: string): Promise<void>;
    }>;
    /** Remove one registration while retaining files; `false` when unknown. */
    delete(id: string): Promise<boolean>;
}
/**
 * Create a Brand folder and register it as a Workspace, transactionally.
 *
 * When registration or titling fails, the registration (when one happened)
 * is removed again and the newly created folder is rolled back. The folder
 * is kept - and the error says where - when anything about it no longer
 * matches what this operation wrote.
 * @param root - directory holding every Brand folder.
 * @param request - validated form payload.
 * @param registry - Workspace registration seam.
 * @returns the saved Brand and its Workspace id.
 * @throws {MotifBrandError} with an accurate outcome when setup fails.
 */
export declare function createBrandWithWorkspace(root: string, request: MotifBrandCreateRequest, registry: BrandWorkspaceRegistry): Promise<MotifBrandCreateResult>;
//# sourceMappingURL=create-brand-workspace.d.ts.map