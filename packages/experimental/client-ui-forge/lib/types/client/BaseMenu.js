import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Base branch picker of the local changes view's `branch` scope: the automatic fork point, then remote-tracking and local branches. */
import { useState } from 'react';
import clsx from 'clsx';
import { IconBranchOutlineRegular, IconCheckOutlineRegular, IconChevronDownOutlineRegular, IconSearchOutlineRegular, IconWarningTriangleOutlineRegular, Input, Menu, MenuItemButton, Tooltip, } from '@deepseek-ai/dsh-client-ui-primitives';
import { branchSearchStatus, useBranchSearch } from "./branch-search.js";
import { searchFieldKeyDown } from "./menu-search.js";
import css from './BaseMenu.module.css';
/**
 * Render the trigger and, while open, the searchable menu. Opening and each
 * search read the branches again; rows already shown follow the search at once
 * until the new listing arrives.
 * @param props - the choice, the trigger label, the listing read, the choose action, and copy.
 * @returns the trigger with its portalled menu.
 */
export function BaseMenu({ chosen, label, missing, visible, list, choose, t }) {
    const [open, setOpen] = useState(false);
    const shown = visible && open;
    const { query, setQuery, listing, retry, reset, field } = useBranchSearch(shown, list);
    const close = () => {
        setOpen(false);
        reset();
    };
    const pick = (base) => {
        close();
        if ((base?.ref ?? null) !== (chosen?.ref ?? null))
            choose(base);
    };
    const value = listing?.ok === true ? listing.value : null;
    const needle = query.trim().toLowerCase();
    const matches = (name) => name.toLowerCase().includes(needle);
    const automatic = value?.automatic ?? null;
    const groups = [
        {
            id: 'automatic',
            label: t('diff.base.automatic'),
            options: automatic === null || !matches(automatic.name) ? [] : [{
                    key: 'automatic', name: automatic.name, base: null, tag: t(automatic.worktree ? 'diff.base.worktree' : 'diff.base.automatic'),
                }],
        },
        {
            id: 'remote',
            label: t('diff.base.remote'),
            // The automatic fork point of a code host's default branch is the same comparison as choosing that branch.
            options: (value?.remote ?? [])
                .filter(branch => matches(branch.name) && (automatic === null || automatic.worktree || branch.name !== automatic.name))
                .map(branch => ({ key: branch.ref, name: branch.name, base: branch })),
        },
        {
            id: 'local',
            label: t('diff.base.local'),
            options: (value?.local ?? []).filter(branch => matches(branch.name))
                .map(branch => ({ key: branch.ref, name: branch.name, base: branch })),
        },
    ].filter(group => group.options.length > 0);
    const first = groups[0]?.options[0];
    const body = branchSearchStatus({ listing, empty: groups.length === 0, retry, className: css.status, t })
        ?? groups.map(group => (_jsxs("div", { role: "group", "aria-label": group.label, children: [group.id !== 'automatic' && _jsx("div", { className: css.label, role: "presentation", children: group.label }), group.options.map((option) => {
                    const selected = (option.base?.ref ?? null) === (chosen?.ref ?? null);
                    return (_jsx(MenuItemButton, { icon: _jsx(IconBranchOutlineRegular, { size: 14 }), current: selected, onSelect: () => { pick(option.base); }, children: _jsxs("span", { className: css.option, children: [_jsx("span", { className: css.name, children: option.name }), option.tag !== undefined && _jsx("span", { className: css.tag, children: option.tag }), selected && _jsx(IconCheckOutlineRegular, { size: 14, className: css.check })] }) }, option.key));
                })] }, group.id)));
    return (_jsx(Menu, { open: shown, portal: true, dense: true, align: "start", className: css.anchor, listClassName: css.menu, onClose: close, anchor: (_jsx(Tooltip, { label: t('diff.base.aria', { base: label }), side: "bottom", portal: true, delayMs: 500, children: _jsxs("button", { type: "button", className: clsx(css.trigger, missing && css.missing), "aria-haspopup": "menu", "aria-expanded": shown, "aria-label": t('diff.base.aria', { base: label }), "data-forge-base": chosen?.ref ?? '', onClick: () => { if (shown)
                    close();
                else
                    setOpen(true); }, children: [missing && _jsx(IconWarningTriangleOutlineRegular, { size: 12, className: css.warning }), _jsx("span", { className: css.triggerName, children: label }), _jsx(IconChevronDownOutlineRegular, { size: 12 })] }) })), children: _jsxs("div", { className: css.root, "data-forge-base-menu": "", children: [_jsx("div", { className: css.search, children: _jsx(Input, { ref: field, className: clsx(css.searchInput), icon: _jsx(IconSearchOutlineRegular, { size: 14 }), value: query, "aria-label": t('diff.base.search'), placeholder: t('diff.base.search'), onChange: (event) => { setQuery(event.target.value); }, onKeyDown: (event) => { searchFieldKeyDown(event, first === undefined ? undefined : () => { pick(first.base); }); } }) }), _jsx("div", { className: css.rows, children: body }), _jsx("div", { className: css.note, children: t('diff.base.note') })] }) }));
}
//# sourceMappingURL=BaseMenu.js.map