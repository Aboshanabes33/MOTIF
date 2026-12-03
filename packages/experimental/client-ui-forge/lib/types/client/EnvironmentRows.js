import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Environment section rows: the Session's checkout, its branch changes, and a lost panel stream. */
import { useEffect, useRef, useState } from 'react';
import { Button, IconBranchOutlineRegular, IconEllipsisOutlineRegular, IconFilesDiffOutlineRegular, IconWarningTriangleOutlineRegular, MarqueeText, Menu, StateDot, Tooltip, useHoverMarquee, } from '@deepseek-ai/dsh-client-ui-primitives';
import { checkoutLabel } from "./checkout.js";
import { ReasonButton } from "./ReasonButton.js";
import { openChangeRequestOf } from "./status.js";
import css from './Forge.module.css';
/**
 * Render the branch the Session works on and the kind of its directory. The
 * row and its More button open the shared directory menu on the checkout
 * root; a removed worktree offers Restore instead, and a failed inspection
 * shows a warning whose tooltip carries the failure. Tooltips show after
 * 500ms of hover, and a branch name the row clips crawls into view while the
 * pointer rests on the row. The row is mounted
 * whenever the panel shows, so it refreshes the Session's forge state when
 * the panel opens and when the window regains focus, which picks up changes
 * made outside the Session.
 * @param props - panel snapshot and Host facts hooks, refresh, restore, menu bindings, and copy.
 * @returns the row, or null before the first inspection and outside a Git checkout.
 */
export function CheckoutRow({ sessionId, usePanel, useHost, useContextMenu, renderFactorySlot, refreshIfStale, restore, t, }) {
    const state = usePanel(snapshot => snapshot.state);
    const home = useHost(facts => facts.home);
    const { getTriggerProps } = useContextMenu();
    const nameRef = useRef(null);
    const marquee = useHoverMarquee(nameRef);
    useEffect(() => {
        refreshIfStale();
        const onVisibility = () => { if (document.visibilityState === 'visible')
            refreshIfStale(); };
        window.addEventListener('focus', refreshIfStale);
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            window.removeEventListener('focus', refreshIfStale);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [refreshIfStale]);
    if (state === null)
        return null;
    const label = checkoutLabel(state, home, t);
    if (label === undefined) {
        if (state.checkout.state !== 'failed')
            return null;
        return (_jsxs("div", { className: css.envRow, "data-session-panel-row": "", "data-forge-checkout": "", "data-failed": "", children: [_jsxs("span", { "data-row-part": "body", children: [_jsx("span", { "data-row-part": "icon", "aria-hidden": "true", children: _jsx(IconWarningTriangleOutlineRegular, { size: 16 }) }), _jsx("span", { "data-row-part": "content", children: _jsx("span", { className: css.envName, children: t('checkout.failed') }) })] }), _jsx("span", { "data-row-part": "trailing", children: _jsx(ReasonButton, { reason: state.checkout.message, label: t('reason.show') }) })] }));
    }
    const target = { kind: 'directory', value: { sessionId, path: label.path } };
    const name = [label.detached ? t('checkout.detached') : undefined, label.name ?? undefined]
        .filter(part => part !== undefined).join(' · ');
    return (_jsxs("div", { ...getTriggerProps(target), className: css.envRow, "data-session-panel-row": "", "data-forge-checkout": "", "data-missing": label.missing ? '' : undefined, ...marquee, children: [_jsxs("span", { "data-row-part": "body", children: [_jsx("span", { "data-row-part": "icon", "aria-hidden": "true", children: label.missing ? _jsx(IconWarningTriangleOutlineRegular, { size: 16 }) : _jsx(IconBranchOutlineRegular, { size: 16 }) }), _jsx("span", { "data-row-part": "content", children: _jsx(Tooltip, { label: label.tooltip, side: "left", delayMs: 500, children: _jsx(MarqueeText, { ref: nameRef, className: css.envName, tabIndex: 0, children: name }) }) })] }), _jsxs("span", { "data-row-part": "trailing", children: [_jsx("span", { className: css.envNote, children: label.kind }), label.missing && (_jsx(Button, { size: "sm", variant: "outline", disabled: state.worktree.restoration !== null, icon: state.worktree.restoration === null ? undefined : _jsx(StateDot, { state: "ongoing", size: 14 }), onClick: restore, children: t('checkout.restore') }))] }), !label.missing && (_jsx("span", { "data-row-part": "menu", children: renderFactorySlot('contextMenu.button', {
                    target,
                    label: t(label.worktree ? 'checkout.worktreeActions' : 'checkout.projectActions'),
                }) }))] }));
}
/**
 * Say that the Session's panel stream ended, so the Git and change request
 * details may be out of date, whether or not it delivered a state first; Retry
 * opens the stream again. Assistive technology announces the row when it shows.
 * @param props - panel snapshot hook, reconnect action, and copy.
 * @returns the row, or null while the stream is open.
 */
export function ConnectionRow({ usePanel, reconnect, t }) {
    const disconnected = usePanel(snapshot => snapshot.disconnected);
    if (!disconnected)
        return null;
    return (_jsxs("div", { className: css.envRow, role: "status", "data-session-panel-row": "", "data-forge-connection": "", children: [_jsxs("span", { "data-row-part": "body", children: [_jsx("span", { "data-row-part": "icon", "aria-hidden": "true", children: _jsx(IconWarningTriangleOutlineRegular, { size: 16 }) }), _jsxs("span", { "data-row-part": "lines", children: [_jsx("span", { "data-row-part": "content", children: _jsx("span", { className: css.statusTitle, children: t('connection.title') }) }), _jsx("span", { "data-row-part": "detail", children: t('connection.detail') })] })] }), _jsx("span", { "data-row-part": "trailing", children: _jsx(Button, { size: "sm", variant: "outline", onClick: reconnect, children: t('retry') }) })] }));
}
/**
 * Render the size of the branch's changes; the row opens the local changes
 * view, and its menu offers the view and, without an open change request for
 * the branch, asking the Agent to create one. Opening the view closes the
 * panel's overlay.
 * @param props - panel snapshot hook, view and create actions, panel owner values, and copy.
 * @returns the row, or null while the branch changes no files.
 */
export function LocalChangesRow({ usePanel, dismissOverlay, viewLocalChanges, createChangeRequest, t, }) {
    const local = usePanel(snapshot => snapshot.state?.local ?? null);
    const creatable = usePanel(snapshot => snapshot.state !== null && snapshot.state.repository !== null
        && openChangeRequestOf(snapshot.state) === undefined);
    const [open, setOpen] = useState(false);
    if (local === null || local.files.length === 0)
        return null;
    let additions = 0;
    let deletions = 0;
    for (const file of local.files) {
        additions += file.additions;
        deletions += file.deletions;
    }
    const count = local.files.length;
    const view = () => {
        viewLocalChanges();
        dismissOverlay();
    };
    return (_jsxs("div", { className: css.envRow, "data-session-panel-row": "", "data-forge-local": "", children: [_jsxs("button", { type: "button", "data-row-part": "body", "aria-label": t('changes.local.viewAria', { count, added: additions, deleted: deletions }), onClick: view, children: [_jsx("span", { "data-row-part": "icon", "aria-hidden": "true", children: _jsx(IconFilesDiffOutlineRegular, { size: 16 }) }), _jsx("span", { "data-row-part": "content", children: t('changes.local.summary', { count }) })] }), _jsx("span", { "data-row-part": "trailing", children: _jsxs("span", { className: css.diff, children: [_jsx("span", { className: css.added, children: `+${String(additions)}` }), _jsx("span", { className: css.deleted, children: `−${String(deletions)}` })] }) }), _jsx("span", { "data-row-part": "menu", children: _jsx(Menu, { open: open, onClose: () => { setOpen(false); }, portal: true, align: "end", anchor: (_jsx("button", { type: "button", "aria-label": t('changes.local.actions'), "aria-haspopup": "menu", "aria-expanded": open, onClick: () => { setOpen(!open); }, children: _jsx(IconEllipsisOutlineRegular, {}) })), items: [
                        { id: 'view', label: t('change.viewChanges') },
                        ...creatable ? [{ id: 'create', label: t('changes.local.create') }] : [],
                    ], onSelect: (id) => {
                        setOpen(false);
                        if (id === 'create')
                            createChangeRequest();
                        else
                            view();
                    } }) })] }));
}
//# sourceMappingURL=EnvironmentRows.js.map