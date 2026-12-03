import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Plain-text comment editor for a frozen selection in either review tab. */
import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Button, IconChevronDownOutlineRegular, Menu, MenuItemButton } from '@deepseek-ai/dsh-client-ui-primitives';
import { INPUT_QUOTE_COPY, reviewRange, settleQuote } from "./review.js";
import css from './ReviewComposer.module.css';
/**
 * Render a primary action with an optional second action in its menu.
 * @param props - the main action, the optional menu action, the menu's name, and availability.
 * @returns the split button.
 */
export function SplitAction({ disabled, label, run, menuLabel, menu, other }) {
    const [open, setOpen] = useState(false);
    return _jsxs("div", { className: css.gitAction, children: [_jsx(Button, { size: "sm", variant: "primary", className: clsx(other !== undefined && css.gitMain), disabled: disabled, onClick: run, children: label }), other !== undefined && _jsx(Menu, { open: open && !disabled, portal: true, dense: true, align: "end", autoFocus: true, onClose: () => { setOpen(false); }, anchor: _jsx(Button, { size: "sm", variant: "primary", className: clsx(css.gitArrow), disabled: disabled, "aria-haspopup": "menu", "aria-expanded": open && !disabled, "aria-label": menuLabel, onClick: () => { setOpen(value => !value); }, children: _jsx(IconChevronDownOutlineRegular, { size: 14 }) }), children: _jsx(MenuItemButton, { onSelect: () => { setOpen(false); menu(); }, children: other }) })] });
}
/**
 * Render the line range, plain-text editor, and explicitly named destinations.
 * @param props - frozen selection, actions, cancellation, and localized copy.
 * @returns the inline comment form.
 */
export function ReviewComposer({ selection, actions, close, visible = true, t }) {
    // The native field owns draft text; only action availability invalidates the surrounding diff's React tree.
    const body = useRef(selection.comment.body);
    const [empty, setEmpty] = useState(body.current.trim() === '');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const copy = actions.quoteCopy ?? INPUT_QUOTE_COPY;
    const running = useRef(false);
    const input = useRef(null);
    useEffect(() => { input.current?.focus(); }, []);
    const comment = () => ({ ...selection, comment: { ...selection.comment, body: body.current } });
    const range = reviewRange(selection.comment);
    /** Send the comment to the code host, closing the form once it is taken and keeping its text otherwise. */
    const send = async (destination) => {
        if (running.current || destination === undefined)
            return;
        running.current = true;
        setBusy(true);
        setError(null);
        try {
            const failure = await destination(comment());
            if (failure === undefined)
                close();
            else
                setError(failure);
        }
        catch (_error) {
            setError(t('review.unknown'));
        }
        finally {
            running.current = false;
            setBusy(false);
        }
    };
    return (_jsxs("section", { className: css.root, "aria-label": t('review.range', { range }), "data-forge-comment": `${selection.comment.side}${selection.comment.startLine}-${selection.comment.endLine}`, children: [_jsx("div", { className: css.title, children: t('review.range', { range }) }), _jsx("textarea", { ref: input, className: css.input, rows: 3, defaultValue: selection.comment.body, disabled: busy, "aria-label": t('review.comment'), placeholder: t('review.comment'), onChange: (event) => {
                    body.current = event.target.value;
                    const nextEmpty = body.current.trim() === '';
                    if (nextEmpty !== empty)
                        setEmpty(nextEmpty);
                    if (error !== null)
                        setError(null);
                } }), error !== null && _jsx("div", { className: css.error, role: "alert", children: error }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", className: clsx(css.cancel), disabled: busy, onClick: close, children: t('review.cancel') }), _jsx(Button, { size: "sm", variant: actions.queue === undefined ? 'primary' : 'outline', disabled: busy || empty, onClick: () => {
                            const selected = comment();
                            settleQuote(actions.addToInput(selected), (accepted) => {
                                if (accepted) {
                                    actions.onQuoted?.(selected);
                                    close();
                                }
                                else
                                    setError(t(copy.failed));
                            });
                        }, children: t(copy.add) }), actions.renderActions?.({
                        selection: {
                            path: selection.comment.path, side: selection.comment.side,
                            startLine: selection.comment.startLine, endLine: selection.comment.endLine,
                        },
                        empty,
                        busy,
                        send: (deliver) => { void send(async () => await deliver(body.current)); },
                    }), visible && actions.queue !== undefined && _jsx(SplitAction, { disabled: busy || actions.publishingBlocked === true || empty, label: t(busy ? 'review.publishing' : actions.reviewStarted === true ? 'review.queue' : 'review.startReview'), run: () => { void send(actions.queue); }, menuLabel: t('review.hostActions'), other: actions.publish === undefined ? undefined : t('review.publish'), menu: () => { void send(actions.publish); } }), actions.queue === undefined && actions.publish !== undefined && _jsx(Button, { size: "sm", variant: "primary", disabled: busy || actions.publishingBlocked === true || empty, onClick: () => { void send(actions.publish); }, children: t('review.publish') })] })] }));
}
//# sourceMappingURL=ReviewComposer.js.map