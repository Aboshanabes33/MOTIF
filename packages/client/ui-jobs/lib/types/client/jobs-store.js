/**
 * Settled rows the user cleared from the background-jobs section, whether the
 * user opened or folded the settled rows, and which of the section's two
 * groups the user unfolded past their row limit. The registration declares it
 * as an exclusive store, so each Session keeps its own while its scope is
 * retained, across hiding and showing the panel.
 */
import { defineStore } from '@deepseek-ai/dsh-client-store';
/**
 * Declare the jobs section's store.
 * @returns the store handle to declare on the registration.
 */
export function createJobsSectionStore() {
    return defineStore({
        init: () => ({ cleared: {}, settledOpen: null, unfolded: { live: false, settled: false } }),
        actions: {
            /**
             * Hide settled rows from the section; the registry keeps their records.
             * The settled group folds to its limit again for the rows that settle next.
             * @param d - draft state.
             * @param keys - row keys to hide.
             */
            cleared: (d, keys) => {
                for (const key of keys)
                    d.cleared[key] = true;
                d.unfolded.settled = false;
            },
            /**
             * Record the user's choice to open or fold the settled rows.
             * @param d - draft state.
             * @param open - whether the settled rows are now open.
             */
            settledOpened: (d, open) => {
                d.settledOpen = open;
            },
            /**
             * Record the user's choice to show every row of a group or fold it to its limit again.
             * @param d - draft state.
             * @param group - the group the choice is about.
             * @param unfolded - whether the group now shows every row.
             */
            unfoldedSet: (d, group, unfolded) => {
                d.unfolded[group] = unfolded;
            },
        },
    });
}
//# sourceMappingURL=jobs-store.js.map