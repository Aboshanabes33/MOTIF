/**
 * Choice lists the share dialog's create form and stored-share edit panel both present.
 *
 * @module @deepseek-ai/dsh-experimental-liveshare/src/client/share-options
 */
import { SESSION_MODES } from "./viewer-capabilities.js";
/**
 * The two session modes, in the order the host stores and reports them.
 * @param t - Localized copy.
 * @returns One option per session mode.
 */
export function sessionModeOptions(t) {
    return SESSION_MODES.map(mode => ({
        value: mode,
        label: t(`dialog.sessionMode.${mode}`),
    }));
}
//# sourceMappingURL=share-options.js.map