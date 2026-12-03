import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The review page's chat tab: a conversation about one change request in a blank Session of a Workspace, shown with
 * the New Session hero until its first message and as a transcript afterwards. The page binds the change request to
 * the Session once its first message enters the inbox, and only a Session the page started for the change request
 * shows here, never an existing conversation.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './ReviewPage.module.css';
const PROMPTS = [
    { key: 'reviewPage.chat.prompt.review', worktree: false },
    { key: 'reviewPage.chat.prompt.test', worktree: true },
    { key: 'reviewPage.chat.prompt.checks', worktree: false },
];
/** The Chat view only, which the embedded conversation shows. */
export function ReviewChatView(props) {
    return _jsx(_Fragment, { children: props.renderSlot('conversation.session', { view: 'chat' }) });
}
/**
 * Render the shared conversation content for the Session the chat tab shows.
 * @param props - the Session, its conversation state, and the owner's headline and Workspace handler.
 * @returns the embedded conversation.
 */
export function ReviewConversation({ sessionId, useSession, useConversation, useSessions, renderFactorySlot, headline, onWorkspaceSelected, }) {
    const session = useSession(value => value);
    const conversation = useConversation(value => value);
    const active = conversation.activeTargets.size > 0 || (!session.blank && !session.awaitingFirstTurn) || session.running;
    const blankSummary = useSessions(state => state.byId[sessionId]?.blank);
    const settling = !active && !session.promptAttempted && session.openState === 'loading' && blankSummary !== true;
    const hero = !active && !session.promptAttempted && (session.openState === 'open' || blankSummary === true);
    const phase = settling ? 'settling' : hero ? 'hero' : 'active';
    return (_jsx("div", { className: css.conversation, "data-forge-review-conversation": sessionId, children: renderFactorySlot('conversation.content', { variant: 'embedded', phase, hero, headline, onWorkspaceSelected }, {
            slots: { views: ReviewChatView },
        }) }));
}
/**
 * Keep the conversation of the shown change request: retain it while the page shows the change request, so its draft
 * takes quotes from any tab, and quote the change request in its draft once.
 * @param frame - the shown change request, or undefined before its first frame.
 * @param sessionId - the conversation recorded for the change request, or undefined before one.
 * @param onConversation - records the conversation of the change request, or forgets it for null.
 * @param chat - what the chat asks of the forge panel.
 * @returns the conversation state and its actions.
 */
export function useReviewConversation(frame, sessionId, onConversation, chat) {
    const [failed, setFailed] = useState(false);
    const [reference, setReference] = useState(null);
    const held = useRef(null);
    const filled = useRef(new Map());
    const connecting = useRef(null);
    const latest = useRef({ frame, onConversation });
    latest.current = { frame, onConversation };
    const hold = useCallback((id) => {
        if (held.current?.sessionId === id)
            return;
        held.current?.reference.release();
        const retained = chat.retain(id);
        held.current = { sessionId: id, reference: retained };
        setReference({ sessionId: id, reference: retained });
    }, [chat]);
    const moveTo = useCallback((id, adopt) => {
        const previous = held.current;
        const retained = chat.retain(id);
        try {
            adopt(id);
        }
        catch (error) {
            retained.release();
            throw error;
        }
        held.current = { sessionId: id, reference: retained };
        setReference({ sessionId: id, reference: retained });
        previous?.reference.release();
    }, [chat]);
    // A conversation that connects after the page stopped showing the change request is recorded but not retained.
    const alive = useRef(true);
    useEffect(() => {
        alive.current = true;
        return () => {
            alive.current = false;
            held.current?.reference.release();
            held.current = null;
        };
    }, []);
    const fillOnce = useCallback(async (retained, shown) => {
        let filling = filled.current.get(retained.sessionId);
        if (filling === undefined) {
            filling = chat.fill(retained, { kind: 'reference', frame: shown });
            filled.current.set(retained.sessionId, filling);
        }
        await filling;
    }, [chat]);
    const markFilled = useCallback((id) => { filled.current.set(id, Promise.resolve()); }, []);
    const url = frame?.url;
    useEffect(() => {
        if (sessionId === undefined || url === undefined)
            return;
        hold(sessionId);
        chat.stage(sessionId, url);
    }, [sessionId, url, chat, hold]);
    useEffect(() => {
        if (frame === undefined || reference === null || reference.sessionId !== sessionId)
            return;
        void fillOnce(reference.reference, frame);
    }, [frame, reference, sessionId, fillOnce]);
    const start = useCallback(async () => {
        const shown = latest.current.frame;
        if (shown === undefined)
            return undefined;
        let id = sessionId;
        if (id === undefined) {
            // Quotes that start the conversation together share one connection, retention, binding, and record.
            connecting.current ??= chat.connect(shown).catch(() => undefined).then((connected) => {
                connecting.current = null;
                if (connected === undefined) {
                    if (alive.current)
                        setFailed(true);
                    return undefined;
                }
                chat.stage(connected, shown.url);
                latest.current.onConversation(connected);
                if (alive.current)
                    hold(connected);
                return connected;
            });
            id = await connecting.current;
            if (id === undefined || !alive.current)
                return undefined;
        }
        hold(id);
        const retained = held.current?.reference;
        /* v8 ignore next -- defensive: hold(id) above has just set held.current. */
        if (retained === undefined)
            return undefined;
        await fillOnce(retained, shown);
        return retained;
    }, [sessionId, chat, hold, fillOnce]);
    return {
        failed,
        reference: reference !== null && reference.sessionId === sessionId ? reference.reference : null,
        moveTo,
        markFilled,
        start,
    };
}
/**
 * Render the chat tab: start the conversation on first show, then embed it with the suggested prompts above it.
 * @param props - the change request, its conversation, and the forge panel's chat actions.
 * @returns the tab body.
 */
export function ReviewChat({ frame, sessionId, conversation, onConversation, chat, renderSlot, SessionProvider, t, }) {
    const { failed, reference, start } = conversation;
    useEffect(() => {
        if (sessionId === undefined && !failed)
            void start();
    }, [sessionId, failed, start]);
    // A picked Workspace becomes the conversation only as the latest pick, while the tab still shows the conversation
    // the pick started from.
    const picks = useRef(0);
    const shown = useRef(sessionId);
    shown.current = sessionId;
    useEffect(() => () => { shown.current = undefined; }, []);
    const selectWorkspace = useCallback(async (workspaceId, adopt) => {
        const started = shown.current;
        if (started === undefined)
            return;
        picks.current += 1;
        const pick = picks.current;
        const wanted = () => shown.current === started && picks.current === pick;
        let next;
        try {
            next = await chat.connectWorkspace(workspaceId);
        }
        catch (error) {
            if (wanted())
                chat.workspaceFailed(error);
            throw error;
        }
        // No await from here on, so nothing interleaves with the switch.
        if (!wanted() || next === started)
            return;
        conversation.moveTo(next, adopt);
        // The moved draft already names the change request.
        conversation.markFilled(next);
        chat.stage(started, null);
        onConversation(next);
    }, [chat, conversation, onConversation]);
    if (failed) {
        return _jsx("div", { className: css.centered, role: "status", children: _jsx("p", { className: css.emptyTitle, children: t('reviewPage.chat.unavailable') }) });
    }
    if (sessionId === undefined || reference === null)
        return _jsx("div", { className: css.centered });
    const name = t('change.number', { number: frame.ref.number });
    const repository = frame.ref.repository;
    return (_jsxs("div", { className: css.chat, children: [_jsxs("div", { className: css.chatBar, children: [_jsx("span", { className: css.chatPrompts, children: PROMPTS.map(prompt => (_jsx(Button, { size: "sm", variant: "outline", onClick: () => {
                                if (prompt.worktree)
                                    chat.requestWorktree(sessionId);
                                void chat.fill(reference, { kind: 'prompt', frame, text: t(prompt.key) });
                            }, children: t(prompt.key) }, prompt.key))) }), _jsxs("span", { className: css.chatActions, children: [_jsx(Button, { size: "sm", variant: "ghost", onClick: () => {
                                    chat.stage(sessionId, null);
                                    onConversation(null);
                                }, children: t('reviewPage.chat.new') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: () => { chat.openInMain(sessionId); }, children: t('reviewPage.chat.openMain') })] })] }), _jsx(SessionProvider, { session: reference, children: renderSlot('forge.review.conversation', {
                    headline: t('reviewPage.chat.headline', { name: `${repository.name} ${name}` }),
                    onWorkspaceSelected: selectWorkspace,
                }) })] }));
}
//# sourceMappingURL=ReviewChat.js.map