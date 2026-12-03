import { SyncedConfigEntry } from '@deepseek-ai/dsh-client-modules/src/client/synced-config.ts';
/**
 * Build the object a plugin activation receives as its `apply` config, holding fixed values.
 * @param values - JSON values of the plugin's top-level volatile fields.
 * @returns the activation's read-only Config object.
 */
export function syncedConfig(values) {
    return new SyncedConfigEntry(values).activate();
}
//# sourceMappingURL=synced-config.js.map