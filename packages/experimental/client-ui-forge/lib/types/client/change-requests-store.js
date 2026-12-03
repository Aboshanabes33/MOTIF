/**
 * The expansion the user chose for the change request cards of one Session, and whether its list shows every card. The
 * registration declares it as an exclusive store, so each Session keeps its
 * choices while its scope is retained, across hiding and showing the panel.
 */
import { defineStore } from '@deepseek-ai/dsh-client-store';
/**
 * Declare the change requests section's store.
 * @returns the store handle to declare on the registration.
 */
export function createChangeRequestsSectionStore() {
    return defineStore({
        init: () => ({ expanded: {}, unfolded: false }),
        actions: {
            /**
             * Record the user's choice for one card.
             * @param d - draft state.
             * @param url - the change request's URL.
             * @param expanded - whether the card is now expanded.
             */
            toggled: (d, url, expanded) => {
                d.expanded[url] = expanded;
            },
            /**
             * Show every card of the list, or fold it to its first three again.
             * @param d - draft state.
             * @param unfolded - whether the list now shows every card.
             */
            unfoldedSet: (d, unfolded) => {
                d.unfolded = unfolded;
            },
        },
    });
}
//# sourceMappingURL=change-requests-store.js.map