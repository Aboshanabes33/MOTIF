import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Session-header action that opens the Liveshare owner-side share dialog. */
import { useEffect, useState } from 'react';
import { IconShareOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives';
import { LiveshareManageSharesDialog } from "./ManageSharesDialog.js";
import { openManagedSession, rememberManagedShare, takeManagedShare } from "./share-navigation.js";
import { LiveshareShareDialog } from "./ShareDialog.js";
import css from './ShareAction.module.css';
/**
 * Render the Session Header Share action and its dialog for a local owner.
 * @param props - Session runtime plus localized copy.
 * @returns the header action and optional dialog.
 */
export function LiveshareShareAction({ sessionId, useSessions, shares, t }) {
    const [view, setView] = useState('closed');
    const [managedShare, setManagedShare] = useState();
    const [defaultRelay, setDefaultRelay] = useState('');
    const sessionTitle = useSessions(state => state.byId[sessionId]?.displayTitle) ?? sessionId;
    useEffect(() => {
        if (takeManagedShare(sessionId))
            setView('share');
    }, [sessionId]);
    useEffect(() => {
        if (view === 'closed' || defaultRelay !== '')
            return;
        let cancelled = false;
        void shares.relay()
            .then((result) => {
            if (cancelled || !result.ok)
                return;
            // No saved address is a valid answer: the dialog opens with an empty field that says so.
            setDefaultRelay(result.value.effective ?? '');
        })
            .catch(() => { });
        return () => { cancelled = true; };
    }, [defaultRelay, view, shares]);
    return (_jsxs(_Fragment, { children: [_jsxs("button", { type: "button", className: css.trigger, "aria-label": t('header.action'), onClick: () => { setManagedShare(undefined); setView('share'); }, children: [_jsx("span", { children: t('header.action') }), _jsx(IconShareOutlineRegular, { size: 12 })] }), view === 'share' && (_jsx(LiveshareShareDialog, { sessionId: managedShare?.sessionId ?? sessionId, sessionTitle: managedShare?.sessionTitle ?? sessionTitle, defaultRelay: defaultRelay, shares: shares, onManage: () => { setView('manage'); }, onClose: () => { setManagedShare(undefined); setView('closed'); }, t: t })), view === 'manage' && (_jsx(LiveshareManageSharesDialog, { shares: shares, onOpenShare: (target, title) => {
                    const selected = { sessionId: target, sessionTitle: title };
                    if (target !== sessionId) {
                        rememberManagedShare(target);
                        openManagedSession(target);
                    }
                    setManagedShare(selected);
                    setView('share');
                }, onClose: () => { setView('closed'); }, t: t }))] }));
}
//# sourceMappingURL=ShareAction.js.map