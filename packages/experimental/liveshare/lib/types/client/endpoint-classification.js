import { VIEWER_ENDPOINT_CLASSES } from "../endpoint-classification.js";
/**
 * The classification with every production Remote endpoint proven present.
 *
 * `satisfies` keeps the table's literal classes; a missing endpoint is a compile error here rather than
 * a runtime refusal that silently hides a reader surface.
 */
export const COMPLETE_VIEWER_ENDPOINT_CLASSES = VIEWER_ENDPOINT_CLASSES;
//# sourceMappingURL=endpoint-classification.js.map