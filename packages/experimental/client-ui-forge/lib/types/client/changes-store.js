/**
 * Choices of each changes tab: the local scope, the base branch of the
 * `branch` scope, the commits shown, the review layer, whether test files
 * hide, the side-by-side view, line wrapping, and the navigation it last
 * applied. One bucket per tab, so two views in one Session keep their own
 * choices; the bucket ends with the tab record's signal.
 */
import { defineStore } from '@deepseek-ai/dsh-client-store';
function bucket(state, tabId) {
    const tab = state.byTab[tabId];
    if (tab === undefined)
        throw new Error(`forge-panel: no changes state for tab "${tabId}"`);
    return tab;
}
/** The changes store's actions, also part of the review page's store, whose changes view writes the same choices. */
export const changesActions = {
    /**
     * Apply a navigation; the first one seeds the `branch` scope with the automatic fork point, every commit and file,
     * no filter lens, test files shown, two columns, and wrapped lines.
     * @param d - draft state.
     * @param tabId - the tab being drawn.
     * @param revision - the navigation revision being applied.
     */
    navigated: (d, tabId, revision) => {
        const tab = d.byTab[tabId];
        if (tab === undefined) {
            d.byTab[tabId] = {
                scope: 'branch', base: null, commits: null, lens: 'all', filterLens: null, hideTests: false, split: true, wrap: true, navigated: revision,
            };
        }
        else
            tab.navigated = revision;
    },
    /**
     * Show another scope of local changes, with all of its commits.
     * @param d - draft state.
     * @param tabId - the tab being drawn.
     * @param scope - the scope to show.
     */
    scoped: (d, tabId, scope) => {
        const tab = bucket(d, tabId);
        tab.scope = scope;
        tab.commits = null;
    },
    /**
     * Compare the `branch` scope with another branch, showing all of its commits.
     * @param d - draft state.
     * @param tabId - the tab being drawn.
     * @param base - the branch, or null for the automatic fork point.
     */
    based: (d, tabId, base) => {
        const tab = bucket(d, tabId);
        tab.base = base;
        tab.commits = null;
    },
    /**
     * Show consecutive commits instead of the whole change request or `branch` scope.
     * @param d - draft state.
     * @param tabId - the tab being drawn.
     * @param commits - the commits, or null for all of them.
     */
    committed: (d, tabId, commits) => { bucket(d, tabId).commits = commits; },
    /**
     * Show the files of another review layer.
     * @param d - draft state.
     * @param tabId - the tab being drawn.
     * @param lens - every file, or one layer.
     */
    lensed: (d, tabId, lens) => { bucket(d, tabId).lens = lens; },
    /**
     * Choose the Host filter lens that keeps some of the shown files, or none.
     * @param d - draft state.
     * @param tabId - the tab being drawn.
     * @param lens - the lens identity, or null for none.
     */
    filtered: (d, tabId, lens) => { bucket(d, tabId).filterLens = lens; },
    /**
     * Hide or show the files of the `test` layer; hiding them leaves the `test` lens for every file.
     * @param d - draft state.
     * @param tabId - the tab being drawn.
     */
    toggledTests: (d, tabId) => {
        const tab = bucket(d, tabId);
        tab.hideTests = !tab.hideTests;
        if (tab.hideTests && tab.lens === 'test')
            tab.lens = 'all';
    },
    /**
     * Switch between one column and two.
     * @param d - draft state.
     * @param tabId - the tab being drawn.
     */
    toggledSplit: (d, tabId) => {
        const tab = bucket(d, tabId);
        tab.split = !tab.split;
    },
    /**
     * Switch line wrapping.
     * @param d - draft state.
     * @param tabId - the tab being drawn.
     */
    toggledWrap: (d, tabId) => {
        const tab = bucket(d, tabId);
        tab.wrap = !tab.wrap;
    },
    /**
     * Drop a tab's bucket once its record is gone.
     * @param d - draft state.
     * @param tabId - the tab that ended.
     */
    forget: (d, tabId) => {
        d.byTab = Object.fromEntries(Object.entries(d.byTab).filter(([id]) => id !== tabId));
    },
};
/**
 * Declare the changes tab's store; the registration declares it as an
 * exclusive store, so the framework mints one instance per Session.
 * @returns the store handle to declare on the registration.
 */
export function createChangesStore() {
    return defineStore({ init: () => ({ byTab: {} }), actions: changesActions });
}
//# sourceMappingURL=changes-store.js.map