import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The share dialog's create form: the session permission, fork switch, and lifetime, plus the one
 * create action that publishes the Session through the host.
 *
 * @module @deepseek-ai/dsh-experimental-liveshare/src/client/ShareCreateForm
 */
import { useId, useRef, useState } from 'react';
import { mayCreateShare } from "./owner-identity.js";
import { selectionForOffered } from "./ShareCapabilitiesPicker.js";
import { SharePermissionFields } from "./SharePermissionFields.js";
import { readSessionMode } from "./viewer-capabilities.js";
import css from './ShareDialog.module.css';
/**
 * Own the create form's values and the one create action.
 * @param options - Owner share management, the Session, the checks, and the adoption hooks.
 * @returns The form's values, ids, and create action.
 */
export function useShareCreateForm({ shares, sessionId, sessionTitle, connectivity, permission, ownerIdentity, offered, testConnectivity, testPermission, onError, onCreated, identityStateLine, t, }) {
    const [busy, setBusy] = useState(false);
    /** Global switch over installed plugin methods; closed until the owner opens it. */
    const [pluginAccess, setPluginAccess] = useState('none');
    /** Plugin endpoints the new share exposes; closed until the owner selects one. */
    const [capabilities, setCapabilities] = useState([]);
    /** Tier the share this dialog creates carries; the narrowest one until the owner widens it. */
    const [sessionMode, setSessionMode] = useState('view');
    /** The share's own fork switch, independent of the tier; off until the owner turns it on. */
    const [allowsFork, setAllowsFork] = useState(false);
    /** What the Host reported about that opt-in, so a Host that cannot store it is stated, never assumed. */
    const [modeOutcome, setModeOutcome] = useState();
    const creating = useRef(false);
    /** Base ids for the segmented controls whose selection the owner edits in this dialog. */
    const sessionModeControlId = useId();
    const capabilityControlId = useId();
    const create = async () => {
        if (creating.current)
            return;
        /* v8 ignore next 4 -- the create control is disabled in every state this check refuses. */
        if (!mayCreateShare(ownerIdentity)) {
            onError(identityStateLine());
            return;
        }
        creating.current = true;
        try {
            setBusy(true);
            onError('');
            // The flow is ordered and each step is confirmed here rather than trusted from an earlier
            // click: an address that does not answer cannot be verified, and a registration the Relay will
            // refuse cannot be created.
            if (connectivity !== 'ok' && !(await testConnectivity()))
                return;
            if (permission !== 'ok' && permission !== 'warn' && !(await testPermission()))
                return;
            const created = await shares.create({
                sessionId,
                sessionTitle,
                // The tier and the fork switch travel with the share they belong to, and the tier travels even
                // at the narrowest one: a Host that cannot store the field states so in its answer rather than
                // dropping it, and the page never assumes more than the Host reported.
                sessionMode,
                allowsFork,
            });
            // A Host whose share state another running process holds refuses the write; that is the owner's
            // to act on in the process holding it, not an unreachable share service.
            if (!created.ok) {
                onError(created.error.code === 'liveshareShares/owner-state-held'
                    ? t('dialog.ownerStateHeld')
                    : t('dialog.hostUnavailable'));
                return;
            }
            const data = created.value;
            // The Host's own record is the only statement of what it stored. Its answer carries the stored
            // tier, read through this build's vocabulary, so a Host that still names the withdrawn
            // `fork-readonly` tier is read as the view tier it now is rather than as a mismatch.
            const reported = readSessionMode(data.sessionMode);
            setModeOutcome(reported === sessionMode ? 'granted' : 'notGranted');
            // Plugin endpoints are a second host write with their own validation; a failure leaves the
            // created share usable and names the endpoint save the owner can retry in Share permissions.
            const selected = selectionForOffered(offered, capabilities);
            /* v8 ignore start -- the create dialog has no offered plugin in product fixtures; edit tests cover this write. */
            if (offered.length > 0 && pluginAccess !== 'none') {
                try {
                    const endpoints = await shares.setCapabilities({
                        shareId: data.shareId,
                        viewerPluginAccess: pluginAccess,
                        viewerPlugins: selected,
                    });
                    if (!endpoints.ok)
                        onError(t('dialog.capabilities.createFailed'));
                }
                catch {
                    // The share exists; only the endpoint write failed, so its link still reaches the owner.
                    onError(t('dialog.capabilities.createFailed'));
                }
            }
            /* v8 ignore stop */
            await onCreated(data, { reportedMode: reported, requestedMode: sessionMode, allowsFork });
        }
        catch {
            onError(t('dialog.hostUnavailable'));
        }
        finally {
            creating.current = false;
            setBusy(false);
        }
    };
    return {
        busy,
        sessionMode,
        allowsFork,
        pluginAccess,
        capabilities,
        offered,
        modeOutcome,
        sessionModeControlId,
        capabilityControlId,
        setSessionMode,
        setAllowsFork,
        setPluginAccess,
        setCapabilities,
        create,
        isCreating: () => creating.current,
    };
}
/**
 * Render the create form's session permission, fork switch, and lifetime fields.
 * @param props - The form state and localized copy.
 * @returns The fields shown while no share exists yet.
 */
export function ShareCreateForm({ form, disabled = false, t }) {
    const { busy, sessionMode, allowsFork, pluginAccess, capabilities, offered, sessionModeControlId, capabilityControlId, } = form;
    const unavailable = disabled || busy;
    return (_jsxs("div", { className: css.permissions, children: [_jsx(SharePermissionFields, { sessionMode: sessionMode, allowsFork: allowsFork, offered: offered, pluginAccess: pluginAccess, capabilities: capabilities, disabled: unavailable, sessionModeControlId: sessionModeControlId, capabilityControlId: capabilityControlId, onSessionMode: (mode) => { form.setSessionMode(mode); }, onAllowsFork: (value) => { form.setAllowsFork(value); }, 
                /* v8 ignore next 2 -- the create form's plugin controls match the edit panel's covered controls. */
                onPluginAccess: (next) => { form.setPluginAccess(next); }, 
                /* v8 ignore next -- the same control is covered by the edit panel. */
                onCapabilities: (next) => { form.setCapabilities(next); }, t: t }), _jsxs("div", { className: css.row, children: [_jsx("span", { className: css.rowLabel, children: t('dialog.expiry') }), _jsx("span", { className: css.description, children: t('dialog.expiry.never') })] })] }));
}
//# sourceMappingURL=ShareCreateForm.js.map