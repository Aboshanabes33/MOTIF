/** Model identity, capacity and input-type fields follow the model row's available width. */
import type { Locator, Page } from 'playwright';
/**
 * Verify expanded identity fields, capacity fields and input types across viewport and row-width boundaries.
 * @param page - page with an explicit viewport, restored even when an assertion fails.
 * @param editor - expanded model editor containing the first model's identity, capacity and input-type fields.
 * @returns after checking all widths and restoring the caller's size.
 */
export declare function assertModelInputLayout(page: Page, editor: Locator): Promise<void>;
//# sourceMappingURL=model-input-layout.d.ts.map