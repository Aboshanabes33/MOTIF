import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Native permission status and revocable application consent on the existing plugin page. */
import { useEffect, useState } from 'react';
import { Button, IconSettingsOutlineRegular, Modal, Toast } from '@deepseek-ai/dsh-client-ui-primitives';
import { assertNever } from '@deepseek-ai/dsh-util-values';
import css from './PermissionPanel.module.css';
function DefaultPresetSetting(props) {
    const preset = props.useCuaDefaultPreset(value => value);
    const changing = props.useCuaPermissions(value => value.changing);
    return _jsx(ConfigurationSetting, { kind: "default", status: preset.value !== undefined && preset.status === 'loading' ? 'ready' : preset.status, loading: preset.value === undefined && preset.status === 'loading', writable: preset.writable, t: props.t, busy: changing, save: props.setPtcDefault, configured: (preset.value?.selectedDefault ?? preset.value?.default) === 'ptc' });
}
function PersistentPtcSetting(props) {
    const runtime = props.useCuaPermissions(value => value.runtime);
    const changing = props.useCuaPermissions(value => value.changing);
    return _jsx(ConfigurationSetting, { kind: "persistent", loading: runtime.value === null && runtime.error === null, status: runtime.error !== null ? 'unavailable' : runtime.value !== null ? 'ready' : 'loading', writable: runtime.value?.writable === true, t: props.t, busy: changing || runtime.busy, save: props.setPersistentPtc, configured: runtime.value?.persistent === true });
}
function ConfigurationSetting({ kind, status, loading, writable, configured, save, t, busy }) {
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const submit = async () => {
        setSaving(true);
        setError(null);
        try {
            if (!await save())
                setError(t(`${kind}NotSaved`));
        }
        catch (error) {
            setError(t(`${kind}Failed`, { message: error instanceof Error ? error.message : String(error) }));
        }
        finally {
            setSaving(false);
        }
    };
    return _jsxs("div", { className: css.defaultSetting, role: "group", "aria-label": t(`${kind}Title`), children: [_jsxs("div", { className: css.permission, children: [_jsxs("div", { children: [_jsx("strong", { children: t(`${kind}Title`) }), _jsx("p", { children: t(`${kind}Body`) })] }), loading ? _jsx("span", { className: css.buttonPlaceholder, "aria-hidden": true })
                        : _jsx(Button, { size: "sm", className: css.permissionAction, "data-configured": configured || undefined, variant: configured ? 'outline' : 'primary', disabled: busy || saving || configured || !writable || status !== 'ready', onClick: () => { void submit(); }, children: t(configured ? `${kind}Set` : `${kind}Confirm`) })] }), !configured && (status === 'unavailable' ? _jsx("p", { className: css.error, role: "alert", children: t(`${kind}Unavailable`) })
                : status === 'ready' && !writable && _jsx("p", { className: css.error, role: "alert", children: t(`${kind}ReadOnly`) })), error !== null && _jsx("p", { className: css.error, role: "alert", children: error })] });
}
function Applications({ title, apps, icons, onAction, label, disabled }) {
    return _jsxs("section", { className: css.group, children: [_jsx("h4", { children: title }), _jsx("ul", { className: css.apps, children: apps.map(app => _jsxs("li", { children: [_jsxs("div", { className: css.application, title: app.executablePath, children: [app.executablePath !== undefined && icons?.[app.executablePath] !== undefined ? _jsx("img", { src: icons[app.executablePath], alt: "", width: 32, height: 32, draggable: false })
                                    : _jsx("span", { className: css.iconPlaceholder, "aria-hidden": true }), _jsx("strong", { children: app.name })] }), _jsx(Button, { size: "sm", variant: "outline", disabled: disabled, onClick: () => { onAction(app.id); }, children: label })] }, app.id)) })] });
}
function PermissionDescription({ application, permission, loading = false, t }) {
    if (application === undefined && !loading)
        return _jsx("p", { children: t(permission === 'accessibility' ? 'accessibilityUse' : 'screenRecordingUse') });
    const [before, after] = t(permission === 'accessibility' ? 'accessibilityPermission' : 'screenRecordingPermission').split('{application}');
    return _jsxs("p", { children: [before, _jsx("span", { className: css.applicationBadge, children: application === undefined ? _jsx("span", { className: css.appPlaceholder }) : _jsxs(_Fragment, { children: [application.icon !== undefined && _jsx("img", { src: application.icon, alt: "", width: 20, height: 20, draggable: false }), _jsx("span", { children: application.name })] }) }), after] });
}
function PermissionAction({ permission, granted, busy, request, openSettings, t }) {
    if (granted === false)
        return _jsx(Button, { size: "sm", variant: "primary", className: css.permissionAction, disabled: busy, onClick: () => { request(permission); }, children: t('request') });
    return _jsxs(Button, { size: "sm", variant: "outline", className: css.permissionAction, disabled: busy, title: t('settings'), onClick: () => { openSettings(permission); }, children: [t(granted === true ? 'granted' : 'unknown'), _jsx(IconSettingsOutlineRegular, { size: 14, "aria-hidden": "true" })] });
}
function UnknownStatus({ loading, t }) {
    return ['accessibility', 'screenRecording'].map((permission) => {
        const use = t(permission === 'accessibility' ? 'accessibilityUse' : 'screenRecordingUse');
        return _jsxs("div", { className: css.permission, role: "group", "aria-label": use, children: [loading ? _jsxs("div", { className: css.skeletonCopy, "aria-hidden": "true", children: [_jsx("strong", { children: t(permission) }), _jsx(PermissionDescription, { application: undefined, permission: permission, loading: true, t: t })] }) : _jsx("div", { children: _jsx("strong", { children: use }) }), loading ? _jsx("span", { className: css.buttonPlaceholder, "aria-hidden": true }) : _jsx("span", { children: t('unknown') })] }, permission);
    });
}
function WindowsStatus({ system, uncertain, t }) {
    const unlocked = system.sessionLocked === false;
    return _jsxs(_Fragment, { children: [_jsxs("div", { className: css.permission, role: "group", "aria-label": t('windowsDesktop'), children: [_jsxs("div", { children: [_jsx("strong", { children: t('windowsDesktop') }), _jsx("p", { children: t('windowsDesktopUse') })] }), _jsx("span", { children: uncertain || system.sessionLocked === null ? t('unknown') : t(unlocked ? 'available' : 'locked') })] }), _jsxs("div", { className: css.permission, role: "group", "aria-label": t('windowsCapture'), children: [_jsxs("div", { children: [_jsx("strong", { children: t('windowsCapture') }), _jsx("p", { children: t('screenRecordingUse') })] }), _jsx("span", { children: uncertain || system.sessionLocked === null ? t('unknown') : t(unlocked && system.captureAvailable ? 'available' : 'unavailable') })] })] });
}
function systemReady(system) {
    switch (system.platform) {
        case 'darwin': return system.accessibility && system.screenRecording;
        case 'windows': return system.sessionLocked === false && system.captureAvailable;
        /* v8 ignore next -- Native permission responses validate the closed platform union. */
        default: return assertNever(system);
    }
}
/** @param props Host observation and explicit user actions. @returns Permission controls without automatic system prompts. */
export function PermissionPanel(props) {
    const { t, refresh } = props;
    const state = props.useCuaPermissions(value => value);
    const observed = state.system.value;
    const windows = observed?.platform === 'windows' || (observed === null && state.windowsProvider.value === true);
    const apps = state.applications.value;
    const transitioning = state.changing;
    const busy = transitioning || state.system.busy;
    const appsBusy = transitioning || state.applications.busy;
    const loading = observed === null && state.system.error === null;
    const mac = observed?.platform === 'darwin' ? observed : null;
    const application = state.system.error !== null ? undefined : mac?.launchApplication;
    useEffect(() => {
        refresh();
        window.addEventListener('focus', refresh);
        return () => { window.removeEventListener('focus', refresh); };
    }, [refresh]);
    return _jsxs("div", { className: css.panels, "data-cua-settings": true, "aria-busy": transitioning || state.busy || loading, children: [_jsxs("section", { className: css.panel, "aria-label": t('title'), children: [_jsxs("div", { className: css.guidance, "data-cua-guidance": true, children: [_jsx("p", { children: t('previewNotice') }), windows && _jsxs(_Fragment, { children: [_jsx("p", { children: t('windowsHelperBuild', {
                                            directory: 'packages/experimental/cua-windows',
                                            x64: 'pnpm run build:native:x64', arm64: 'pnpm run build:native:arm64',
                                        }) }), _jsx("p", { children: t('windowsHelperPath', {
                                            patch: 'cordis.patch.yml', entry: 'cua-windows', config: 'config', path: 'helperPath', exe: 'dsh-cua-windows.exe',
                                        }) })] })] }), _jsx("h3", { children: t('title') }), _jsxs("div", { className: css.card, children: [_jsx(DefaultPresetSetting, { ...props }), _jsx(PersistentPtcSetting, { ...props }), observed === null && state.windowsProvider.error !== null && _jsx("p", { role: "alert", className: css.error, children: t('providerLookupFailed', { message: state.windowsProvider.error }) }), state.system.error !== null && _jsxs("div", { className: css.notice, role: "alert", children: [_jsx("span", { className: css.error, children: t('queryFailed', { message: state.system.error }) }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: refresh, children: t('retry') })] }), observed === null ? _jsx(UnknownStatus, { loading: loading, t: t })
                                : observed.platform === 'windows' ? _jsx(WindowsStatus, { system: observed, uncertain: state.system.error !== null, t: t })
                                    : ['accessibility', 'screenRecording'].map(permission => _jsxs("div", { className: css.permission, role: "group", "aria-label": t(permission), children: [_jsxs("div", { children: [_jsx("strong", { children: t(permission) }), _jsx(PermissionDescription, { application: application, permission: permission, t: t })] }), _jsx(PermissionAction, { permission: permission, granted: mac === null || state.system.error !== null ? null : mac[permission], busy: busy, request: props.request, openSettings: props.openSettings, t: t })] }, permission))] }), _jsx("p", { className: observed === null ? css.pendingHint : undefined, "aria-hidden": observed === null || undefined, children: observed?.platform === 'windows'
                            ? _jsxs(_Fragment, { children: [t('windowsInstructions'), " ", t(observed.elevated ? 'elevated' : 'standardPrivileges')] })
                            : t('permissionHint') })] }), _jsxs("section", { className: css.panel, "aria-label": t('applicationsTitle'), children: [_jsx("h3", { children: t('applicationsTitle') }), _jsxs("div", { className: css.card, children: [['applications', 'icons'].map(key => state[key].error !== null && _jsxs("div", { className: css.notice, role: "alert", children: [_jsx("span", { className: css.error, children: t(key === 'applications' ? 'applicationsFailed' : 'iconsFailed', { message: state[key].error }) }), _jsx(Button, { size: "sm", variant: "outline", disabled: transitioning || state[key].busy, onClick: refresh, children: t('retry') })] }, key)), apps === null ? _jsx("p", { className: css.emptyState, children: _jsx("span", { className: css.appsPlaceholder, "aria-hidden": true, children: t('noApps') }) }) : _jsxs(_Fragment, { children: [apps.allowedApps.length === 0 && apps.blockedApps.length === 0 && _jsx("p", { className: css.emptyState, children: t('noApps') }), apps.allowedApps.length > 0 && _jsx(Applications, { title: t('allowedApps'), apps: apps.allowedApps, icons: state.icons.value, onAction: props.revoke, label: t('revoke'), disabled: appsBusy || !apps.persistentAvailable }), apps.blockedApps.length > 0 && _jsx(Applications, { title: t('blockedApps'), apps: apps.blockedApps, icons: state.icons.value, onAction: props.retryApproval, label: t('retryApproval'), disabled: appsBusy })] })] })] })] });
}
/**
 * @param props Permission observation and activation navigation callbacks.
 * @returns Setup guidance when system permissions need attention.
 */
export function PermissionSetup({ t, refresh, useCuaPermissions, onDismiss, onOpenDetails }) {
    const state = useCuaPermissions(value => value.system);
    useEffect(() => { refresh(); }, [refresh]);
    const ready = state.value !== null && state.error === null
        && systemReady(state.value);
    useEffect(() => { if (ready && !state.busy)
        onDismiss(); }, [ready, state.busy, onDismiss]);
    return _jsx(Modal, { open: !ready && (state.value !== null || (!state.busy && state.error !== null)), title: t(state.value?.platform === 'windows' ? 'windowsSetupTitle' : 'setupTitle'), closeLabel: t('close'), onClose: onDismiss, footer: _jsxs(_Fragment, { children: [_jsx(Button, { variant: "ghost", onClick: onDismiss, children: t('later') }), _jsx(Button, { variant: "primary", "data-modal-autofocus": true, onClick: onOpenDetails, children: t('openSetup') })] }), children: _jsx("p", { children: t(state.error !== null ? 'setupQueryFailed' : state.value?.platform !== 'windows' ? 'setupBody'
                : state.value.sessionLocked === null ? 'windowsSessionUnknown'
                    : state.value.sessionLocked ? 'windowsSetupBody' : 'windowsCaptureUnavailable') }) });
}
/** @param props Shared operation outcome, independent of page lifetime. @returns The existing global toast presentation. */
export function PermissionToast(props) {
    const toast = props.useCuaPermissions(value => value.toast);
    if (!toast)
        return null;
    return _jsx(Toast, { text: toast.kind === 'failed' ? props.t('failed', { message: toast.message }) : props.t(toast.kind), ...toast.kind === 'revoked' ? { tone: 'success' } : {}, onDone: props.dismissToast }, toast.id);
}
//# sourceMappingURL=PermissionPanel.js.map