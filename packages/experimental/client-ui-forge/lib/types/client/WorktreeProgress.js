import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Card above the composer while a Session's worktree is created, while a message
 * waits after a failed or stopped attempt, and when its worktree is gone or
 * being restored.
 */
import { useState } from 'react';
import { Button, IconBranchOutlineRegular, IconCheckOutlineRegular, IconChevronRightOutlineRegular, IconCloseOutlineRegular, StateDot, } from '@deepseek-ai/dsh-client-ui-primitives';
import { assertNever } from '@deepseek-ai/dsh-util-values';
import { branchLabel } from "../branch-name.js";
import { WorktreeNameDialog } from "./WorktreeNameDialog.js";
import css from './WorktreeProgress.module.css';
function stepState(steps, current, failed, phase) {
    const at = steps.findIndex(step => step.phase === current);
    const index = steps.findIndex(step => step.phase === phase);
    if (index === at)
        return failed ? 'failed' : 'running';
    return index < at ? 'done' : 'waiting';
}
function Steps({ steps, phase, failed }) {
    return (_jsx("ul", { className: css.steps, children: steps.map((step) => {
            const state = stepState(steps, phase, failed, step.phase);
            return (_jsxs("li", { className: css.step, "data-state": state, "data-forge-step": step.phase, children: [_jsx(StepIcon, { state: state }), _jsx("span", { children: step.label })] }, step.phase));
        }) }));
}
/** The steps of a creation, which fetches a remote base branch first when it asks to. */
function creationSteps(creation, t) {
    const from = creation.from === null ? null : branchLabel(creation.from);
    return [
        ...creation.fetch && from !== null
            ? [{ phase: 'fetch', label: t('creation.fetch', { branch: from }) }]
            : [],
        { phase: 'prepare', label: t('creation.prepare') },
        { phase: 'checkout', label: t('creation.checkout') },
    ];
}
function restorationSteps(t) {
    return [
        { phase: 'prepare', label: t('restoration.prepare') },
        { phase: 'checkout', label: t('creation.checkout') },
    ];
}
function StepIcon({ state }) {
    switch (state) {
        case 'done': return _jsx(IconCheckOutlineRegular, { size: 14, className: css.done });
        case 'running': return _jsx(StateDot, { state: "ongoing", size: 14 });
        case 'failed': return _jsx(IconCloseOutlineRegular, { size: 14, className: css.failed });
        case 'waiting': return _jsx("span", { className: css.waiting, "aria-hidden": "true" });
        /* v8 ignore next -- closed StepState union exhaustiveness guard */
        default: return assertNever(state, 'StepState');
    }
}
/** The running attempt, else the failed or stopped one a message waits after, or undefined without either. */
function creationOf(worktree) {
    const { creation, failure, waiting } = worktree;
    if (creation !== null)
        return { ...creation, state: 'running', message: null, exists: false };
    if (waiting !== 'creation')
        return undefined;
    if (failure !== null)
        return { ...failure, state: 'failed', held: false };
    return {
        state: 'stopped', phase: 'prepare', branch: null, from: worktree.request?.from ?? null, fetch: false, message: null, exists: false, held: false,
    };
}
function Details({ creation, t }) {
    return (_jsxs("dl", { className: css.details, children: [creation.branch !== null && (_jsxs(_Fragment, { children: [_jsx("dt", { children: t('creation.branch') }), _jsx("dd", { className: css.code, children: creation.branch })] })), _jsx("dt", { children: t('creation.base') }), _jsx("dd", { className: css.code, children: creation.from === null ? t('creation.head') : branchLabel(creation.from) }), creation.message !== null && (_jsxs(_Fragment, { children: [_jsx("dt", { children: t('creation.error') }), _jsx("dd", { className: css.message, children: creation.message })] }))] }));
}
const CREATION_TITLE = {
    running: 'creation.title',
    failed: 'creation.failed',
    stopped: 'creation.stopped',
};
/** The buttons of a failed or stopped attempt before withdrawing; the first one is the primary action. */
function waitingActions(creation, named, retry, rename, t) {
    const again = { key: 'retry', label: t('creation.retry'), act: () => { retry(true); } };
    const actions = creation.state === 'failed' && creation.phase === 'fetch'
        ? [again, { key: 'fetched', label: t('creation.useFetched'), act: () => { retry(false); } }]
        : creation.state === 'failed' && creation.exists && named
            ? [{ key: 'rename', label: t('creation.rename'), act: rename }, again]
            : [again];
    return actions.map((action, index) => (_jsx(Button, { size: "sm", variant: index === 0 ? 'primary' : 'ghost', onClick: action.act, children: action.label }, action.key)));
}
function CreationCard({ creation, open: openRequest, prefix, stop, retry, withdraw, request, t }) {
    const [open, setOpen] = useState(false);
    const [renaming, setRenaming] = useState(false);
    const running = creation.state === 'running';
    const failed = creation.state === 'failed';
    const title = t(CREATION_TITLE[creation.state]);
    const name = openRequest?.name ?? null;
    const from = openRequest?.from ?? null;
    return (_jsxs("div", { className: css.dock, "data-forge-creation": running ? creation.phase : creation.state, children: [_jsxs("section", { className: css.card, "aria-label": title, "aria-busy": running, children: [_jsxs("div", { className: css.header, children: [_jsx(IconBranchOutlineRegular, { size: 14, className: css.glyph }), _jsx("span", { className: css.title, children: title }), creation.branch !== null && _jsx("span", { className: css.branch, children: creation.branch })] }), creation.state !== 'stopped' && _jsx(Steps, { steps: creationSteps(creation, t), phase: creation.phase, failed: failed }), (open || failed) && _jsx(Details, { creation: creation, t: t }), !running && _jsx("p", { className: css.note, children: t('creation.waiting') }), _jsxs("div", { className: css.footer, children: [running && (_jsxs("button", { type: "button", className: css.disclosure, "aria-expanded": open, onClick: () => { setOpen(!open); }, children: [_jsx(IconChevronRightOutlineRegular, { size: 12, className: open ? css.chevronOpen : css.chevron }), t('creation.details')] })), !running && (_jsxs("span", { className: css.actions, children: [waitingActions(creation, name !== null, retry, () => { setRenaming(true); }, t), _jsx(Button, { size: "sm", variant: "ghost", onClick: withdraw, children: t('creation.skip') })] })), creation.held && (_jsx("span", { className: css.actions, children: _jsx(Button, { size: "sm", variant: "ghost", icon: _jsx(IconCloseOutlineRegular, { size: 14 }), onClick: stop, children: t('creation.cancel') }) }))] })] }), renaming && name !== null && (_jsx(WorktreeNameDialog, { mode: "retry", initial: name, prefix: prefix, from: from, named: true, submit: async (next) => {
                    const result = await request(from, next);
                    if (result === 'accepted')
                        retry(true);
                    return result;
                }, close: () => { setRenaming(false); }, t: t }))] }));
}
function MissingCard({ created, missing, restoration, waiting, restore, leave, t }) {
    const [restoring, setRestoring] = useState(false);
    const [error, setError] = useState(null);
    const start = () => {
        setRestoring(true);
        setError(null);
        void restore().then((failure) => {
            setRestoring(false);
            setError(failure ?? null);
        }, (failure) => {
            setRestoring(false);
            setError(failure instanceof Error ? failure.message : String(failure));
        });
    };
    // The restore this card asked for runs before the Host names its first step.
    const phase = restoration?.phase ?? (restoring ? 'prepare' : null);
    if (phase !== null) {
        return (_jsx("div", { className: css.dock, "data-forge-missing": "", "data-forge-restoration": phase, children: _jsxs("section", { className: css.card, "aria-label": t('restoration.title'), "aria-busy": true, children: [_jsxs("div", { className: css.header, children: [_jsx(IconBranchOutlineRegular, { size: 14, className: css.glyph }), _jsx("span", { className: css.title, children: t('restoration.title') }), _jsx("span", { className: css.branch, children: created.branch })] }), _jsx(Steps, { steps: restorationSteps(t), phase: phase, failed: false })] }) }));
    }
    return (_jsx("div", { className: css.dock, "data-forge-missing": "", children: _jsxs("section", { className: css.card, "aria-label": t('missing.title'), children: [_jsxs("div", { className: css.header, children: [_jsx(IconBranchOutlineRegular, { size: 14, className: css.warning }), _jsx("span", { className: css.title, children: t('missing.title') }), _jsx("span", { className: css.branch, children: created.branch })] }), _jsx("p", { className: css.note, children: t(missing.branchExists === null ? 'missing.unknown' : missing.branchExists ? 'missing.kept' : 'missing.recreated', { branch: created.branch }) }), waiting && _jsx("p", { className: css.note, children: t('missing.waiting') }), error !== null && _jsx("p", { className: css.error, children: error }), _jsx("div", { className: css.footer, children: _jsxs("span", { className: css.actions, children: [_jsx(Button, { size: "sm", variant: "primary", onClick: start, children: t('missing.restore') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: leave, children: t('missing.leave') })] }) })] }) }));
}
/**
 * Render the worktree card of a Session: the running attempt at its
 * requested worktree, which can be stopped while a message waits for it; the
 * failed or stopped attempt a message waits after, with another attempt or
 * withdrawing the request so the message goes on without a worktree; or the
 * removal of the worktree the Session works in, with restoring it, whose
 * steps the card follows, and returning to the source checkout, after which
 * a waiting message goes on.
 * @param props - panel hook, actions, and copy.
 * @returns the card, or nothing while no attempt runs, no message waits, and the worktree exists.
 */
export function WorktreeProgress({ usePanel, stop, retry, withdraw, request, restore, leave, t }) {
    const worktree = usePanel(snapshot => snapshot.state?.worktree ?? null);
    if (worktree === null)
        return null;
    const creation = creationOf(worktree);
    if (creation !== undefined) {
        return _jsx(CreationCard, { creation: creation, open: worktree.request, prefix: worktree.namePrefix, stop: stop, retry: retry, withdraw: withdraw, request: request, t: t });
    }
    if (worktree.missing === null || worktree.created === null)
        return null;
    return (_jsx(MissingCard, { created: worktree.created, missing: worktree.missing, restoration: worktree.restoration, waiting: worktree.waiting === 'restoration', restore: restore, leave: leave, t: t }));
}
//# sourceMappingURL=WorktreeProgress.js.map