import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Liveshare owner-side share dialog. */
import { useEffect, useState } from 'react';
import { Button, IconCloseOutlineRegular, IconQuestionOutlineRegular, Input, Modal, Tooltip, writeClipboard, } from '@deepseek-ai/dsh-client-ui-primitives';
import { mayCreateShare } from "./owner-identity.js";
import { useOwnerIdentityLogin } from "./owner-identity-login.js";
import { ShareEditPanel, useShareEdit } from "./ShareEditPanel.js";
import { ShareCreateForm, useShareCreateForm } from "./ShareCreateForm.js";
import { useShareRelayAddress } from "./share-relay-address.js";
import css from './ShareDialog.module.css';
/**
 * Create one read-only Liveshare share and show its link.
 * @param props - Session identity, relay default, close callback, and copy.
 * @returns the share modal.
 */
export function LiveshareShareDialog({ sessionId, sessionTitle, defaultRelay, shares, onManage, onClose, t, }) {
    const [link, setLink] = useState('');
    const [error, setError] = useState('');
    const [copied, setCopied] = useState(false);
    const { draft: relayDraft, busy: relayBusy, error: relayError, reverify: relayReverify, effectiveRelay, named: relayNamed, connectivity, connectivityError, permission, permissionError, testing, draftUnsaved: relayDraftUnsaved, editDraft, setReverify: setRelayReverify, resetPermission, testConnectivity, testPermission, save: saveRelayAddress, } = useShareRelayAddress({ shares, sessionId, defaultRelay, t });
    const { status: ownerIdentity, login, busy: loginBusy, needsVerification, refresh: refreshIdentity, begin: beginLogin, name: identityName, stateLine: identityStateLine, tooltip: identityTooltip, line: loginLine, } = useOwnerIdentityLogin({
        shares,
        relay: effectiveRelay,
        t,
        onVerified: () => {
            setRelayReverify(false);
            resetPermission();
        },
    });
    const edit = useShareEdit({
        shares,
        sessionId,
        onLink: (next) => { setLink(current => current || next); },
        t,
    });
    /**
     * Save the address the owner typed and read the host's answer back.
     * @param relayUrl - Address to put in force.
     * @returns Nothing; the hook states the outcome.
     */
    const saveRelay = (relayUrl) => saveRelayAddress(relayUrl, {
        verified: ownerIdentity.state === 'verified',
        refresh: refreshIdentity,
    });
    /**
     * Adopt the record the host answered a create with.
     *
     * The host's own record is the only statement of what it stored; until its read answers, the create
     * form's own values are what the fields show.
     * @param data - The share the host created.
     * @param info - The session permission it stored and the fork switch the request carried.
     */
    const onCreated = async (data, info) => {
        setLink(data.link);
        await edit.adoptCreated(data, info.reportedMode, info.allowsFork);
    };
    const createForm = useShareCreateForm({
        shares, sessionId, sessionTitle, connectivity, permission, ownerIdentity, offered: edit.offered,
        testConnectivity, testPermission, onError: setError, onCreated, identityStateLine, t,
    });
    const { busy, modeOutcome, create, isCreating } = createForm;
    const copy = async () => {
        const ok = await writeClipboard(link);
        setCopied(ok);
        setError(ok ? '' : t('dialog.copyFailed'));
    };
    /**
     * Close the dialog, warning once when the owner has picks that were never saved.
     *
     * A second close after the warning discards them: the warning states that before it happens.
     */
    const requestClose = () => {
        if (isCreating())
            return;
        /* v8 ignore start -- the edit panel's dirty close is covered through its own surface. */
        if (edit.dirty && !edit.discardWarned) {
            edit.warnDiscard();
            return;
        }
        /* v8 ignore stop */
        onClose();
    };
    /** Whether this dialog may configure and create the share: a verified owner is the only prerequisite. */
    const canConfigure = () => mayCreateShare(ownerIdentity);
    /**
     * The sign-in attempt whose phase the status line states instead of the flow's own line.
     *
     * A finished attempt leaves the line to the Host's own answer; an address that is not in force
     * outranks the attempt, because signing in cannot start there.
     * @returns The attempt to state, or undefined when the flow's own line stands.
     */
    const activeLogin = () => login === undefined || login.phase === 'verified' || !relayNamed || relayDraftUnsaved() ? undefined : login;
    /**
     * The one status line the dialog states right now.
     *
     * It belongs to the first thing the owner must settle: the address, the address connection, the
     * sign-in attempt, the account state, then the publish permission. Every sentence a Host produced is
     * printed unchanged; the fallbacks state that the Host reported nothing rather than naming a cause
     * this page cannot see.
     * @returns Copy for the state the dialog is in.
     */
    const statusLine = () => {
        const attempt = activeLogin();
        if (attempt !== undefined)
            return loginLine(attempt.phase, attempt.failure);
        if (!relayNamed || relayDraftUnsaved()) {
            return relayDraftUnsaved() ? t('dialog.relayUnsavedHint') : t('dialog.addressHint');
        }
        if (relayReverify)
            return t('dialog.relayReverify');
        if (connectivity === 'testing')
            return t('dialog.connectivityChecking');
        if (connectivity === 'unreachable')
            return connectivityError;
        if (connectivity !== 'ok')
            return t('dialog.connectivityChecking');
        if (!canConfigure())
            return identityStateLine();
        if (permission === 'checking')
            return t('dialog.permissionChecking');
        if (permission === 'blocked' || permission === 'warn')
            return permissionError;
        if (permission === 'ok')
            return t('dialog.permissionOk');
        return t('dialog.permissionPending');
    };
    /** Visual state of that line: a settled success, a warning, or a failure the owner must act on. */
    const statusClass = () => {
        const attempt = activeLogin();
        if (attempt !== undefined)
            return attempt.phase === 'failed' ? css.testWarn : css.description;
        if (!relayNamed || relayDraftUnsaved() || relayReverify)
            return relayReverify ? css.testWarn : css.description;
        if (connectivity === 'unreachable')
            return css.testFail;
        if (connectivity !== 'ok')
            return css.description;
        if (!canConfigure())
            return css.testWarn;
        if (permission === 'blocked')
            return css.testFail;
        if (permission === 'warn')
            return css.testWarn;
        if (permission === 'ok')
            return css.testOk;
        return css.description;
    };
    /** Whether a started sign-in attempt failed, which is the only status announced as an alert. */
    const statusAlerts = () => activeLogin()?.phase === 'failed';
    /**
     * Why the create action is unavailable, in the words of the state that blocks it.
     * @returns The reason for the disabled control, or undefined while it may run.
     */
    const createBlockedReason = () => {
        if (!relayNamed || relayDraftUnsaved())
            return t('dialog.addressHint');
        if (connectivity === 'unreachable')
            return connectivityError;
        if (!canConfigure())
            return identityStateLine();
        if (permission === 'blocked')
            return permissionError;
        return undefined;
    };
    /** Whether the sign-in action may run: the address it would sign in at must be saved and answering. */
    const mayVerify = () => relayNamed && !relayDraftUnsaved() && connectivity === 'ok';
    // The permission check follows sign-in: once the Host reports a verified identity for an address
    // that answers, this host asks whether the Relay accepts its credential there without another click.
    useEffect(() => {
        if (connectivity !== 'ok' || ownerIdentity.state !== 'verified' || permission !== 'idle')
            return;
        void testPermission();
    }, [connectivity, ownerIdentity.state, permission]);
    return (_jsx(_Fragment, { children: _jsx(Modal, { open: true, headless: true, onClose: requestClose, title: t('dialog.title'), className: css.modal, children: _jsxs("div", { className: css.panel, children: [_jsxs("header", { className: css.panelHeader, children: [_jsxs("div", { className: css.panelTitleBlock, children: [_jsx("h2", { className: css.panelTitle, children: t('dialog.title') }), _jsx("span", { className: css.sessionTitle, title: sessionTitle, children: sessionTitle })] }), _jsx(Tooltip, { label: t('dialog.help'), side: "bottom", children: _jsx("button", { type: "button", className: css.iconAction, "aria-label": t('dialog.help'), children: _jsx(IconQuestionOutlineRegular, { size: 14 }) }) }), _jsx("span", { className: css.headerGap }), onManage === undefined ? null : (_jsx("button", { type: "button", className: css.textAction, disabled: busy, onClick: onManage, children: t('dialog.manage') })), _jsx("button", { type: "button", className: css.iconAction, "aria-label": t(link === '' ? 'dialog.cancel' : 'dialog.done'), onClick: requestClose, children: _jsx(IconCloseOutlineRegular, { size: 14 }) })] }), _jsxs("div", { className: css.body, children: [_jsxs("div", { className: css.field, children: [_jsx("span", { className: css.label, children: t('dialog.relay') }), _jsx("div", { className: css.linkRow, children: _jsx(Input, { className: css.relayInput, value: relayDraft, disabled: relayBusy, "aria-label": t('dialog.relay'), title: relayDraft, placeholder: t('dialog.relayUnset'), onChange: (event) => { editDraft(event.target.value); }, onBlur: () => {
                                                if (relayDraft.trim() !== '' && (!relayNamed || relayDraftUnsaved()))
                                                    void saveRelay(relayDraft);
                                            }, onKeyDown: (event) => {
                                                if (event.key === 'Enter') {
                                                    event.preventDefault();
                                                    void saveRelay(relayDraft);
                                                }
                                            } }) }), relayDraftUnsaved() ? _jsx("span", { className: css.hint, children: t('dialog.relayUnsavedHint') }) : null, relayError === '' ? null : _jsx("span", { className: css.testFail, role: "alert", children: relayError })] }), link === '' ? null : (_jsxs("div", { className: css.field, children: [_jsx("span", { className: css.label, children: t('dialog.shareLink') }), _jsxs("div", { className: css.linkRow, children: [_jsx(Input, { className: css.relayInput, value: link, readOnly: true, "aria-label": t('dialog.shareLink'), onFocus: (event) => { event.target.select(); } }), _jsx(Button, { variant: "outline", onClick: () => { void copy(); }, children: t(copied ? 'dialog.copied' : 'dialog.copy') })] }), _jsx("span", { className: css.hint, children: t('dialog.linkHelp') })] })), _jsx("div", { className: css.accountRow, children: ownerIdentity.state === 'verified' ? (_jsxs(_Fragment, { children: [ownerIdentity.avatarUrl !== undefined
                                            && _jsx("img", { className: css.identityAvatar, src: ownerIdentity.avatarUrl, alt: "" }), _jsx("span", { className: css.identityName, title: identityTooltip(), children: identityName() }), _jsx("span", { className: css.headerGap }), _jsx("button", { type: "button", className: css.textAction, disabled: busy || loginBusy || !mayVerify(), title: mayVerify() ? undefined : t('dialog.identity.verifyBlocked'), onClick: beginLogin, children: t('dialog.identity.reverify') })] })) : (_jsx(_Fragment, { children: needsVerification ? (_jsx(Button, { variant: "primary", size: "sm", disabled: busy || loginBusy || !mayVerify(), title: mayVerify() ? undefined : t('dialog.identity.verifyBlocked'), onClick: beginLogin, children: t('dialog.identity.verify') })) : ownerIdentity.state === 'unknown' ? (_jsx(Button, { variant: "ghost", size: "sm", disabled: busy || !mayVerify(), title: mayVerify() ? undefined : t('dialog.identity.verifyBlocked'), onClick: () => { refreshIdentity(); }, children: t('dialog.identity.retry') })) : null })) }), _jsx("span", { className: statusClass(), role: statusAlerts() ? 'alert' : 'status', children: statusLine() }), link === '' ? _jsx(ShareCreateForm, { form: createForm, disabled: !canConfigure(), t: t }) : null, _jsx(ShareEditPanel, { visible: link !== '', edit: edit, t: t }), modeOutcome === 'notGranted' ? _jsx("p", { className: css.testWarn, children: t('dialog.sessionMode.notGranted') }) : null, error === '' ? null : _jsx("div", { className: css.error, role: "alert", children: error })] }), _jsx("footer", { className: css.panelFooter, children: link === ''
                            ? _jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", disabled: busy, onClick: onClose, children: t('dialog.cancel') }), _jsx(Button, { variant: "primary", disabled: busy || testing || !relayNamed || relayDraftUnsaved() || connectivity === 'unreachable'
                                            || permission === 'blocked' || !mayCreateShare(ownerIdentity), title: createBlockedReason(), onClick: () => { void create(); }, children: busy ? t('dialog.creating') : testing ? t('dialog.testing') : t('dialog.create') })] })
                            : _jsxs(_Fragment, { children: [edit.dirty ? (_jsx("span", { className: edit.discardWarned ? css.testWarn : css.hint, children: t(edit.discardWarned ? 'dialog.permissions.discard' : 'dialog.permissions.unsaved') })) : null, _jsx("span", { className: css.headerGap }), _jsx(Button, { variant: "outline", onClick: requestClose, children: t('dialog.done') }), _jsx(Button, { variant: "primary", disabled: !edit.dirty || edit.saveBusy || edit.editableShare === undefined, onClick: () => { void edit.savePermissions(); }, children: t(edit.saveBusy ? 'dialog.permissions.saving' : 'dialog.permissions.save') })] }) })] }) }) }));
}
//# sourceMappingURL=ShareDialog.js.map