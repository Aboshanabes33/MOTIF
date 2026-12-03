import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { Checkbox, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './ShareDialog.module.css';
/**
 * The interface language this page renders in.
 * @returns A lowercase language tag, or `en` outside a document.
 */
function activeLanguage() {
    /* v8 ignore next -- split returns at least one element, so the tag itself always answers. */
    return (document.documentElement.lang || 'en').split('-')[0]?.toLowerCase() ?? 'en';
}
/**
 * Turn a package or namespace identifier into a readable fallback label.
 * @param value - Package name or namespace.
 * @returns Words with normal spacing and an initial capital.
 */
function humanize(value) {
    /* v8 ignore next -- split returns at least one element, so pop() always yields a segment. */
    const segment = value.split('/').pop() ?? value;
    const words = segment
        .replace(/^dsh-/, '')
        .replace(/^experimental-/, '')
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .replace(/[-_]+/g, ' ')
        .trim();
    const sentence = words.toLowerCase();
    return sentence === '' ? value : sentence.charAt(0).toUpperCase() + sentence.slice(1);
}
/**
 * The product name to show for one plugin group.
 *
 * A localized title from the package's locale files wins; English is the fallback. A missing or
 * package-shaped English title falls back to the package's last segment, then to the namespace.
 * @param group - Offered plugin.
 * @param language - Active interface language.
 * @returns The display name.
 */
export function pluginDisplayName(group, language) {
    const titles = group.titles;
    const localized = titles?.[language];
    if (localized !== undefined && localized !== '')
        return localized;
    const english = titles?.en;
    const packageSegment = group.package?.split('/').pop();
    const packageWords = packageSegment?.replace(/^(dsh|experimental)-/, '');
    if (english !== undefined && english !== '' && english !== packageSegment && english !== packageWords) {
        return english;
    }
    return humanize(packageSegment ?? group.plugin);
}
/**
 * The exposure one plugin has in a share's policies.
 * @param selection - Policies the share record names.
 * @param plugin - Plugin namespace to read.
 * @returns The exposure for that plugin.
 */
export function pluginExposure(selection, plugin) {
    const policy = selection.find(entry => entry.plugin === plugin);
    if (policy === undefined || policy.mode === 'none')
        return 'none';
    return policy.mode === 'all' ? 'all' : 'partial';
}
/**
 * The endpoints one policy effectively exposes for one offered plugin.
 * @param offered - Catalog the host currently offers.
 * @param policy - Policy to expand.
 * @returns The endpoints the policy names, or an empty list when the plugin is not offered.
 */
export function policyEndpoints(offered, policy) {
    const endpoints = offered.find(group => group.plugin === policy.plugin)?.endpoints ?? [];
    if (policy.mode === 'all')
        return endpoints;
    if (policy.mode === 'none')
        return [];
    return (policy.endpoints ?? []).filter(endpoint => endpoints.includes(endpoint));
}
/**
 * Whether one endpoint is exposed by a share's policies.
 * @param offered - Catalog the host currently offers.
 * @param selection - Policies the share record names.
 * @param plugin - Plugin namespace to read.
 * @param endpoint - Endpoint to test.
 * @returns True when the endpoint is exposed.
 */
export function endpointSelected(offered, selection, plugin, endpoint) {
    const policy = selection.find(entry => entry.plugin === plugin);
    return policy === undefined ? false : policyEndpoints(offered, policy).includes(endpoint);
}
/**
 * Replace one plugin's policy, keeping the other plugins in their current order.
 * @param selection - Current policies.
 * @param policy - Replacement policy.
 * @returns The new policies.
 */
function replacePolicy(selection, policy) {
    return [...selection.filter(entry => entry.plugin !== policy.plugin), policy];
}
/**
 * Set one plugin's exposure.
 * @param offered - Catalog the host currently offers.
 * @param selection - Current policies.
 * @param plugin - Plugin namespace to change.
 * @param exposure - Exposure to set.
 * @returns The new policies.
 */
export function setPluginExposure(offered, selection, plugin, exposure) {
    if (exposure === 'none')
        return selection.filter(policy => policy.plugin !== plugin);
    if (exposure === 'all')
        return replacePolicy(selection, { plugin, mode: 'all' });
    const existing = selection.find(policy => policy.plugin === plugin);
    const endpoints = existing === undefined ? [] : policyEndpoints(offered, existing);
    return replacePolicy(selection, { plugin, mode: 'selected', endpoints: [...endpoints].sort() });
}
/**
 * Select or clear one endpoint for a plugin.
 * @param offered - Catalog the host currently offers.
 * @param selection - Current policies.
 * @param plugin - Plugin namespace to change.
 * @param endpoint - Endpoint to change.
 * @param selected - Whether it should be exposed.
 * @returns The new policies.
 */
export function setEndpointSelected(offered, selection, plugin, endpoint, selected) {
    const offeredGroup = offered.find(group => group.plugin === plugin);
    if (offeredGroup === undefined || !offeredGroup.endpoints.includes(endpoint))
        return selection;
    const existing = selection.find(policy => policy.plugin === plugin);
    const endpoints = new Set(existing === undefined ? [] : policyEndpoints(offered, existing));
    if (selected)
        endpoints.add(endpoint);
    else
        endpoints.delete(endpoint);
    return replacePolicy(selection, { plugin, mode: 'selected', endpoints: [...endpoints].sort() });
}
/**
 * Narrow one policy list to what the host currently offers, dropping closed plugins.
 * @param offered - Catalog the host currently offers.
 * @param selection - Policies to write back.
 * @returns The policies the owner API accepts for this catalog.
 */
export function selectionForOffered(offered, selection) {
    return offered.flatMap((group) => {
        const policy = selection.find(entry => entry.plugin === group.plugin);
        if (policy === undefined || policy.mode === 'none')
            return [];
        if (policy.mode === 'all')
            return [{ plugin: group.plugin, mode: 'all' }];
        const endpoints = (policy.endpoints ?? []).filter(endpoint => group.endpoints.includes(endpoint)).sort();
        return endpoints.length === 0 ? [] : [{ plugin: group.plugin, mode: 'selected', endpoints }];
    });
}
/**
 * The endpoints one policy list exposes, as comparable keys.
 * @param offered - Catalog the host currently offers.
 * @param selection - Policies read from a share record.
 * @returns One key per exposed endpoint, sorted.
 */
export function selectionKeys(offered, selection) {
    const keys = [];
    for (const policy of selection) {
        for (const endpoint of policyEndpoints(offered, policy)) {
            keys.push(`${policy.plugin}\u0000${endpoint}`);
        }
    }
    return keys.sort();
}
/**
 * Whether two key lists name exactly the same endpoints.
 * @param left - One sorted key list.
 * @param right - The other sorted key list.
 * @returns True when both name the same endpoints once each.
 */
export function sameKeys(left, right) {
    return left.length === right.length && left.every((key, index) => key === right[index]);
}
/**
 * Render the global switch, a search field, and one row per installed plugin with its method
 * checkboxes for a partial selection. Only the custom switch shows the per-plugin list.
 * @param props - The live catalog, the current policies, and localized copy.
 * @returns The control, or nothing when no plugin offers a method.
 */
export function ShareCapabilitiesPicker({ offered, access, selection, disabled, controlId, onAccessChange, onChange, t, }) {
    const groups = offered.filter(group => group.endpoints.length > 0);
    if (groups.length === 0)
        return null;
    const language = activeLanguage();
    const globalOptions = [
        { value: 'none', label: t('dialog.capabilities.global.none') },
        { value: 'custom', label: t('dialog.capabilities.global.custom') },
        { value: 'all', label: t('dialog.capabilities.global.all') },
    ];
    const options = [
        { value: 'none', label: t('dialog.capabilities.tier.none') },
        { value: 'all', label: t('dialog.capabilities.tier.all') },
        { value: 'partial', label: t('dialog.capabilities.partial') },
    ];
    const pickAccess = (next) => {
        if (next !== 'custom')
            onChange([]);
        onAccessChange(next);
    };
    const pickPlugin = (plugin, next) => {
        const policies = setPluginExposure(offered, selection, plugin, next);
        onAccessChange(policies.length === 0 ? 'none' : 'custom');
        onChange(policies);
    };
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: css.row, children: [_jsx("span", { className: css.rowLabel, children: t('dialog.capabilities.global') }), _jsx(SegmentedControl, { id: controlId + '-global', label: t('dialog.capabilities.global'), value: access, disabled: disabled, options: globalOptions, onChange: pickAccess })] }), access === 'custom' ? (_jsx(_Fragment, { children: _jsx("div", { className: css.capabilityList, children: groups.map((group, index) => {
                        const exposure = pluginExposure(selection, group.plugin);
                        const name = pluginDisplayName(group, language);
                        return (_jsxs("div", { className: css.capabilityPlugin, children: [_jsxs("div", { className: css.row, children: [_jsx("span", { className: css.rowLabel, title: group.plugin, children: name }), _jsx(SegmentedControl, { id: `${controlId}-plugin-${String(index)}`, label: name, value: exposure, disabled: disabled, options: options, onChange: (next) => { pickPlugin(group.plugin, next); } })] }), exposure === 'partial' ? (_jsx("div", { className: css.methodList, children: group.endpoints.map((endpoint) => {
                                        const description = group.descriptions?.[endpoint];
                                        return (_jsxs("div", { className: css.methodItem, children: [_jsx(Checkbox, { label: endpoint.slice(endpoint.lastIndexOf('/') + 1), checked: endpointSelected(offered, selection, group.plugin, endpoint), disabled: disabled, onChange: (checked) => {
                                                        onChange(setEndpointSelected(offered, selection, group.plugin, endpoint, checked));
                                                    } }), _jsx("p", { className: css.methodDescription, title: description, children: description })] }, endpoint));
                                    }) })) : null] }, group.plugin));
                    }) }) })) : null] }));
}
//# sourceMappingURL=ShareCapabilitiesPicker.js.map