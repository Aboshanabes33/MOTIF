import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Commit picker of the changes header: every commit, or one commit, or with Shift a run of consecutive commits of a
 * change request or of the local `branch` scope, listed oldest first like the code host's commit list. A run is
 * accepted only when each of its commits has the one listed before it as its first parent.
 */
import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Button, IconCheckOutlineRegular, IconChevronDownOutlineRegular, Menu, MenuItemButton, StateDot, Tooltip, } from '@deepseek-ai/dsh-client-ui-primitives';
import { rangeStart } from "../commit-range.js";
import { formatAgo } from "./format.js";
import css from './CommitMenu.module.css';
/** Characters of a commit object name the picker shows. */
const SHORT = 7;
/**
 * Name the shown commits on the trigger.
 * @param chosen - the shown commits, or null for all of them.
 * @param t - forge panel copy.
 * @returns the label.
 */
export function commitsLabel(chosen, t) {
    if (chosen === null)
        return t('commits.all');
    if (chosen.from === chosen.to)
        return chosen.from.slice(0, SHORT);
    return t('commits.range', { from: chosen.from.slice(0, SHORT), to: chosen.to.slice(0, SHORT) });
}
/**
 * Render the trigger and, while open, the commit list. A click shows one commit; a Shift click shows the commits
 * from the last commit clicked without Shift to the clicked one.
 * @param props - the shown commits, the listing read, the choose action, and copy.
 * @returns the trigger with its portalled menu, or nothing when the source cannot show single commits.
 */
export function CommitMenu({ chosen, visible, list, kept, version, choose, t }) {
    const [open, setOpen] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [rejected, setRejected] = useState(false);
    const [listing, setListing] = useState(null);
    const shift = useRef(false);
    const anchor = useRef(chosen?.from ?? null);
    const loaded = useRef(null);
    const shown = visible && open;
    const key = `${version}\n${String(attempt)}`;
    const current = listing?.key === key ? listing.result : null;
    // The list is read once per version, which also tells whether the source has commits to pick, and again on a retry.
    useEffect(() => {
        if (!visible || loaded.current === key)
            return;
        const controller = new AbortController();
        void list(controller.signal).then((result) => {
            if (controller.signal.aborted)
                return;
            loaded.current = key;
            setListing({ key, result });
        });
        return () => { controller.abort(); };
    }, [visible, key, list]);
    if (current?.ok === true && current.value === null)
        return null;
    const commits = current?.ok === true && current.value !== null ? current.value : null;
    const close = () => {
        setOpen(false);
        setRejected(false);
    };
    const pick = (sha) => {
        if (sha === null || commits === null) {
            close();
            anchor.current = null;
            if (chosen !== null)
                choose(null);
            return;
        }
        const order = commits.commits.map(commit => commit.sha);
        const start = shift.current && anchor.current !== null && order.includes(anchor.current) ? anchor.current : sha;
        const [from, to] = order.indexOf(start) <= order.indexOf(sha) ? [start, sha] : [sha, start];
        // Two ends cannot name a run that leaves the first-parent line, so the menu stays open and says why.
        if (rangeStart(commits.commits, { from, to }) === 'not-linear') {
            setRejected(true);
            return;
        }
        close();
        if (!shift.current || start === sha)
            anchor.current = sha;
        if (from !== chosen?.from || to !== chosen.to)
            choose({ from, to });
    };
    const inChosen = (index) => {
        if (chosen === null || commits === null)
            return false;
        const order = commits.commits.map(commit => commit.sha);
        return index >= order.indexOf(chosen.from) && index <= order.indexOf(chosen.to) && order.includes(chosen.from);
    };
    let body;
    if (current === null) {
        body = _jsxs("div", { className: css.status, role: "status", children: [_jsx(StateDot, { state: "ongoing" }), t('commits.loading')] });
    }
    else if (!current.ok || commits === null) {
        body = (_jsxs("div", { className: css.status, role: "status", children: [_jsx("span", { children: t('commits.failed') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => { setAttempt(count => count + 1); }, children: t('retry') })] }));
    }
    else {
        const now = Date.now();
        body = _jsxs(_Fragment, { children: [_jsx(MenuItemButton, { current: chosen === null, onSelect: () => { pick(null); }, children: _jsxs("span", { className: css.option, children: [_jsx("span", { className: css.allTitle, children: t('commits.all') }), _jsx("span", { className: css.meta, children: t('commits.count', { count: commits.commits.length }) }), chosen === null && _jsx(IconCheckOutlineRegular, { size: 14, className: css.check })] }) }), commits.commits.length > 0 && _jsx("div", { className: css.label, role: "presentation", children: t('commits.shiftHint') }), commits.commits.map((commit, index) => {
                    const selected = inChosen(index);
                    return (_jsx(MenuItemButton, { current: selected, onSelect: () => { pick(commit.sha); }, children: _jsxs("span", { className: css.option, "data-forge-commit": commit.sha, children: [_jsx("span", { className: css.sha, children: commit.sha.slice(0, SHORT) }), _jsx("span", { className: css.title, children: commit.title }), _jsx("span", { className: css.meta, children: formatAgo(commit.authoredAt, now, t) ?? '' }), _jsx("span", { className: clsx(css.check, !selected && css.unchecked), children: _jsx(IconCheckOutlineRegular, { size: 14 }) })] }) }, commit.sha));
                }), commits.truncated && (_jsx("div", { className: css.note, children: t(kept === 'oldest' ? 'commits.truncatedOldest' : 'commits.truncatedNewest', { count: commits.commits.length }) }))] });
    }
    const label = commitsLabel(chosen, t);
    return (_jsxs(Menu, { open: shown, portal: true, dense: true, align: "end", className: css.anchor, listClassName: css.menu, onClose: close, anchor: (_jsx(Tooltip, { label: t('commits.aria', { commits: label }), side: "bottom", portal: true, delayMs: 500, children: _jsxs("button", { type: "button", className: clsx(css.trigger, chosen !== null && css.chosen), "aria-haspopup": "menu", "aria-expanded": shown, "aria-label": t('commits.aria', { commits: label }), "data-forge-commits": chosen === null ? '' : `${chosen.from}..${chosen.to}`, onClick: () => { setOpen(value => !value); setRejected(false); }, children: [_jsx("span", { className: css.triggerName, children: label }), _jsx(IconChevronDownOutlineRegular, { size: 12 })] }) })), children: [_jsx("div", { className: css.rows, "data-forge-commit-menu": "", onClickCapture: (event) => { shift.current = event.shiftKey; }, onKeyDownCapture: (event) => { shift.current = event.shiftKey; }, children: body }), rejected && _jsx("div", { className: css.rejected, role: "status", children: t('commits.notLinear') })] }));
}
//# sourceMappingURL=CommitMenu.js.map