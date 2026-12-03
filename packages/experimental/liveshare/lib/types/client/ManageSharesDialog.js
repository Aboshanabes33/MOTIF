import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Global owner-side list of shares; each row opens that Session's share dialog. */
import { useEffect, useState } from 'react';
import { Button, Modal, RiskConfirmation } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './ShareDialog.module.css';
/**
 * List every share and open the one whose Session the owner wants to manage.
 * @param props - Owner shares, navigation callback, close callback, and copy.
 * @returns The manager modal.
 */
export function LiveshareManageSharesDialog({ shares, onOpenShare, onClose, t }) {
    const [shareList, setShareList] = useState([]);
    const [loaded, setLoaded] = useState(false);
    const [error, setError] = useState('');
    /** The share whose stop the owner is confirming; undefined while no confirmation is open. */
    const [stopTarget, setStopTarget] = useState();
    const [stopAcknowledged, setStopAcknowledged] = useState(false);
    const [stopping, setStopping] = useState(false);
    useEffect(() => {
        let cancelled = false;
        void shares.list()
            .then((listed) => {
            if (cancelled)
                return;
            if (!listed.ok)
                throw new Error('shares unavailable');
            setShareList(listed.value.shares);
            setLoaded(true);
        })
            .catch(() => {
            if (!cancelled)
                setError(t('manage.unavailable'));
        });
        return () => { cancelled = true; };
    }, [shares, t]);
    const stopShare = async () => {
        const target = stopTarget;
        /* v8 ignore next -- the confirmation is only rendered while a share is selected */
        if (target === undefined)
            return;
        setStopping(true);
        setError('');
        try {
            const stopped = await shares.stop({ shareId: target.shareId });
            // A Host whose share state another running process holds refuses the write; the share stays
            // listed, and the owner acts on it in the process holding the state.
            if (!stopped.ok) {
                setError(stopped.error.code === 'liveshareShares/owner-state-held'
                    ? t('dialog.ownerStateHeld')
                    : t('dialog.stopFailed'));
                return;
            }
            setShareList(current => current.filter(share => share.shareId !== target.shareId));
            setStopTarget(undefined);
            setStopAcknowledged(false);
        }
        catch {
            setError(t('dialog.stopFailed'));
        }
        finally {
            setStopping(false);
        }
    };
    return (_jsxs(Modal, { open: true, onClose: onClose, title: t('manage.title'), closeLabel: t('manage.done'), className: css.modal, footer: _jsx(Button, { variant: "primary", onClick: onClose, children: t('manage.done') }), children: [_jsxs("div", { className: css.form, children: [_jsx("p", { className: css.description, children: t('manage.description') }), !loaded && error === '' ? _jsx("p", { className: css.noRequests, children: t('manage.loading') }) : null, loaded && shareList.length === 0 ? _jsx("p", { className: css.noRequests, children: t('manage.empty') }) : null, shareList.length === 0 ? null : (_jsx("ul", { className: css.outgoingList, children: shareList.map((share) => {
                            const primary = share.sessionIds?.[0] ?? share.sessionId ?? '';
                            const open = primary === '' || onOpenShare === undefined
                                ? undefined
                                : () => { onOpenShare(primary, share.sessionTitle); };
                            return (_jsx("li", { className: css.outgoingItem, children: _jsxs("div", { className: css.managerRow, children: [_jsx("strong", { title: share.sessionTitle, children: share.sessionTitle }), _jsx("span", { className: share.online ? css.online : css.offline, children: t(share.online ? 'dialog.share.online' : 'dialog.share.offline') }), _jsxs("div", { className: css.managerActions, children: [_jsx(Button, { variant: "outline", size: "sm", disabled: open === undefined, onClick: open, children: t('manage.open') }), _jsx(Button, { variant: "ghost", size: "sm", onClick: () => { setStopTarget(share); setStopAcknowledged(false); }, children: t('manage.cancelShare') })] })] }) }, share.shareId));
                        }) })), error === '' ? null : _jsx("div", { className: css.error, role: "alert", children: error })] }), _jsx(RiskConfirmation, { open: stopTarget !== undefined, title: t('manage.stop.title'), description: t('manage.stop.description'), acknowledgeLabel: t('manage.stop.acknowledge'), cancelLabel: t('dialog.cancel'), closeLabel: t('manage.done'), confirmLabel: t('dialog.stop'), acknowledged: stopAcknowledged, disabled: stopping, onAcknowledgedChange: setStopAcknowledged, onCancel: () => { setStopAcknowledged(false); setStopTarget(undefined); }, onConfirm: () => { void stopShare(); } })] }));
}
//# sourceMappingURL=ManageSharesDialog.js.map