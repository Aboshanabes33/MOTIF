import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Session-owned Agent Teams summary and settings inside the model menu. */
import { useId, useState } from 'react';
import { IconChevronRightOutlineRegular, Switch } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './TeamModeToggle.module.css';
/**
 * Show the saved Team state and open its settings without changing the mode.
 * @param props - Session projection, pane navigation, and locale.
 * @returns the summary when Team mode is available on a root Session.
 */
export function TeamModeToggle(props) {
    const addressedChild = props.useSession(snapshot => snapshot.subagent !== null);
    const listedChild = props.useSessions(state => state.byId[props.sessionId]?.origin === 'subagent');
    if (addressedChild || listedChild)
        return null;
    return _jsx(RootTeamModeSummary, { ...props });
}
function RootTeamModeSummary({ useProjection, locked, openPane, t }) {
    const mode = useProjection('agentTeam');
    if (mode === undefined)
        return null;
    return (_jsxs("button", { type: "button", role: "menuitem", className: css.summary, "data-model-menu-pane": "agent-team", disabled: locked, onClick: () => { openPane({ key: 'agent-team', title: t('command.title') }); }, children: [_jsx("span", { className: css.summaryLabel, children: t('command.title') }), _jsx("span", { className: css.state, children: t(mode.enabled ? 'mode.on' : 'mode.off') }), _jsx(IconChevronRightOutlineRegular, { className: css.chevron, "aria-hidden": "true" })] }));
}
/**
 * Present the explanation and persisted Team switch for a root Session.
 * @param props - Session projections, mode operations, menu dismissal, and locale.
 * @returns the Team settings content when its projection is available.
 */
export function TeamModePane(props) {
    const addressedChild = props.useSession(snapshot => snapshot.subagent !== null);
    const listedChild = props.useSessions(state => state.byId[props.sessionId]?.origin === 'subagent');
    if (addressedChild || listedChild)
        return null;
    return _jsx(RootTeamModePane, { ...props });
}
/** Read and change the selection only for root Sessions. */
function RootTeamModePane({ useProjection, locked, dismiss, reportFailure, selectTeamMode, requestDisableConfirmation, t, }) {
    const mode = useProjection('agentTeam');
    const modelSelection = useProjection('modelSelection');
    const [pending, setPending] = useState(false);
    const descriptionId = useId();
    if (mode === undefined)
        return null;
    const select = (enabled) => {
        if (!enabled && modelSelection !== undefined && modelSelection.lastUsed !== null) {
            dismiss();
            requestDisableConfirmation();
            return;
        }
        setPending(true);
        void selectTeamMode(enabled).then((failure) => {
            if (failure !== null)
                reportFailure(t('mode.failed', { message: failure }));
        }, (error) => {
            reportFailure(t('mode.failed', { message: error instanceof Error ? error.message : String(error) }));
        }).finally(() => { setPending(false); });
    };
    return (_jsxs("div", { className: css.pane, children: [_jsxs("div", { className: css.row, children: [_jsx("span", { className: css.label, children: t('mode.label') }), _jsx(Switch, { className: css.toggle, checked: mode.enabled, disabled: locked || pending || modelSelection === undefined, label: t('mode.label'), onChange: select, autoFocus: true, describedBy: descriptionId })] }), _jsx("p", { id: descriptionId, className: css.description, children: t('mode.description') })] }));
}
//# sourceMappingURL=TeamModeToggle.js.map