import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
/** Sidebar action that imports a DeepSeek chat export uploaded from the browser into a chosen Workspace. */
import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Button, fileSizeText, IconChevronDownOutlineRegular, IconFolderCloseRegular, IconUploadOutlineMedium, IconUploadOutlineRegular, Modal, Tooltip, } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './ImportSessions.module.css';
/**
 * Wrap the New-session row content with the import trigger after it and, while
 * open, its dialog.
 * @param props - the row content, column width, global hooks, the import callback, and the locale seat.
 * @returns the row content with the trigger and dialog, or only the row content when the Peer may not import.
 */
export function ImportSessionsAction(props) {
    const { wide, useRemoteAccess, t, children } = props;
    const allowed = useRemoteAccess('deepseekChatImport/limits');
    const [open, setOpen] = useState(false);
    // A Peer that may not import still gets the New-session button: the layer adds nothing to it.
    if (!allowed)
        return children;
    return (_jsxs(_Fragment, { children: [children, _jsx(Tooltip, { label: t('action.label'), delayMs: 500, side: wide ? 'bottom' : 'right', children: _jsx("button", { type: "button", className: clsx(css.trigger, wide && css.wide), "aria-label": t('action.label'), onClick: () => { setOpen(true); }, children: wide ? _jsx(IconUploadOutlineMedium, { size: 14 }) : _jsx(IconUploadOutlineRegular, { size: 18 }) }) }), open && _jsx(ImportDialog, { ...props, onClose: () => { setOpen(false); } })] }));
}
function ImportDialog({ importArchive, renderFactorySlot, useSessions, useWorkspaces, onClose, t }) {
    const workspaces = useWorkspaces(state => state.items);
    const currentSessionId = useSessions(state => Object.values(state.byId)
        .find(session => (session.retainedBy.mainView ?? 0) > 0)?.id);
    const [file, setFile] = useState(null);
    const [workspaceId, setWorkspaceId] = useState(() => workspaces.find(workspace => currentSessionId !== undefined && workspace.sessionIds.includes(currentSessionId))?.workspaceId);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [state, setState] = useState({ phase: 'editing', error: null });
    const fileInput = useRef(null);
    const workspaceButton = useRef(null);
    const request = useRef(null);
    useEffect(() => () => { request.current?.abort(); }, []);
    const workspace = workspaces.find(item => item.workspaceId === workspaceId);
    const running = state.phase === 'running';
    const close = () => {
        request.current?.abort();
        onClose();
    };
    const submit = (chosen, target) => {
        const controller = new AbortController();
        request.current = controller;
        setState({ phase: 'running', progress: { phase: 'uploading', fraction: 0 } });
        void importArchive(chosen, target.workspaceId, (progress) => {
            if (!controller.signal.aborted)
                setState({ phase: 'running', progress });
        }, controller.signal).then((outcome) => {
            if (controller.signal.aborted)
                return;
            setState(outcome.ok
                ? { phase: 'done', result: outcome.result, workspace: target.title }
                : { phase: 'editing', error: failureText(outcome, t) });
        }, (error) => {
            if (controller.signal.aborted)
                return;
            setState({ phase: 'editing', error: t('error.unknown', { message: error instanceof Error ? error.message : String(error) }) });
        });
    };
    if (state.phase === 'done') {
        const { result } = state;
        return (_jsx(Modal, { open: true, onClose: close, closeLabel: t('dialog.close'), title: t('dialog.title'), footer: _jsx(Button, { variant: "primary", onClick: close, children: t('dialog.done') }), children: _jsxs("div", { className: css.summary, role: "status", children: [_jsx("p", { children: t(plural('result.imported', result.sessionIds.length), { count: String(result.sessionIds.length), name: state.workspace }) }), result.omittedByLimit > 0 && _jsx("p", { children: t(plural('result.omitted', result.omittedByLimit), { count: String(result.omittedByLimit) }) }), result.skipped.length > 0 && _jsx("p", { children: t(plural('result.skipped', result.skipped.length), { count: String(result.skipped.length) }) })] }) }));
    }
    const progressText = state.phase === 'running' ? runningText(state.progress, t) : t('dialog.import');
    return (_jsxs(Modal, { open: true, onClose: close, closeLabel: t('dialog.close'), title: t('dialog.title'), description: t('dialog.description'), footer: (_jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", onClick: close, children: t('dialog.cancel') }), _jsx(Button, { variant: "primary", disabled: running || file === null || workspace === undefined, onClick: !running && file !== null && workspace !== undefined ? () => { submit(file, workspace); } : undefined, children: progressText })] })), children: [_jsxs("div", { className: css.fields, children: [_jsxs("div", { className: css.field, children: [_jsx("span", { className: css.label, children: t('dialog.file') }), _jsxs("div", { className: css.value, children: [file !== null && _jsx("span", { className: css.fileName, title: file.name, children: file.name }), file !== null && _jsx("span", { className: css.fileSize, children: fileSizeText(file.size) }), _jsx(Button, { className: css.fileButton, variant: "outline", size: "sm", disabled: running, "data-modal-autofocus": true, onClick: () => { fileInput.current?.click(); }, children: file === null ? t('dialog.chooseFile') : t('dialog.changeFile') }), _jsx("input", { ref: fileInput, className: css.hiddenInput, type: "file", accept: ".zip,application/zip", "aria-label": t('dialog.file'), tabIndex: -1, onChange: (event) => {
                                            const chosen = event.target.files?.[0];
                                            if (chosen !== undefined) {
                                                setFile(chosen);
                                                setState({ phase: 'editing', error: null });
                                            }
                                            event.target.value = '';
                                        } })] })] }), _jsxs("div", { className: css.field, children: [_jsx("span", { className: css.label, children: t('dialog.workspace') }), _jsxs("div", { className: css.value, children: [_jsxs("button", { ref: workspaceButton, type: "button", className: css.workspaceButton, disabled: running, "aria-haspopup": "menu", "aria-expanded": pickerOpen, title: workspace?.path, onClick: () => { setPickerOpen(open => !open); }, children: [_jsx(IconFolderCloseRegular, { size: 16 }), _jsx("span", { className: css.workspaceTitle, children: workspace?.title ?? t('dialog.chooseWorkspace') }), _jsx(IconChevronDownOutlineRegular, { size: 14 })] }), renderFactorySlot('workspace.picker', {
                                        open: pickerOpen,
                                        anchorRef: workspaceButton,
                                        selectedId: workspaceId,
                                        onPick: (id) => {
                                            setWorkspaceId(id);
                                            setPickerOpen(false);
                                            setState({ phase: 'editing', error: null });
                                        },
                                        onClose: () => { setPickerOpen(false); },
                                    })] })] })] }), state.phase === 'running' && _jsx(ProgressBar, { progress: state.progress, label: progressText }), state.phase === 'editing' && state.error !== null && _jsx("div", { className: css.error, role: "alert", children: state.error })] }));
}
/** Pick the `.one` or `.other` form of a summary line. */
function plural(key, count) {
    return count === 1 ? `${key}.one` : `${key}.other`;
}
function runningText(progress, t) {
    switch (progress.phase) {
        case 'uploading': return t('dialog.uploading', { percent: String(Math.floor(progress.fraction * 100)) });
        case 'reading': return t('dialog.importing');
        case 'importing': return t('dialog.importingCount', { done: String(progress.done), total: String(progress.total) });
    }
}
/** Upload fraction, an indeterminate bar while the Host reads the archive, then Sessions written of the target. */
function ProgressBar({ progress, label }) {
    const value = progress.phase === 'uploading'
        ? { value: progress.fraction, max: 1 }
        : progress.phase === 'importing' ? { value: progress.done, max: progress.total } : {};
    return _jsx("progress", { className: css.progress, "aria-label": label, ...value });
}
function failureText(outcome, t) {
    switch (outcome.reason) {
        case 'too-large': return outcome.limit === undefined
            // The Host names the exact limit it rejected, which is not the pre-check one.
            ? outcome.message
            : t('error.too-large', { limit: fileSizeText(outcome.limit) });
        case 'unreadable-archive': return t('error.unreadable-archive');
        case 'missing-manifest': return t('error.missing-manifest');
        case 'missing-index': return t('error.missing-index');
        case 'unsupported-version': return t('error.unsupported-version');
        case 'no-conversations': return t('error.no-conversations');
        case 'workspace-not-found': return t('error.workspace-not-found');
        case 'busy': return t('error.busy');
        case 'upload-failed': return t('error.upload-failed', { message: outcome.message });
        case 'unknown': return t('error.unknown', { message: outcome.message });
    }
}
//# sourceMappingURL=ImportSessions.js.map