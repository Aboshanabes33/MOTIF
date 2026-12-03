import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** New Session option: start the Session in a new worktree, on a chosen or generated branch, from a local or remote branch. */
import { useState } from 'react';
import clsx from 'clsx';
import { IconBranchOutlineRegular, IconCheckOutlineRegular, IconChevronDownOutlineRegular, IconEditOutlineRegular, IconPlusOutlineRegular, IconSearchOutlineRegular, Input, Menu, MenuItemButton, Tooltip, } from '@deepseek-ai/dsh-client-ui-primitives';
import { branchLabel, LOCAL_REF_PREFIX, REMOTE_REF_PREFIX } from "../branch-name.js";
import { branchSearchStatus, useBranchSearch } from "./branch-search.js";
import { searchFieldKeyDown } from "./menu-search.js";
import { WorktreeNameDialog } from "./WorktreeNameDialog.js";
import css from './WorktreeToggle.module.css';
/** What the option says about a request's base. */
function baseTextOf(from, t) {
    return from === null ? t('worktree.baseHead') : t('worktree.base', { branch: branchLabel(from) });
}
/** What the option says about a request that names its branch. */
function namedTipOf(name, from, t) {
    return from === null ? t('worktree.namedTipHead', { name }) : t('worktree.namedTip', { name, branch: branchLabel(from) });
}
/** The full name of a request's base; earlier panels recorded local branches by their short names. */
function refOf(from) {
    return from === null || from.startsWith('refs/') ? from : `${LOCAL_REF_PREFIX}${from}`;
}
/** A branch name split into a remote's prefix and the rest; local branches have no prefix. */
function nameParts(branch, remote) {
    return remote !== undefined && branch.ref.startsWith(REMOTE_REF_PREFIX)
        ? { prefix: `${remote}/`, rest: branch.name.slice(remote.length + 1) }
        : { prefix: '', rest: branch.name };
}
function BranchRows({ rows, chosen, pick }) {
    return rows.map(({ branch, remote, tag }) => {
        const selected = branch.ref === chosen;
        const parts = nameParts(branch, remote);
        return (_jsx(MenuItemButton, { icon: _jsx(IconBranchOutlineRegular, { size: 14 }), current: selected, onSelect: () => { pick(branch.ref); }, children: _jsxs("span", { className: css.option, "data-forge-worktree-base": branch.ref, children: [_jsxs("span", { className: css.optionName, children: [parts.prefix !== '' && _jsx("span", { className: css.remotePrefix, children: parts.prefix }), parts.rest] }), tag !== undefined && _jsx("span", { className: css.tag, children: tag }), selected && _jsx(IconCheckOutlineRegular, { size: 14, className: css.check })] }) }, branch.ref));
    });
}
function WorktreeMenu({ from, name, held, bases, choose, nameBranch, t }) {
    const [open, setOpen] = useState(false);
    const { query, setQuery, listing, retry, reset, field } = useBranchSearch(open, bases);
    const chosen = refOf(from);
    const close = () => {
        setOpen(false);
        reset();
    };
    const pick = (ref) => {
        close();
        if (ref !== chosen)
            choose(ref);
    };
    const value = listing?.ok === true ? listing.value : null;
    const needle = query.trim().toLowerCase();
    const matches = (branch) => branch.name.toLowerCase().includes(needle);
    const pinned = value === null ? [] : [
        ...value.current === null ? [] : [{ branch: value.current, tag: t('worktree.currentBranch') }],
        ...value.defaults.map(({ remote, ...branch }) => ({ branch, remote, tag: t('worktree.remoteDefault') })),
    ].filter(row => matches(row.branch));
    const local = (value?.local ?? []).filter(matches).map(branch => ({ branch }));
    const remotes = (value?.remotes ?? []).map(remote => ({
        ...remote, rows: remote.branches.filter(matches).map(branch => ({ branch, remote: remote.name })),
    }))
        .filter(remote => remote.rows.length > 0);
    const first = pinned[0] ?? local[0] ?? remotes[0]?.rows[0];
    const body = branchSearchStatus({ listing, empty: first === undefined, retry, className: css.status, t }) ?? _jsxs(_Fragment, { children: [pinned.length > 0 && _jsx("div", { role: "group", "aria-label": t('worktree.pinned'), children: _jsx(BranchRows, { rows: pinned, chosen: chosen, pick: pick }) }), local.length > 0 && (_jsxs("div", { role: "group", "aria-label": t('diff.base.local'), children: [_jsx("div", { className: css.groupLabel, role: "presentation", children: t('diff.base.local') }), _jsx(BranchRows, { rows: local, chosen: chosen, pick: pick })] })), remotes.map(remote => (_jsxs("div", { role: "group", "aria-label": t('worktree.remoteGroup', { remote: remote.name }), children: [_jsxs("div", { className: css.groupLabel, role: "presentation", children: [_jsx("span", { className: css.groupName, children: t('worktree.remoteGroup', { remote: remote.name }) }), remote.repository !== null && _jsx("span", { className: css.groupRepository, children: remote.repository })] }), _jsx(BranchRows, { rows: remote.rows, chosen: chosen, pick: pick })] }, remote.name)))] });
    const baseText = baseTextOf(from, t);
    const label = name === null ? baseText : namedTipOf(name, from, t);
    return (_jsx(Menu, { open: open, side: "bottom", align: "end", portal: true, dense: true, className: css.anchor, listClassName: css.menu, onClose: close, anchor: _jsx(Tooltip, { label: label, side: "bottom", portal: true, delayMs: 500, children: _jsxs("button", { type: "button", className: clsx(css.base, name !== null && css.named), "aria-haspopup": "menu", "aria-expanded": open, "aria-label": label, "data-forge-base-branch": "", disabled: held, onClick: () => { if (open)
                    close();
                else
                    setOpen(true); }, children: [name === null
                        ? _jsx("span", { className: css.baseLabel, children: baseText })
                        : _jsxs(_Fragment, { children: [_jsx("span", { className: css.nameLabel, children: name }), _jsx("span", { className: css.fromLabel, children: ` · ${baseText}` })] }), _jsx(IconChevronDownOutlineRegular, { size: 12, className: clsx(css.chevron, open && css.chevronOpen) })] }) }), children: _jsxs("div", { className: css.menuRoot, "data-forge-worktree-menu": "", children: [_jsx("div", { className: css.search, children: _jsx(Input, { ref: field, className: clsx(css.searchInput), icon: _jsx(IconSearchOutlineRegular, { size: 14 }), value: query, "aria-label": t('diff.base.search'), placeholder: t('diff.base.search'), onChange: (event) => { setQuery(event.target.value); }, onKeyDown: (event) => { searchFieldKeyDown(event, first === undefined ? undefined : () => { pick(first.branch.ref); }); } }) }), _jsx("div", { className: css.rows, children: body }), _jsx("div", { className: css.footer, children: _jsx(MenuItemButton, { icon: name === null ? _jsx(IconPlusOutlineRegular, { size: 14 }) : _jsx(IconEditOutlineRegular, { size: 14 }), onSelect: () => { close(); nameBranch(); }, children: _jsxs("span", { className: css.option, "data-forge-worktree-name-entry": "", children: [_jsx("span", { className: css.footerLabel, children: t(name === null ? 'worktree.name.add' : 'worktree.name.label') }), _jsx("span", { className: clsx(css.footerValue, name !== null && css.footerName), children: name ?? t('worktree.name.auto') })] }) }) })] }) }));
}
/** What the option shows for a panel state, or undefined while it stays hidden. */
function optionOf(state) {
    if (state === null || !state.worktree.editable)
        return undefined;
    const blocker = state.worktree.blocker;
    if (blocker === 'not-git')
        return undefined;
    const checkout = state.checkout;
    if (checkout.state !== 'ready')
        return undefined;
    return { blocker, current: checkout.checkout.branch, commit: checkout.checkout.commit };
}
/**
 * Render the worktree option while the Session can still start in a worktree:
 * the current branch, or the base and branch name menu once requested, then the
 * checkbox. The menu searches local branches and each remote's branches and
 * opens the naming dialog. A blocked request keeps its selected base visible
 * without a menu; the checkbox only withdraws it. Branch details support
 * pointer, touch, and keyboard access. The request stays fixed while the
 * worktree is being created.
 * @param props - panel snapshot hook, request actions, the base listing, and copy.
 * @returns the option, or nothing outside a known Git checkout, once a turn started,
 * the request settled, or no worktree service is mounted.
 */
export function WorktreeToggle({ usePanel, request, cancel, bases, t }) {
    const state = usePanel(snapshot => snapshot.state);
    const [pending, setPending] = useState(null);
    const [naming, setNaming] = useState(false);
    const option = optionOf(state);
    if (state === null || option === undefined)
        return null;
    const held = state.worktree.creation !== null;
    const requested = pending ?? state.worktree.request !== null;
    const usable = option.blocker === null;
    const disabled = held || pending !== null || (!usable && !requested);
    const currentRef = option.current === null ? null : `${LOCAL_REF_PREFIX}${option.current}`;
    const current = option.current ?? (option.commit === null ? t('checkout.detached') : t('worktree.detachedTip', { commit: option.commit }));
    const from = state.worktree.request === null ? currentRef : state.worktree.request.from;
    const name = state.worktree.request?.name ?? null;
    const requestedText = name === null ? baseTextOf(from, t) : namedTipOf(name, from, t);
    const branchText = requested ? requestedText : current;
    const branchTip = requested || option.current === null ? branchText : t('worktree.currentBranchTip', { branch: option.current });
    const change = (checked) => {
        setPending(checked);
        void (checked ? request(currentRef, null) : cancel()).then(() => { setPending(null); });
    };
    return (_jsxs("span", { className: css.root, "data-forge-worktree": "", children: [requested && usable ? (_jsx(WorktreeMenu, { from: from, name: name, held: held, bases: bases, t: t, choose: (ref) => { void request(ref, name); }, nameBranch: () => { setNaming(true); } })) : (_jsx(Tooltip, { label: branchTip, side: "bottom", portal: true, openOnClick: true, children: _jsxs("button", { type: "button", className: css.current, "aria-label": branchTip, "data-forge-current-branch": requested ? undefined : '', "data-forge-base-branch": requested ? '' : undefined, children: [_jsx(IconBranchOutlineRegular, { size: 14 }), _jsx("span", { className: css.baseLabel, children: branchText })] }) })), _jsx(Tooltip, { label: option.blocker === null ? t('worktree.hint') : t(`worktree.blocked.${option.blocker}`), side: "bottom", delayMs: 500, children: _jsxs("label", { className: css.toggle, "data-disabled": disabled ? '' : undefined, children: [_jsx("input", { type: "checkbox", className: css.checkbox, checked: requested, disabled: disabled, onChange: (event) => { change(event.currentTarget.checked); } }), t('worktree.label')] }) }), naming && requested && (_jsx(WorktreeNameDialog, { mode: "name", initial: name ?? state.worktree.namePrefix, prefix: state.worktree.namePrefix, from: from, named: name !== null, submit: next => request(from, next), close: () => { setNaming(false); }, t: t }))] }));
}
//# sourceMappingURL=WorktreeToggle.js.map