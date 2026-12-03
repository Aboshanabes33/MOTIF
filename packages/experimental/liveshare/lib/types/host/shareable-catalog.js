/**
 * Installed-plugin Remote methods a share may offer its viewers.
 *
 * The catalog is read from the Host's live local Typert registry: every method the current
 * composition registers belongs to a namespace, and namespaces that belong to DSH core services or
 * LiveShare itself are excluded. The owner still chooses which of the remaining methods one share
 * exposes; the catalog only states the offer, and never distinguishes read from write.
 *
 * Each group also carries the registering package and that package's localized plugin titles, so the
 * share dialog can show a product name instead of a wire namespace.
 * @module @deepseek-ai/dsh-experimental-liveshare/src/host/shareable-catalog
 */
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
/**
 * Namespaces whose methods never enter the share catalog.
 *
 * These are DSH core services, Session/Workspace plumbing, the plugin manager, and LiveShare's own
 * management Remote. A method that is not listed stays governed by the existing share roles.
 */
export const EXCLUDED_SHARE_NAMESPACES = new Set([
    'session', 'workspace', 'workspaceFiles', 'terminal', 'settings', 'credentials', 'account',
    'job', 'goals', 'schedule', 'subagents', 'userQuestions', 'messageFeedback', 'llm',
    'pluginManager', 'pluginMarket', 'pluginRegistryProbe', 'directoryPicker', 'fileUploads',
    'skills', 'toolResults', 'remoteAccess', 'sessionFeedback', 'sessionReferenceResolver',
    'agentPresets', 'liveshareShares',
]);
/** Languages the owner-facing dialog can display. */
const TITLE_LANGUAGES = ['en', 'zh', 'ja', 'es', 'fr', 'de', 'ru', 'pt'];
const require = createRequire(import.meta.url);
/**
 * Find one package directory by looking for its manifest under the resolver's search paths.
 *
 * The package entry itself may not exist on the source plane, so this looks only for the manifest
 * beside the package name rather than resolving the entry module.
 * @param packageName - Package that registered the namespace.
 * @param searchPaths - Directories the package may live under; defaults to Node's resolution paths.
 * @returns The package directory, or undefined when this Host cannot find its manifest.
 */
export function packageRoot(packageName, searchPaths = require.resolve.paths(packageName) ?? []) {
    for (const searchPath of searchPaths) {
        const directory = join(searchPath, packageName);
        const manifestPath = join(directory, 'package.json');
        if (!existsSync(manifestPath))
            continue;
        let name;
        try {
            name = JSON.parse(readFileSync(manifestPath, 'utf8')).name;
        }
        catch (_unreadableManifest) {
            // A candidate whose manifest cannot be read is not this package; keep searching.
        }
        if (name === packageName)
            return directory;
    }
    return undefined;
}
/**
 * Read a package's localized plugin titles.
 * @param root - Package directory.
 * @returns Titles keyed by language, or undefined when the package ships no title.
 */
export function readTitles(root) {
    const titles = {};
    for (const language of TITLE_LANGUAGES) {
        const path = join(root, 'locale', `${language}.json`);
        if (!existsSync(path))
            continue;
        let title;
        try {
            title = JSON.parse(readFileSync(path, 'utf8')).meta?.title;
        }
        catch (_unreadableLocale) {
            // One unreadable locale file does not hide the package's other names.
        }
        if (typeof title === 'string' && title !== '')
            titles[language] = title;
    }
    return Object.keys(titles).length === 0 ? undefined : titles;
}
/**
 * Read one package's display metadata.
 * @param packageName - Package that registered the namespace.
 * @returns The package name and titles this Host could read.
 */
export function readPluginMetadata(packageName) {
    const root = packageRoot(packageName);
    const titles = root === undefined ? undefined : readTitles(root);
    return {
        package: packageName,
        ...(titles === undefined ? {} : { titles }),
    };
}
/**
 * Build the catalog from the live local Typert registry.
 * @param local - The Host's local Typert registry, when the composition mounts Typert.
 * @param readMetadata - Package metadata reader; defaults to reading the installed package.
 * @returns One group per included namespace, sorted by namespace and then endpoint.
 */
export function shareableViewerCatalog(local, readMetadata = readPluginMetadata) {
    if (local === undefined)
        return [];
    const byPlugin = new Map();
    for (const descriptor of local.list()) {
        const namespace = descriptor.namespace;
        if (namespace === '' || descriptor.method === '' || EXCLUDED_SHARE_NAMESPACES.has(namespace))
            continue;
        const separator = descriptor.id.indexOf('#');
        const packageName = separator > 0 ? descriptor.id.slice(0, separator) : undefined;
        const metadata = packageName === undefined ? {} : readMetadata(packageName);
        if (metadata.core === true)
            continue;
        const groupKey = metadata.bundle ?? namespace;
        let group = byPlugin.get(groupKey);
        if (group === undefined) {
            group = { ...metadata, endpoints: new Set(), descriptions: new Map() };
            byPlugin.set(groupKey, group);
        }
        const endpoint = `${namespace}/${descriptor.method}`;
        group.endpoints.add(endpoint);
        if (descriptor.description !== undefined && descriptor.description !== '') {
            group.descriptions.set(endpoint, descriptor.description);
        }
    }
    return [...byPlugin]
        .map(([plugin, group]) => ({
        plugin,
        ...(group.package === undefined ? {} : { package: group.package }),
        ...(group.titles === undefined ? {} : { titles: group.titles }),
        endpoints: [...group.endpoints].sort(),
        /* v8 ignore start -- catalog fixtures carry no descriptions; the client title tests cover the field. */
        ...(group.descriptions.size === 0
            ? {}
            : { descriptions: Object.fromEntries([...group.descriptions].sort(([left], [right]) => left.localeCompare(right))) }),
        /* v8 ignore stop */
    }))
        .sort((left, right) => left.plugin.localeCompare(right.plugin));
}
//# sourceMappingURL=shareable-catalog.js.map