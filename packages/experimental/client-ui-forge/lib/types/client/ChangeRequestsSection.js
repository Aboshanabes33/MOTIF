import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Session panel section listing the Session's change requests, and its title control. */
import { useCallback, useRef } from 'react';
import { Button, HoverCardGroup, IconWarningTriangleOutlineRegular, MarqueeText, useHoverMarquee, } from '@deepseek-ai/dsh-client-ui-primitives';
import { ChangeRequestCard } from "./ChangeRequestCard.js";
import { ReasonButton } from "./ReasonButton.js";
import { defaultExpanded } from "./status.js";
import css from './Forge.module.css';
/** Cards the list shows before its fold control holds the rest back. */
const FOLD_LIMIT = 3;
function signInNeedOf(state) {
    const { repository, readiness } = state;
    if (repository === null || readiness === null || readiness.state === 'ready')
        return null;
    return { host: repository.host, readiness };
}
/**
 * The status row above the cards while the host cannot serve the change
 * requests yet: sign-in, with the command to copy when the provider names
 * one, or a failed sign-in check. A reason the host gave shows from the info button; a clipped
 * title or command crawls into view while the pointer rests on the row.
 */
function SignInRow({ need, copyText, t }) {
    const titleRef = useRef(null);
    const commandRef = useRef(null);
    const titleMarquee = useHoverMarquee(titleRef);
    const commandMarquee = useHoverMarquee(commandRef);
    const { host, readiness } = need;
    const unavailable = readiness.state === 'unavailable';
    const command = unavailable ? undefined : readiness.signIn?.command;
    const marquee = command === undefined ? titleMarquee : commandMarquee;
    let trailing;
    if (command !== undefined) {
        trailing = (_jsx(Button, { size: "sm", variant: "outline", "aria-label": t('signin.copy'), onClick: () => { copyText(command); }, children: t('signin.copyShort') }));
    }
    else if (readiness.message !== null && readiness.message !== '') {
        trailing = _jsx(ReasonButton, { reason: readiness.message, label: t('reason.show') });
    }
    const title = (_jsx("span", { "data-row-part": "content", children: _jsx(MarqueeText, { ref: titleRef, className: css.statusTitle, children: t(unavailable ? 'signin.unavailable' : 'signin.title', { host }) }) }));
    return (_jsxs("div", { role: "status", "data-session-panel-row": "", "data-forge-signin": readiness.state, ...marquee, children: [_jsxs("span", { "data-row-part": "body", children: [_jsx("span", { "data-row-part": "icon", "aria-hidden": "true", children: _jsx(IconWarningTriangleOutlineRegular, { size: 16 }) }), command === undefined ? title : (_jsxs("span", { "data-row-part": "lines", children: [title, _jsx("span", { "data-row-part": "detail", children: _jsx(MarqueeText, { ref: commandRef, className: css.signinCommand, children: command }) })] }))] }), trailing !== undefined && _jsx("span", { "data-row-part": "trailing", children: trailing })] }));
}
/**
 * Render the Session's change request cards. The section shows while the
 * Session binds a change request or the repository's host needs sign-in, which
 * a status row above the cards says; a lost stream shows in the Environment
 * section instead. The list shows three cards and then the panel's fold
 * control, which shows the rest; the choice is kept per Session. A card starts
 * expanded when the Session binds exactly one change request; a card the user
 * expands or collapses keeps that choice in the Session's store, across
 * updates and while the panel is hidden. Viewing changes closes the panel's
 * overlay.
 * @param props - panel snapshot hooks, card actions, panel owner values, the store, and copy.
 * @returns the cards, or null with neither bound change requests nor a sign-in to complete.
 */
export function ChangeRequestsSection({ usePanel, useLocale, dismissOverlay, refresh, remove, markReady, merge, readChecks, rerunChecks, requestReviews, reviewerCandidates, updateBranch, openLink, copyText, viewChanges, useStore, actions: store, renderSlot, renderFactorySlot, t, }) {
    const snapshot = usePanel(current => current);
    const locale = useLocale(value => value);
    const chosen = useStore(current => current.expanded);
    const unfolded = useStore(current => current.unfolded);
    const renderDetails = useCallback((details) => renderFactorySlot('conversation.session.panel.details', details), [renderFactorySlot]);
    const state = snapshot.state;
    if (state === null)
        return null;
    const signIn = signInNeedOf(state);
    if (signIn === null && state.changeRequests.length === 0)
        return null;
    const actions = {
        openLink, copyLink: copyText, retry: () => { void refresh(); }, remove, markReady, merge, readChecks,
        rerunChecks, requestReviews, reviewerCandidates, updateBranch,
        viewChanges: (entry) => {
            viewChanges(entry);
            dismissOverlay();
        },
        renderActions: owner => renderSlot('forge.change-request.card.actions', owner),
        renderDetails,
    };
    const defaults = defaultExpanded(state.changeRequests);
    const expanded = (url) => chosen[url] ?? defaults.has(url);
    const toggle = (url) => { store.toggled(url, !expanded(url)); };
    const now = Date.now();
    const foldable = state.changeRequests.length > FOLD_LIMIT;
    const shown = foldable && !unfolded ? state.changeRequests.slice(0, FOLD_LIMIT) : state.changeRequests;
    const label = unfolded ? t('fold.less') : t('fold.more', { count: state.changeRequests.length - FOLD_LIMIT });
    return (_jsxs("div", { className: css.cards, "data-forge-panel": "", children: [signIn !== null && _jsx(SignInRow, { need: signIn, copyText: copyText, t: t }), shown.length > 0 && (_jsx(HoverCardGroup, { children: _jsx("ul", { className: css.list, children: shown.map(entry => (_jsx(ChangeRequestCard, { entry: entry, expanded: expanded(entry.url), onToggle: () => { toggle(entry.url); }, now: now, actions: actions, locale: locale, t: t }, entry.url))) }) })), foldable && renderFactorySlot('conversation.session.panel.fold', {
                expanded: unfolded,
                label,
                name: t('fold.name', { label }),
                onToggle: () => { store.unfoldedSet(!unfolded); },
            })] }));
}
/**
 * Render the change request count beside the section title.
 * @param props - panel snapshot hook.
 * @returns the count, or null without bound change requests.
 */
export function ChangeRequestsActions({ usePanel }) {
    const count = usePanel(snapshot => snapshot.state?.changeRequests.length ?? 0);
    if (count === 0)
        return null;
    return _jsx("span", { className: css.count, children: count });
}
//# sourceMappingURL=ChangeRequestsSection.js.map