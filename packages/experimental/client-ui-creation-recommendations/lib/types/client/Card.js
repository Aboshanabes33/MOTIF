import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Body of a `create_personalized_page` card: location choice, creation progress, undo and restore. */
import { useCallback, useId, useState, useSyncExternalStore } from 'react';
import { z } from 'zod';
import { Button, IconChevronDownOutlineRegular, IconWarningTriangleOutlineRegular, Menu, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './Card.module.css';
const slotSchema = z.enum(['sidebar-right', 'page', 'sidebar-left']);
const detailsSchema = z.object({ slot: slotSchema, initialContent: z.string().optional() });
const dataSchema = z.object({
    slot: slotSchema, customLocation: z.string().optional(), bundleName: z.string().optional(),
    application: z.enum(['applied', 'restart-required', 'overridden', 'failed', 'cancelled']).optional(),
});
/** Phases with their own status copy. */
const PHASE_KEYS = [
    'dismissed', 'replaced', 'creating', 'installing', 'cancelled', 'installed', 'kept', 'removed', 'failed', 'interrupted', 'unconfirmed',
];
/** Refusal reasons with their own copy; any other reason reads as unavailable. */
const REASON_KEYS = [
    'unknown', 'access-denied', 'not-live-root', 'closing', 'unavailable', 'invalid-location', 'read-only', 'source-missing',
];
/** Application outcomes have their own copy; the phase copy of failed and cancelled describes creation instead. */
const APPLICATION_KEYS = {
    'restart-required': 'restart-required', overridden: 'overridden', failed: 'applicationFailed', cancelled: 'applicationCancelled',
};
function keyOf(keys, value) {
    return keys.find(key => key === value);
}
function LocationPicker({ value, disabled, onChange, t }) {
    const [open, setOpen] = useState(false);
    return _jsx(Menu, { open: open && !disabled, portal: true, autoFocus: true, compact: true, listClassName: css.locationMenu, selectedId: value, onClose: () => { setOpen(false); }, onSelect: (id) => { onChange(id); setOpen(false); }, items: ['sidebar-right', 'page', 'sidebar-left', 'custom'].map(id => ({
            id, label: _jsxs("span", { className: css.locationOption, children: [_jsx("span", { children: t(id) }), _jsx("span", { children: t(`${id}Hint`) })] }),
        })), anchor: _jsxs(Button, { variant: "outline", size: "sm", disabled: disabled, className: css.locationButton, "aria-label": `${t('location')}: ${t(value)}`, "aria-haspopup": "menu", "aria-expanded": open && !disabled, onClick: () => { setOpen(current => !current); }, children: [t(value), _jsx(IconChevronDownOutlineRegular, { size: 14 })] }) });
}
/**
 * Display creation, persistent installation, reversible removal and restoration below the frame's summary; a card whose
 * fields fail the page schema shows the frame's fallback.
 * @param props - card, state, actions, folded-text component and notice preference.
 * @returns the card body.
 */
export function PageCardBody({ proposal, decision, summary, fallback, Folded, act, infoDismissed, t }) {
    const details = detailsSchema.safeParse(proposal.details);
    const parsed = decision === undefined ? undefined : dataSchema.safeParse(decision.data);
    const data = parsed?.success === true ? parsed.data : undefined;
    const phase = decision === undefined ? undefined : keyOf(PHASE_KEYS, decision.phase);
    const [selected, setSelected] = useState();
    const [custom, setCustom] = useState();
    const [info, setInfo] = useState();
    const subscribe = useCallback((listener) => infoDismissed.subscribe(listener), [infoDismissed]);
    const noticeDismissed = useSyncExternalStore(subscribe, () => infoDismissed.getSnapshot());
    const infoId = useId();
    const customId = useId();
    const [pending, setPending] = useState();
    const [error, setError] = useState();
    if (!details.success)
        return fallback;
    const busy = pending !== undefined;
    const slot = selected !== undefined && selected !== 'custom' ? selected : data?.slot ?? details.data.slot;
    const location = selected ?? (data?.customLocation === undefined ? slot : 'custom');
    const customLocation = custom ?? data?.customLocation ?? '';
    const offer = decision === undefined || phase === 'cancelled' || phase === 'failed' || phase === 'interrupted' || phase === 'unconfirmed';
    const infoOpen = info ?? (offer && !noticeDismissed);
    const installed = phase === 'installed' || phase === 'kept';
    const run = async (verb) => {
        setPending(verb);
        setError(undefined);
        if (verb === 'create' || verb === 'dismiss') {
            infoDismissed.set(true);
            setInfo(false);
        }
        const placement = { slot, ...location === 'custom' ? { customLocation: customLocation.trim() } : {} };
        try {
            const result = await act(verb, verb === 'create' || verb === 'dismiss' ? placement : undefined);
            if (result === undefined)
                setError('transport');
            else if (result.status === 'refused' || result.status === 'unconfirmed')
                setError(keyOf(REASON_KEYS, result.reason) ?? 'unavailable');
        }
        catch {
            // A lost reply does not prove failure; replay supplies the durable decision.
            setError('transport');
        }
        finally {
            setPending(undefined);
        }
    };
    return _jsxs(_Fragment, { children: [_jsxs("header", { className: css.header, children: [_jsxs("span", { className: css.heading, children: [t('heading'), _jsx(Tooltip, { label: t('creationInfo'), side: "top", portal: true, disabled: infoOpen, children: _jsx(Button, { variant: "ghost", size: "sm", className: css.infoButton, "aria-label": t('creationInfo'), "aria-expanded": infoOpen, "aria-controls": infoId, onClick: () => {
                                        setInfo(!infoOpen);
                                        if (infoOpen)
                                            infoDismissed.set(true);
                                    }, children: _jsx(IconWarningTriangleOutlineRegular, { size: 14 }) }) })] }), phase !== undefined && _jsx("span", { role: "status", className: css.phase, "data-phase": phase, children: t(phase) })] }), infoOpen && _jsxs("div", { id: infoId, role: "note", className: css.info, children: [_jsx("p", { children: t('creationMethod') }), _jsx("p", { children: _jsx("strong", { children: t('creationCost') }) }), _jsx("p", { children: t('creationBackground') }), data?.bundleName !== undefined && _jsx("p", { children: t('sourceRetained') })] }), _jsxs("div", { className: css.body, children: [summary, details.data.initialContent !== undefined && _jsxs("div", { className: css.content, children: [_jsx("span", { className: css.contentLabel, children: t('initialContent') }), _jsx(Folded, { text: details.data.initialContent, expandLabel: t('expandContent'), collapseLabel: t('collapseContent') })] }), data?.application !== undefined && data.application !== 'applied' && phase !== 'failed'
                        && _jsx("p", { role: "status", className: css.status, children: t(APPLICATION_KEYS[data.application]) }), error !== undefined && _jsx("p", { role: "alert", className: css.status, children: t(error) }), offer ? _jsxs("div", { className: css.controls, children: [_jsxs("div", { className: css.locationRow, children: [_jsx("span", { className: css.locationLabel, children: t('location') }), _jsx(LocationPicker, { value: location, disabled: busy, onChange: setSelected, t: t })] }), location === 'custom' && _jsxs("div", { className: css.customLocation, children: [_jsx("label", { htmlFor: customId, className: css.locationLabel, children: t('customLabel') }), _jsx("textarea", { id: customId, value: customLocation, rows: 2, maxLength: 1000, disabled: busy, placeholder: t('customPlaceholder'), onChange: (event) => { setCustom(event.target.value); } })] }), _jsx("footer", { className: css.footer, children: _jsxs("div", { className: css.actions, children: [_jsx(Button, { variant: "ghost", size: "sm", disabled: busy, onClick: () => { void run('dismiss'); }, children: t('dismiss') }), _jsx(Button, { variant: "primary", size: "sm", disabled: busy || location === 'custom' && customLocation.trim() === '', onClick: () => { void run('create'); }, children: t(pending === 'create' ? 'starting' : decision === undefined ? 'create' : 'retry') })] }) })] }) : _jsxs("div", { className: css.placement, children: [_jsxs("p", { className: css.description, children: [t('location'), " \u00B7 ", data?.customLocation ?? t(data?.slot ?? details.data.slot)] }), phase === 'creating' && _jsx(Button, { variant: "ghost", size: "sm", disabled: busy, onClick: () => { void run('cancel'); }, children: t(pending === 'cancel' ? 'cancelling' : 'cancel') }), installed && _jsx(Button, { variant: "ghost", size: "sm", disabled: busy, onClick: () => { void run('undo'); }, children: t('undo') }), phase === 'removed' && _jsx(Button, { variant: "primary", size: "sm", disabled: busy, onClick: () => { void run('restore'); }, children: t(pending === 'restore' ? 'restoring' : 'restore') })] })] })] });
}
//# sourceMappingURL=Card.js.map