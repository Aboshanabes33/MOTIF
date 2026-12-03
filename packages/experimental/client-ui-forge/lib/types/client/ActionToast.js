import { jsx as _jsx } from "react/jsx-runtime";
import { IconWarningOutlineRegular, Toast } from '@deepseek-ai/dsh-client-ui-primitives';
/** Full-opacity hold of a notice that offers to undo its action, long enough to reach the action. */
const UNDO_HOLD_MS = 6000;
/**
 * Render the current notice: a success notice with its undo action, or a failure warning.
 * @param props - notice hook, dismissal, and copy.
 * @returns the toast, or nothing while no notice shows.
 */
export function ActionToast({ useNotice, dismiss, t }) {
    const notice = useNotice(current => current);
    if (notice === null)
        return null;
    const { undo } = notice;
    return (_jsx(Toast, { text: t(notice.key, notice.params), ...notice.tone === 'success' ? { tone: 'success' } : { icon: _jsx(IconWarningOutlineRegular, {}) }, ...undo === undefined
            ? {}
            : {
                holdMs: UNDO_HOLD_MS,
                actions: [{ label: t('toast.undo'), onClick: () => { dismiss(); undo(); } }],
            }, onDone: dismiss }, `forge-panel-${String(notice.seq)}`));
}
//# sourceMappingURL=ActionToast.js.map