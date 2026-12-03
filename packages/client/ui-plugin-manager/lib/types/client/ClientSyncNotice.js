import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { Button, StateDot } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './PluginManagerPage.module.css';
/**
 * Show what the page's module system reports; it is independent of the Host's bundle list.
 * @param props - the latest synchronization state, the page copy, and the retry.
 * @returns the status line, the failure notice, both, or nothing.
 */
export function ClientSyncNotice({ sync, t, retry }) {
    return (_jsxs(_Fragment, { children: [sync.syncing ? _jsxs("p", { className: `${css.status} ${css.statusWithDot}`, role: "status", children: [_jsx(StateDot, { state: "ongoing" }), t('clientSyncing')] }) : null, sync.failures.length === 0 ? null : (_jsxs("div", { className: css.failure, "data-client-sync-failure": true, children: [_jsxs("p", { className: css.statusWithDot, role: "alert", children: [_jsx(StateDot, { state: "error" }), t('clientSyncFailed')] }), _jsx("ul", { children: sync.failures.map(failure => _jsxs("li", { children: [failure.id, ": ", failure.message] }, failure.id)) }), _jsx(Button, { variant: "outline", size: "sm", disabled: sync.syncing, onClick: retry, children: t('clientSyncRetry') })] }))] }));
}
//# sourceMappingURL=ClientSyncNotice.js.map