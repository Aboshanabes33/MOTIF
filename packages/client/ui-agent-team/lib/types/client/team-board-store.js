/**
 * Whether the user unfolded the shared tasks list of the Session panel. The
 * registration declares it as an exclusive store, so each Session keeps its
 * own while its scope is retained, across hiding and showing the panel.
 */
import { defineStore } from '@deepseek-ai/dsh-client-store';
/**
 * Declare the shared tasks section's store.
 * @returns the store handle to declare on the registration.
 */
export function createTeamBoardStore() {
    return defineStore({
        init: () => ({ unfolded: false }),
        actions: {
            /**
             * Record the user's choice to show every task or fold the list again.
             * @param d - draft state.
             * @param unfolded - whether the list now shows every task.
             */
            unfoldedSet: (d, unfolded) => {
                d.unfolded = unfolded;
            },
        },
    });
}
//# sourceMappingURL=team-board-store.js.map