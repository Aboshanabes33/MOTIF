import { createCuaApi } from "./api.js";
/**
 * Connect the object API without owning an evaluator or its lifetime.
 * @param getTool - Resolves the current execution's tools.cua binding on every operation; do not capture a completed execution's binding.
 * @returns Application and window objects using the current tool binding. Rejections propagate without retries.
 */
export function connectCua(getTool) {
    return createCuaApi(operation => getTool()(operation));
}
//# sourceMappingURL=bridge.js.map