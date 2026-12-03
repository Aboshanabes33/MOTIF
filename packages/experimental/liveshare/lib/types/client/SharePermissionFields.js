import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { SegmentedControl, Switch } from '@deepseek-ai/dsh-client-ui-primitives';
import { ShareCapabilitiesPicker } from "./ShareCapabilitiesPicker.js";
import { sessionModeOptions } from "./share-options.js";
import css from './ShareDialog.module.css';
/**
 * Render the fields both creating and editing a share present.
 * @param props - Values, callbacks, control ids, and localized copy.
 * @returns The shared permission rows.
 */
export function SharePermissionFields({ sessionMode, modeUnsupported = false, allowsFork, offered, pluginAccess, capabilities, disabled, sessionModeControlId, capabilityControlId, onSessionMode, onAllowsFork, onPluginAccess, onCapabilities, t, }) {
    return (_jsxs("div", { className: css.permissionSections, children: [_jsxs("div", { className: css.permissionBlock, children: [_jsxs("div", { className: css.row, children: [_jsx("span", { className: css.rowLabel, children: t('dialog.sessionMode') }), sessionMode === undefined ? (_jsx("span", { className: css.testWarn, children: t('dialog.permissions.modeUnsupported') })) : (_jsx(SegmentedControl, { id: sessionModeControlId, label: t('dialog.sessionMode'), value: sessionMode, disabled: disabled, options: sessionModeOptions(t), onChange: onSessionMode }))] }), modeUnsupported || sessionMode === undefined ? null : (_jsx("p", { className: css.hint, children: t(`dialog.sessionMode.hint.${sessionMode}`) })), _jsx("p", { className: css.warning, role: "note", children: t('dialog.ptcSandboxWarning') })] }), _jsxs("div", { className: css.permissionBlock, children: [_jsxs("div", { className: css.row, children: [_jsx("span", { className: css.rowLabel, children: t('dialog.allowsFork') }), _jsx(Switch, { checked: allowsFork, disabled: disabled, label: t('dialog.allowsFork'), onChange: onAllowsFork })] }), _jsx("p", { className: css.hint, children: t('dialog.allowsForkHint') })] }), _jsx("div", { className: css.permissionBlock, children: offered.length === 0
                    ? _jsx("p", { className: css.hint, children: t('dialog.capabilities.empty') })
                    : (_jsx(ShareCapabilitiesPicker, { offered: offered, access: pluginAccess, selection: capabilities, disabled: disabled, controlId: capabilityControlId, onAccessChange: onPluginAccess, onChange: onCapabilities, t: t })) })] }));
}
//# sourceMappingURL=SharePermissionFields.js.map