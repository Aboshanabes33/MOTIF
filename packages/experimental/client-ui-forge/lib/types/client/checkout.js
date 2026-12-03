/** What the panel's checkout row says about the checkout the Session works in. */
import { abbreviateHomePath } from '@deepseek-ai/dsh-util-workspace-path';
import { branchLabel } from "../branch-name.js";
/**
 * Describe the checkout of a Session. A worktree this panel created names its
 * base; any other linked worktree is a worktree, and the main checkout is the
 * project directory. A removed worktree keeps its branch name.
 * @param state - panel state.
 * @param home - Host account home, or undefined to show full paths.
 * @param t - forge panel copy.
 * @returns the label, or undefined before a successful inspection.
 */
export function checkoutLabel(state, home, t) {
    const created = state.worktree.created;
    if (state.worktree.missing !== null && created !== null) {
        const path = abbreviateHomePath(created.path, home);
        return {
            name: created.branch,
            detached: false,
            kind: t('missing.title'),
            tooltip: t('branch.missing', { path }),
            missing: true,
            path: created.path,
            worktree: true,
        };
    }
    if (state.checkout.state !== 'ready')
        return undefined;
    const { root, branch, linked, commit } = state.checkout.checkout;
    const path = abbreviateHomePath(root, home);
    if (created !== null && created.path === root) {
        const base = created.from === null ? created.baseCommit.slice(0, 7) : branchLabel(created.from);
        return {
            name: branch ?? commit,
            detached: branch === null,
            kind: t('checkout.worktreeFrom', { base }),
            tooltip: t('branch.worktree', { base, path }),
            missing: false,
            path: root,
            worktree: true,
        };
    }
    return {
        name: branch ?? commit,
        detached: branch === null,
        kind: t(linked ? 'checkout.worktree' : 'checkout.project'),
        tooltip: t(linked ? 'branch.linked' : 'branch.project', { path }),
        missing: false,
        path: root,
        worktree: linked,
    };
}
//# sourceMappingURL=checkout.js.map