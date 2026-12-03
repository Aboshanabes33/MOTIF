/**
 * User-facing bundle titles for the packages that register Remote methods.
 *
 * A shipped optional feature is a bundle package whose patch rows mount one or more component
 * packages. The experimental-plugin page names the bundle; a Remote method names its component
 * package. Preferring the containing bundle's localized title keeps the share dialog and the plugin
 * page in agreement. A component no bundle mounts falls back to its own package title.
 * @module @deepseek-ai/dsh-experimental-liveshare/src/host/bundle-titles
 */
import { PROFILE_TEMPLATES } from '@deepseek-ai/dsh-official-bundles';
/**
 * Bundles whose rows are application plumbing, never separately installable features.
 *
 * A shipped profile template names the composition roots it selects, so the package that owns the
 * templates also owns this set; listing the names here would let a template change go unnoticed.
 */
const CORE_BUNDLES = new Set(Object.values(PROFILE_TEMPLATES).flatMap(template => template.bundles));
/**
 * Normalize one bundle title, which may be a literal string or a language map.
 * @param title - Bundle metadata title.
 * @returns Titles keyed by language, or undefined when absent.
 */
function normalizeTitle(title) {
    if (typeof title === 'string')
        return title === '' ? undefined : { en: title };
    if (typeof title !== 'object' || title === null)
        return undefined;
    const record = {};
    for (const [language, value] of Object.entries(title)) {
        if (typeof value === 'string' && value !== '')
            record[language.toLowerCase()] = value;
    }
    return Object.keys(record).length === 0 ? undefined : record;
}
/**
 * Index every bundle's row module names to the bundle title that introduces them.
 * @param bundles - Bundle catalog reported by the plugin manager.
 * @returns Component package name to the feature bundle that introduces it.
 */
export function bundleTitleMap(bundles) {
    const mapped = new Map();
    for (const bundle of bundles) {
        const name = bundle.name;
        if (name === undefined || name === '')
            continue;
        const core = CORE_BUNDLES.has(name);
        const titles = normalizeTitle(bundle.meta?.title);
        if (titles === undefined && !core)
            continue;
        const entry = {
            name,
            core,
            ...(titles === undefined ? {} : { titles }),
        };
        for (const row of bundle.rows ?? []) {
            if (row.moduleName !== undefined && row.moduleName !== '')
                mapped.set(row.moduleName, entry);
        }
    }
    return mapped;
}
/**
 * Read the bundle titles of the current profile.
 * @param manager - The plugin manager mounted by this Host.
 * @returns Component package name to bundle entry map, empty when the catalog cannot be read.
 */
export async function bundleTitlesOf(manager) {
    try {
        return bundleTitleMap(await manager.listBundles());
    }
    catch {
        // The share dialog still works with component-package titles; a missing bundle catalog is not
        // a reason to fail the share itself.
        return new Map();
    }
}
//# sourceMappingURL=bundle-titles.js.map