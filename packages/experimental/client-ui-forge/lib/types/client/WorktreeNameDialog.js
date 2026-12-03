import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Dialog that names the new branch of a requested worktree, from the New Session option or after a failed attempt. */
import { useId, useState } from 'react';
import clsx from 'clsx';
import { Button, Input, Modal } from '@deepseek-ai/dsh-client-ui-primitives';
import { branchLabel, branchNameProblem } from "../branch-name.js";
import css from './WorktreeNameDialog.module.css';
/**
 * Render the dialog: one branch name field checked against Git's branch-name rules while it is typed, and checked by
 * the Host when it is confirmed. A refused name keeps the dialog open with the reason under the field; an accepted
 * request closes it.
 * @param props - mode, starting text, prefix, base, the request, and copy.
 * @returns the dialog.
 */
export function WorktreeNameDialog({ mode, initial, prefix, from, named, submit, close, t }) {
    const [value, setValue] = useState(initial);
    const [refusal, setRefusal] = useState(null);
    const [busy, setBusy] = useState(false);
    const fieldId = useId();
    const messageId = useId();
    // The starting prefix names no branch yet, so it gets the hint rather than a rule it breaks, such as a trailing `/`.
    const blank = value === prefix;
    const problem = blank ? null : branchNameProblem(value);
    const error = problem !== null ? t(`branchName.${problem}`) : refusal?.name === value ? refusal.text : null;
    const retry = mode === 'retry';
    const send = (name) => {
        setBusy(true);
        void submit(name).then((result) => {
            setBusy(false);
            if (result === 'accepted')
                close();
            else if (name !== null && result === 'branch-exists')
                setRefusal({ name, text: t('branchName.exists', { name }) });
            else if (name !== null && result === 'invalid-name')
                setRefusal({ name, text: t('branchName.invalid') });
        });
    };
    const confirmable = !busy && error === null && !blank;
    const base = from === null ? null : branchLabel(from);
    const hint = blank && prefix !== '' ? t('nameDialog.prefixOnly') : base === null ? t('nameDialog.hintHead') : t('nameDialog.hint', { branch: base });
    return (_jsx(Modal, { open: true, onClose: close, title: t(retry ? 'nameDialog.retryTitle' : 'nameDialog.title'), closeLabel: t('nameDialog.close'), footer: _jsxs(_Fragment, { children: [named && !retry && (_jsx(Button, { variant: "outline", className: css.auto, disabled: busy, onClick: () => { send(null); }, children: t('nameDialog.auto') })), _jsx(Button, { variant: "outline", onClick: close, children: t('nameDialog.cancel') }), _jsx(Button, { variant: "primary", disabled: !confirmable, onClick: () => { send(value); }, children: t(retry ? 'nameDialog.retry' : 'nameDialog.confirm') })] }), children: _jsxs("div", { className: css.form, "data-forge-worktree-name": "", children: [_jsx("label", { className: css.label, htmlFor: fieldId, children: t('nameDialog.field') }), _jsx(Input, { id: fieldId, "data-modal-autofocus": true, className: clsx(css.field, error !== null && css.invalid), value: value, spellCheck: false, autoCapitalize: "off", autoComplete: "off", "aria-invalid": error !== null, "aria-describedby": messageId, onChange: (event) => { setValue(event.target.value); }, onKeyDown: (event) => {
                        if (event.key !== 'Enter' || event.nativeEvent.isComposing)
                            return;
                        event.preventDefault();
                        if (confirmable)
                            send(value);
                    } }), _jsx("p", { id: messageId, className: clsx(css.message, error !== null && css.error), role: error === null ? undefined : 'alert', children: error ?? hint })] }) }));
}
//# sourceMappingURL=WorktreeNameDialog.js.map