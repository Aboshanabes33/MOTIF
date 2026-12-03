import { Service } from '@deepseek-ai/cordis';
import { SubagentError } from '@deepseek-ai/dsh-subagent';
import z from '@deepseek-ai/schemastery';
// Retains the released Session event declaration in emitted declarations.
import "./model-selection-state.js";
import { AllowedModelRouteSchema, assertAllowedModelRoutes, } from "./model-selection.js";
/** Host settings owner whose current value authorizes explicit child routes in every Session. */
export class SubagentModelSelectionConfig extends Service {
    config;
    static Config = z.object({
        enabled: z.boolean().default(false).volatile(),
        allowedModels: z.array(AllowedModelRouteSchema).default([]).volatile(),
    });
    constructor(ctx, config) {
        super(ctx, 'subagentModelSelection');
        this.config = config;
    }
    /**
     * Read the routes the setting currently authorizes. Each call samples the
     * live setting, so an edit applies to the next delegation in every Session.
     * @returns a detached route list, or undefined when the setting is disabled.
     * @throws {SubagentError} `INVALID_MODEL_SELECTION_SETTINGS` when the enabled setting has no route,
     *   or its routes are malformed or repeated. Disabled settings do not read or validate routes.
     */
    allowedRoutes() {
        if (!this.config.enabled.get())
            return undefined;
        const allowedModels = this.config.allowedModels.get();
        assertAllowedModelRoutes(allowedModels);
        if (allowedModels.length === 0) {
            throw new SubagentError('enabled subagent model selection requires at least one allowed model', 'INVALID_MODEL_SELECTION_SETTINGS');
        }
        return allowedModels.map(route => ({ ...route }));
    }
}
export const name = 'subagent-model-selection-settings';
export default SubagentModelSelectionConfig;
//# sourceMappingURL=model-selection-settings.js.map