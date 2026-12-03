import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The account surfaces the Plugins page shows for registered connector accounts: a bundle's section with the
 * confirmation a button asks for, the title tag, the activation prompt, and the notice. Each is the slot entry that reads
 * this browser's state and calls the Host through the injected callbacks.
 */
import { useEffect, useRef, useState } from 'react';
import { Button, IconWarningOutlineRegular, Modal, StateDot, Tag, Toast } from '@deepseek-ai/dsh-client-ui-primitives';
import { assertNever } from '@deepseek-ai/dsh-util-values';
import css from './ConnectorAccount.module.css';
import { openAuthorizationPage } from "./state.js";
const TONE = {
    checking: 'ongoing', connecting: 'ongoing', connected: 'done', disconnected: 'idle', unavailable: 'warning',
};
const BADGE_TONE = {
    checking: 'outline', connecting: 'info', connected: 'success', disconnected: 'outline', unavailable: 'warning',
};
/**
 * Run a button's command against the Host: start and cancel call the face's callbacks, and open shows the
 * operation's authorization page again in this browser.
 * @param face - the Host callbacks and the browser state the commands read and report to.
 * @returns whether a call this surface made has not answered, whether the Host stream is delivering, and the runner of
 *   one account's command.
 */
function useAccountCommand(face) {
    const linked = face.useConnectorAccounts(state => state.linked);
    const [busy, setBusy] = useState(false);
    // A second click before the re-render still finds the first call pending.
    const pending = useRef(false);
    // `operation` resolves to whether the Host accepted the call.
    const call = (operation) => {
        if (pending.current)
            return;
        pending.current = true;
        setBusy(true);
        // The Host keeps the diagnostic; the page reports one retryable outcome.
        void operation()
            .then((accepted) => { if (!accepted)
            face.failed(); })
            .catch(() => { face.failed(); })
            .finally(() => { pending.current = false; setBusy(false); });
    };
    const run = (entry, command) => {
        const { key } = entry;
        switch (command.kind) {
            case 'start':
                call(async () => {
                    const started = await face.start(key, command.operation);
                    if (started.ok)
                        face.follow(key, started.value);
                    return started.ok;
                });
                return;
            case 'cancel': {
                const operation = entry.operation;
                if (operation !== undefined)
                    call(async () => (await face.cancel(key, operation.id)).ok);
                return;
            }
            case 'open':
                openAuthorizationPage(entry.operation?.authorizationUrl);
                return;
            /* v8 ignore next -- closed command union */
            default: assertNever(command);
        }
    };
    return { busy, linked, run };
}
/** Ask before an action that changes the account outside DSH; the dialog closes before it confirms. */
function Confirm(props) {
    const { t, title, body, label, disabled, onClose, onConfirm } = props;
    return (_jsx(Modal, { open: true, title: title, closeLabel: t('close'), onClose: onClose, footer: _jsxs(_Fragment, { children: [_jsx(Button, { variant: "ghost", onClick: onClose, children: t('action.cancel') }), _jsx(Button, { variant: "primary", "data-modal-autofocus": true, disabled: disabled, onClick: () => { onClose(); onConfirm(); }, children: label })] }), children: _jsx("p", { children: body }) }));
}
/**
 * The `plugins.bundle.config` entry: the account section on its bundle's page.
 * @param props - the bundle's face and the translator.
 * @returns the title, status line, buttons, detail, notes, failure, hint, and the confirmation a button asked for, or
 *   null before the Host lists the account.
 */
export function ConnectorAccountSectionEntry(props) {
    const { useConnectorAccounts, account, resolveText, t } = props;
    const entry = useConnectorAccounts(state => state.accounts.get(account));
    const { busy, linked, run } = useAccountCommand(props);
    const disabled = busy || !linked;
    const [confirming, setConfirming] = useState();
    if (entry === undefined)
        return null;
    const { display } = entry;
    const button = (item) => {
        const label = resolveText(item.label);
        const onClick = item.confirm === undefined ? () => { run(entry, item.command); } : () => { setConfirming(item); };
        return _jsx(Button, { variant: item.variant ?? 'outline', size: "sm", disabled: disabled, onClick: onClick, children: label }, label);
    };
    const details = display.failure?.details ?? [];
    const confirm = confirming?.confirm;
    return (_jsxs("div", { className: css.section, "data-connector-account": display.phase, "data-connector-account-key": entry.key, children: [_jsx("h4", { className: css.title, children: resolveText(entry.copy.title) }), _jsxs("div", { className: css.status, children: [_jsx(StateDot, { state: TONE[display.phase] }), _jsx("span", { className: css.label, children: resolveText(display.status) }), _jsx("div", { className: css.actions, children: display.buttons.map(button) })] }), display.detail === undefined ? null : _jsx("p", { className: css.detail, children: resolveText(display.detail) }), display.notes.map((note) => {
                const text = resolveText(note.text);
                return (_jsxs("div", { className: css.status, children: [_jsx("span", { className: css.detail, children: text }), note.button === undefined ? null : _jsx("div", { className: css.actions, children: button(note.button) })] }, text));
            }), display.failure === undefined ? null : (_jsxs("p", { className: css.failure, role: "alert", children: [resolveText(display.failure.text), details.length === 0 ? null : _jsxs(_Fragment, { children: [" ", t('failure.details', { details: details.join(' · ') })] })] })), _jsx("p", { className: css.hint, children: resolveText(entry.copy.hint) }), confirming === undefined || confirm === undefined ? null : (_jsx(Confirm, { t: t, title: resolveText(confirm.title), body: resolveText(confirm.body), label: resolveText(confirm.label), disabled: disabled, onClose: () => { setConfirming(undefined); }, onConfirm: () => { run(entry, confirming.command); } }))] }));
}
function accountOf(state, packageName) {
    for (const entry of state.accounts.values())
        if (entry.packageName === packageName)
            return entry;
    return undefined;
}
/**
 * The `plugins.detail.badge` entry shared by every bundle that owns an account.
 * @param props - the open detail page's subject and the face.
 * @returns the display's tag on the page of an enabled bundle that owns an account, or of one of its rows, or null.
 */
export function ConnectorAccountBadgeEntry(props) {
    const { useConnectorAccounts, resolveText, subject } = props;
    const packageName = subject.kind === 'item' || !subject.pkg.enabled ? undefined : subject.pkg.name;
    const entry = useConnectorAccounts(state => packageName === undefined ? undefined : accountOf(state, packageName));
    const badge = entry?.display.badge;
    return entry === undefined || badge === undefined ? null : _jsx(Tag, { tone: BADGE_TONE[entry.display.phase], children: resolveText(badge) });
}
/**
 * The `plugins.bundle.activation` entry: guidance after the user switches a bundle on while its account is not
 * connected. Connect opens the bundle page and starts the display's `connect` command.
 * @param props - activation callbacks, the bundle's face, and the translator.
 * @returns a prompt shown while disconnected, or null before the Host lists the account. It waits while the account is
 *   checking or connecting, which may still end disconnected, and dismisses itself once the account is connected or
 *   unavailable.
 */
export function ConnectorAccountActivationEntry(props) {
    const { useConnectorAccounts, account, resolveText, onDismiss, onOpenDetails, t } = props;
    const entry = useConnectorAccounts(state => state.accounts.get(account));
    const { linked, run } = useAccountCommand(props);
    const phase = entry?.display.phase;
    useEffect(() => {
        if (phase === 'connected' || phase === 'unavailable')
            onDismiss();
    }, [phase, onDismiss]);
    if (entry === undefined)
        return null;
    const { activation } = entry.copy;
    const { connect } = entry.display;
    const onConnect = () => {
        onOpenDetails();
        if (connect !== undefined)
            run(entry, connect);
    };
    return (_jsx(Modal, { open: phase === 'disconnected', title: resolveText(activation.title), closeLabel: t('close'), onClose: onDismiss, footer: _jsxs(_Fragment, { children: [_jsx(Button, { variant: "ghost", onClick: onDismiss, children: t('activation.later') }), _jsx(Button, { variant: "primary", "data-modal-autofocus": true, disabled: !linked, onClick: onConnect, children: resolveText(activation.connect) })] }), children: _jsx("p", { children: resolveText(activation.body) }) }));
}
/**
 * The `shell.overlay` entry: account outcomes reported outside the Plugins panel's lifetime.
 * @param props - the face and the translator.
 * @returns the toast for the latest notice, or null.
 */
export function ConnectorAccountToastEntry({ useConnectorAccounts, resolveText, dismissNotice, t }) {
    const notice = useConnectorAccounts(state => state.notice);
    if (notice === undefined)
        return null;
    return notice.kind === 'action-failed'
        ? _jsx(Toast, { text: t('notice.action-failed'), icon: _jsx(IconWarningOutlineRegular, {}), onDone: dismissNotice }, notice.seq)
        : _jsx(Toast, { text: resolveText(notice.text), tone: "success", onDone: dismissNotice }, notice.seq);
}
//# sourceMappingURL=components.js.map