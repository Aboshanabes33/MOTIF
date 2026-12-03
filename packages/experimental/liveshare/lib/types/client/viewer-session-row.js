import { jsx as _jsx } from "react/jsx-runtime";
import { IconBranchOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives';
import { brandString } from '@deepseek-ai/dsh-brand';
import { NS } from "./locales.js";
export const name = 'liveshare-viewer-session-row';
/** The slot ledger and locale seat used by branch lineage markers. */
export const inject = ['slots', 'locale'];
/** Liveshare interprets its own lineage projection without retaining every listed Session. */
function ViewerForkMarker({ sessionId, useSessions, t }) {
    const lineage = useSessions((list) => {
        const values = list.byId[sessionId]?.projectionValues;
        const value = values?.['forkLineage'];
        if (typeof value !== 'object' || value === null || Array.isArray(value)
            || value.origin !== 'fork' || value.workspaceReadOnly !== true)
            return undefined;
        return typeof value.sourceSessionId === 'string' ? value.sourceSessionId : '';
    });
    const sourceTitle = useSessions(list => lineage ? list.byId[brandString(lineage)]?.title : undefined);
    if (lineage === undefined)
        return null;
    const label = sourceTitle ? t('viewer.row.forkSource', { title: sourceTitle }) : t('viewer.row.fork');
    return _jsx(Tooltip, { label: label, children: _jsx("span", { children: _jsx(IconBranchOutlineRegular, { size: 14 }) }) });
}
/**
 * Register the viewer's branch lineage marker.
 * @param ctx - browser context of the viewer's module table.
 */
export function apply(ctx) {
    ctx.effect(() => ctx.slots.inject('sidebar.session.row.leading', () => ctx.slots.register({
        name: 'sidebar.session.row.leading', id: 'liveshare.fork', locale: NS,
    }, ViewerForkMarker)), 'liveshare: branch lineage marker');
}
//# sourceMappingURL=viewer-session-row.js.map