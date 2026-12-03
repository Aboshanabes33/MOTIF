/**
 * Choices of the review page that outlive its mount: the change request shown in full, its tab, whether the list column
 * hides, which list sections fold, the repository the lists are read in, the search text, the conversation the page
 * started for each change request, and the changes view's choices for each change request.
 */
import { defineStore } from '@deepseek-ai/dsh-client-store';
import { changesActions } from "../changes-store.js";
import { mergeRepositories } from "./review-lists.js";
const reviewActions = {
    ...changesActions,
    select: (state, url) => {
        state.selected = url;
        state.tab = 'summary';
    },
    tabbed: (state, tab) => {
        state.tab = tab;
        if (tab === 'chat' && state.selected !== null)
            state.unseenQuotes[state.selected] = 0;
    },
    viewed: (state, view) => { state.view = view; },
    quoted: (state, url) => {
        if (state.selected === url && state.tab === 'chat')
            return;
        state.unseenQuotes[url] = (state.unseenQuotes[url] ?? 0) + 1;
    },
    toggledList: (state) => { state.listHidden = !state.listHidden; },
    folded: (state, filter) => { state.folded[filter] = state.folded[filter] !== true; },
    scopedTo: (state, repository) => { state.repository = repository; },
    /**
     * Record the repositories the lists read in every repository name: a complete read replaces the record, and a read
     * still under way or failed in part adds to it.
     */
    listed: (state, repositories, complete) => {
        const next = complete ? mergeRepositories(repositories) : mergeRepositories(state.repositories, repositories);
        const names = (list) => list.map(item => `${item.owner}/${item.name}`).join('\n');
        if (names(next) !== names(state.repositories))
            state.repositories = [...next];
    },
    searched: (state, query) => { state.query = query; },
    toggledDirect: (state) => { state.directOnly = !state.directOnly; },
    conversed: (state, url, session) => {
        if (session === null)
            state.conversations = Object.fromEntries(Object.entries(state.conversations).filter(([key]) => key !== url));
        else
            state.conversations[url] = session;
    },
};
/**
 * Declare the review page's choices, kept by the framework for the page entry's lifetime.
 * @returns the entry's store handle.
 */
export function createReviewStore() {
    return defineStore({
        init: () => ({
            selected: null, tab: 'summary', listHidden: false, folded: {}, repository: null, repositories: [], query: '', directOnly: false, conversations: {}, view: 'detailed', unseenQuotes: {}, byTab: {},
        }),
        actions: reviewActions,
    });
}
//# sourceMappingURL=review-store.js.map