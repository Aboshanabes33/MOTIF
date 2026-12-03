import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The review page: the signed-in user's change requests beside the one the reader shows in full. The page reads its
 * lists and the shown change request through Host streams that run only while it is mounted, keeps the reader's choices
 * in its store, and shows one column at a time where the page is narrow.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { ChangesView } from "../ChangesTab.js";
import { useHostStream } from "./host-stream.js";
import { ReviewChat, useReviewConversation } from "./ReviewChat.js";
import { ReviewDetail } from "./ReviewDetail.js";
import { ReviewList } from "./ReviewList.js";
import { reviewListsComplete, reviewRepositories } from "./review-lists.js";
import css from './ReviewPage.module.css';
/** The quote copy of the review page, which quotes into the change request's conversation. */
const CHAT_QUOTE_COPY = { add: 'reviewPage.addToChat', added: 'reviewPage.addedToChat', failed: 'reviewPage.addToChatFailed' };
/** Selector hooks over a fixed value, for the parts of the changes view the review page does not offer. */
function fixedHook(value) {
    return selector => selector(value);
}
const NO_LENSES = fixedHook([]);
const NO_EXTENSIONS = fixedHook({ state: null, disconnected: false });
const NO_BINDING = () => () => { };
/* v8 ignore next -- the changes view renders plugin slots only for a target, and the review page passes none */
const NO_SLOT = () => null;
/** Refreshes relative times once a minute. */
function useMinuteClock() {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const timer = setInterval(() => { setNow(Date.now()); }, 60_000);
        return () => { clearInterval(timer); };
    }, []);
    return now;
}
/** The changes view of one change request, kept while its URL stays shown. */
function ReviewChanges({ frame, visible, changes, useStore, actions, t }) {
    const { url } = frame;
    // Pending review comments live as long as this signal: until the page shows another change request or unmounts.
    const [lifetime, setLifetime] = useState(null);
    useEffect(() => {
        const controller = new AbortController();
        setLifetime(controller);
        return () => { controller.abort(); };
    }, [url]);
    const tab = useMemo(() => lifetime === null ? null : {
        id: `review:${url}`, visible, navigation: { address: url, params: undefined, revision: 1 }, signal: lifetime.signal,
        actions: { bindCommands: NO_BINDING },
    }, [url, visible, lifetime]);
    const source = useMemo(() => ({ kind: 'change', url }), [url]);
    const snapshot = useMemo(() => ({
        state: { checkout: { state: 'none' }, repository: frame.ref.repository, local: null, changeRequests: [frame] }, disconnected: false,
    }), [frame]);
    if (tab === null)
        return null;
    return (_jsx(ChangesView, { ...changes, tab: tab, source: source, target: null, snapshot: snapshot, annotations: undefined, openFile: undefined, quoteCopy: CHAT_QUOTE_COPY, reconnect: NO_BINDING, useLenses: NO_LENSES, useExtensions: NO_EXTENSIONS, renderSlot: NO_SLOT, useStore: useStore, actions: actions, t: t }));
}
/**
 * The detail of the shown change request with the conversation the page keeps for it: quotes from the changes tab go
 * into that conversation's draft, starting the conversation when there is none.
 * @param props - the change request stream, the tab, the conversation, and the page's face.
 * @returns the detail.
 */
function DetailPane({ url, read, tab, listHidden, now, locale, cardActions, conversationId, onConversation, unseenQuotes, page, }) {
    const { actions, changes, chat, quoteReview, quoteThread, readDescription, renderSlot, SessionProvider, useStore, t } = page;
    const conversation = useReviewConversation(read.frame, conversationId, onConversation, chat);
    const { start } = conversation;
    const quoteChanges = useMemo(() => {
        const quote = async (insert) => {
            const retained = await start();
            if (retained === undefined || !insert(retained.sessionId))
                return false;
            actions.quoted(url);
            return true;
        };
        return {
            ...changes,
            addReviewToInput: async (selection) => await quote(sessionId => quoteReview(sessionId, selection)),
            addThreadToInput: async (thread, threadUrl, range) => await quote(sessionId => quoteThread(sessionId, thread, threadUrl, range)),
        };
    }, [changes, start, quoteReview, quoteThread, actions, url]);
    return (_jsx(ReviewDetail, { url: url, read: read, tab: tab, onTab: (value) => { actions.tabbed(value); }, listHidden: listHidden, onToggleList: () => { actions.toggledList(); }, onBack: () => { actions.select(null); }, now: now, locale: locale, actions: cardActions, readDescription: readDescription, renderChanges: frame => (_jsx(ReviewChanges, { frame: frame, visible: tab === 'changes', changes: quoteChanges, useStore: useStore, actions: actions, t: t })), renderChat: frame => (_jsx(ReviewChat, { frame: frame, sessionId: conversationId, conversation: conversation, onConversation: onConversation, chat: chat, renderSlot: renderSlot, SessionProvider: SessionProvider, t: t })), unseenQuotes: unseenQuotes, t: t }));
}
/**
 * Render the review page.
 * @param props - the Host streams and reads, the card actions, the page store, and copy.
 * @returns the page.
 */
export function ReviewPage(props) {
    const { useLocale, openLists, openChangeRequest, subscribeReset, refresh, actionsFor, copyText, useStore, actions, t } = props;
    const locale = useLocale(value => value);
    const now = useMinuteClock();
    const selected = useStore(state => state.selected);
    const tab = useStore(state => state.tab);
    const listHidden = useStore(state => state.listHidden);
    const folded = useStore(state => state.folded);
    const repository = useStore(state => state.repository);
    const repositories = useStore(state => state.repositories);
    const query = useStore(state => state.query);
    const directOnly = useStore(state => state.directOnly);
    const view = useStore(state => state.view);
    const unseenQuotes = useStore(state => selected === null ? 0 : state.unseenQuotes[selected] ?? 0);
    const conversation = useStore(state => selected === null ? undefined : state.conversations[selected]);
    const onConversation = useMemo(() => selected === null ? null : (sessionId) => {
        actions.conversed(selected, sessionId);
    }, [actions, selected]);
    const scope = repository === null ? '' : `${repository.owner}/${repository.name}`;
    const lists = useHostStream(openLists, scope, subscribeReset);
    // Lists read in one repository name only that one, so the repository menu's offer is recorded while they are read in all.
    const listsFrame = lists.frame;
    useEffect(() => {
        if (repository === null && listsFrame !== undefined)
            actions.listed(reviewRepositories(listsFrame), reviewListsComplete(listsFrame));
    }, [repository, listsFrame, actions]);
    const detail = useHostStream(openChangeRequest, selected, subscribeReset);
    const [refreshing, setRefreshing] = useState(false);
    const startRefresh = () => {
        if (refreshing)
            return;
        setRefreshing(true);
        void refresh().finally(() => { setRefreshing(false); });
    };
    const showChanges = useCallback(() => { actions.tabbed('changes'); }, [actions]);
    const cardActions = useMemo(() => selected === null ? null : actionsFor(selected, showChanges), [actionsFor, selected, showChanges]);
    return (_jsx("div", { className: css.root, "data-forge-review-page": "", children: _jsxs("div", { className: clsx(css.page, listHidden && css.pageListHidden, selected !== null && css.pageDetail), children: [_jsx(ReviewList, { frame: lists.frame, stopped: lists.stopped, selected: selected, query: query, repository: repository, repositories: repositories, directOnly: directOnly, folded: folded, refreshing: refreshing, now: now, onSelect: (url) => { actions.select(url); }, onSearch: (value) => { actions.searched(value); }, onScope: (value) => { actions.scopedTo(value); }, onToggleDirect: () => { actions.toggledDirect(); }, view: view, onView: (value) => { actions.viewed(value); }, onFold: (filter) => { actions.folded(filter); }, onRefresh: startRefresh, onRetry: lists.retry, copyText: copyText, t: t }), selected === null || cardActions === null || onConversation === null
                    ? (_jsx("div", { className: clsx(css.detail, css.placeholder), children: _jsxs("div", { className: css.centered, children: [_jsx("p", { className: css.emptyTitle, children: t('reviewPage.select') }), _jsx("p", { className: css.emptyHint, children: t('reviewPage.selectHint') })] }) }))
                    : (_jsx(DetailPane, { url: selected, read: detail, tab: tab, listHidden: listHidden, now: now, locale: locale, cardActions: cardActions, conversationId: conversation, onConversation: onConversation, unseenQuotes: unseenQuotes, page: props }, selected))] }) }));
}
//# sourceMappingURL=ReviewPage.js.map