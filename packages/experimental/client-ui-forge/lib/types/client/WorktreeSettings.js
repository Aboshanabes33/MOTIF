import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** The worktree service's row page on the Plugins page: the archive cleanup switch. */
import { useId } from 'react';
import { SettingsForm, Switch } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './WorktreeSettings.module.css';
function formLabels(t) {
    return {
        unavailable: t('settings.unavailable'), readOnly: t('settings.readOnly'), saveFailed: t('settings.saveFailed'),
        save: t('settings.save'), saving: t('settings.saving'),
    };
}
/**
 * Render the worktree row's configuration: one switch that keeps every
 * checkout when its Session is archived. The summary view names the switch.
 * @param props - the Plugins page view, the staged form, and its actions.
 * @returns the row page's form, or the summary line.
 */
export function WorktreeSettings(props) {
    const { t } = props;
    const id = useId();
    const state = props.useWorktreeForm(value => value);
    if (props.view === 'summary')
        return t('settings.retainOnArchive.title');
    const disabled = !state.writable || state.saving;
    return _jsx(SettingsForm, { labels: formLabels(t), state: state, onSave: props.save, onDiscard: props.discard, children: _jsxs("div", { className: css.row, children: [_jsxs("div", { className: css.text, children: [_jsx("label", { className: css.title, htmlFor: id, children: t('settings.retainOnArchive.title') }), _jsx("p", { className: css.description, children: t('settings.retainOnArchive.description') })] }), _jsx(Switch, { checked: state.retainOnArchive.text === 'true', disabled: disabled, label: t('settings.retainOnArchive.title'), onChange: (next) => { props.edit('retainOnArchive', next ? 'true' : 'false'); } })] }) });
}
//# sourceMappingURL=WorktreeSettings.js.map