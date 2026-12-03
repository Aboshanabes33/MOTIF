import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Body of an `enable_official_plugin` card: the plugin's catalog text, its details link, the user's choice and its outcome. */
import { useCallback, useEffect, useId, useState, useSyncExternalStore } from 'react';
import { z } from 'zod';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './Card.module.css';
const detailsSchema = z.object({ name: z.string() });
/** Recorded decision data the body reads; see `PluginData` for its meaning. */
const dataSchema = z.object({ application: z.literal('restart-required').optional(), errorCode: z.string().optional() });
/** Phases that still offer Enable and Not now; any other recorded phase is settled. */
const OPEN_PHASES = ['failed', 'unconfirmed'];
/** Refusal reasons with their own copy; any other reason reads as unavailable. */
const REASON_KEYS = ['unknown', 'unavailable', 'access-denied', 'not-live-root', 'closing'];
function reasonKey(reason) {
    return REASON_KEYS.find(key => key === reason) ?? 'unavailable';
}
/** Status copy of a recorded phase; `restart-required` refines enabled. */
function statusKey(phase, data) {
    switch (phase) {
        case 'dismissed':
        case 'replaced':
        case 'already-enabled':
        case 'failed':
        case 'unconfirmed': return phase;
        case 'enabled': return data.application === 'restart-required' ? 'restart-required' : 'enabled';
        default: return undefined;
    }
}
/**
 * Display one plugin card: its current catalog title and description, the user's choice and its outcome.
 * Until the plugin's first catalog lookup returns, a placeholder line and the disabled actions hold the final layout.
 * A refused or lost lookup leaves Not now and a retry of the lookup, but not Enable. A card that names no plugin shows
 * the frame's fallback.
 * @param props - card, state, actions and plugin-lifetime services.
 * @returns the card body.
 */
export function PluginCardBody({ proposal, decision, sessionId, fallback, act, catalog, describe, openDetails, resolveText, t, }) {
    const details = detailsSchema.safeParse(proposal.details);
    const name = details.success ? details.data.name : undefined;
    const subscribe = useCallback((listener) => catalog.subscribe(listener), [catalog]);
    const cached = useSyncExternalStore(subscribe, () => {
        const entries = catalog.getSnapshot();
        return name !== undefined && Object.hasOwn(entries, name) ? entries[name] : undefined;
    });
    // This card's latest lookup: undefined while loading, null when the reply was lost.
    const [lookup, setLookup] = useState();
    const [attempt, setAttempt] = useState(0);
    const [pending, setPending] = useState();
    const [error, setError] = useState();
    const descriptionId = useId();
    const phase = decision?.phase;
    useEffect(() => {
        if (name === undefined)
            return undefined;
        let current = true;
        describe(sessionId, proposal.cardId).then((value) => {
            if (!current)
                return;
            if (value?.status === 'available')
                catalog.set({ ...catalog.getSnapshot(), [name]: value });
            setLookup(value ?? null);
        }, () => { if (current)
            setLookup(null); });
        return () => { current = false; };
    }, [catalog, describe, sessionId, proposal.cardId, name, phase, attempt]);
    if (name === undefined)
        return fallback;
    // Remembered text shows at once; this card's own refusal or lost reply still decides what it offers.
    const current = lookup === null || lookup?.status === 'refused' ? lookup : cached ?? lookup;
    const loading = current === undefined;
    const available = current?.status === 'available' ? current : undefined;
    const parsed = dataSchema.safeParse(decision?.data ?? {});
    const data = parsed.success ? parsed.data : {};
    const settled = phase !== undefined && !OPEN_PHASES.includes(phase);
    const status = phase === undefined ? available?.enabled ? 'already-enabled' : undefined : statusKey(phase, data);
    // A settled card keeps its recorded outcome; a later catalog change does not reopen or relabel it.
    const offered = !settled && available?.enabled !== true;
    const enable = offered && (available !== undefined || loading);
    const lookupProblem = settled || current === undefined || current?.status === 'available' ? undefined
        : current === null ? 'lookup-failed' : current.reason;
    const failure = phase === 'failed' && data.errorCode !== undefined ? data.errorCode === 'incompatible-version' ? 'version-error' : 'management-error' : undefined;
    const title = available === undefined ? proposal.title : resolveText(available.title);
    const run = async (verb) => {
        setPending(verb);
        setError(undefined);
        try {
            const result = await act(verb);
            if (result === undefined)
                setError('transport');
            else if (result.status === 'refused' || result.status === 'unconfirmed')
                setError(reasonKey(result.reason));
        }
        catch {
            // The Host operation may have committed before a connection loss; retry is idempotent.
            setError('transport');
        }
        finally {
            setPending(undefined);
        }
    };
    const busy = pending !== undefined;
    return _jsxs(_Fragment, { children: [_jsxs("header", { className: css.header, children: [_jsx("span", { children: t('heading') }), _jsx("span", { className: css.badge, children: t('official') })] }), _jsxs("div", { className: css.body, "aria-busy": loading || undefined, children: [_jsxs("button", { type: "button", className: css.details, onClick: () => { openDetails(name); }, "aria-label": t('detailsFor', { title }), "aria-describedby": available === undefined ? undefined : descriptionId, children: [_jsx("strong", { className: css.title, children: title }), (loading || available !== undefined) && _jsx("span", { id: descriptionId, className: css.description, children: available === undefined ? _jsx("span", { className: css.placeholder }) : resolveText(available.description) })] }), status !== undefined && _jsx("p", { role: "status", className: css.status, children: t(status) }), failure !== undefined && _jsx("p", { role: "alert", className: css.status, children: t(failure) }), lookupProblem !== undefined && _jsx("p", { role: "alert", className: css.status, children: t(lookupProblem) }), offered && error !== undefined && _jsx("p", { role: "alert", className: css.status, children: t(error) }), offered && _jsxs("footer", { className: css.footer, children: [_jsx("span", { className: css.scope, children: t('scope') }), _jsxs("div", { className: css.actions, children: [lookupProblem !== undefined && _jsx(Button, { variant: "ghost", size: "sm", disabled: busy, onClick: () => {
                                            setLookup(undefined);
                                            setAttempt(value => value + 1);
                                        }, children: t('retryLookup') }), _jsx(Button, { variant: "ghost", size: "sm", disabled: busy || loading, onClick: () => { void run('dismiss'); }, children: t(pending === 'dismiss' ? 'working' : 'dismiss') }), enable && _jsx(Button, { variant: "primary", size: "sm", disabled: busy || loading, onClick: () => { void run('enable'); }, children: t(pending === 'enable' ? 'working' : phase === undefined ? 'enable' : 'retry') })] })] })] })] });
}
//# sourceMappingURL=Card.js.map