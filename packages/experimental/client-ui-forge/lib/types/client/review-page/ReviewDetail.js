import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * The review page's detail of one change request: its header with state, repository, labels, title, author, times, and
 * branches; the ready-or-merge and more actions; and the summary, changes, and chat tabs. The summary shows the
 * description beside the status column.
 */
import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { Button, IconChevronLeftOutlineRegular, IconEllipsisOutlineRegular, IconPanelLeftOutlineRegular, MarkdownText, Menu, StateDot, Tooltip, } from '@deepseek-ai/dsh-client-ui-primitives';
import { ChangeRequestPrimary } from "../ChangeRequestCard.js";
import { formatAgo } from "../format.js";
import { ChangeRequestGlyph } from "../glyphs.js";
import { descriptionMarkdown } from "./review-lists.js";
import { ReviewLabels } from "./ReviewLabels.js";
import { ReviewStatus } from "./ReviewStatus.js";
import { TONE_LABEL, toneOf } from "../status.js";
import css from './ReviewPage.module.css';
/** How long before signed image addresses expire the description is read again, in milliseconds. */
const IMAGE_RENEWAL_MS = 30_000;
const FAILURE = {
    'not-found': 'reviewPage.notFound',
    'unauthenticated': 'change.failure.unauthenticated',
    'rate-limited': 'change.failure.rateLimited',
    'too-large': 'change.failure.unavailable',
    'stale': 'change.failure.unavailable',
    'unsupported': 'change.failure.unavailable',
    'unavailable': 'change.failure.unavailable',
};
const TAB_ORDER = ['summary', 'changes', 'chat'];
/** The description read for one change request, read again when it changes and before its signed images expire. */
function useDescription(url, updatedAt, read) {
    const [attempt, setAttempt] = useState(0);
    const [state, setState] = useState(null);
    const key = `${url}\n${updatedAt ?? ''}\n${attempt}`;
    useEffect(() => {
        const controller = new AbortController();
        void read(url, controller.signal).then((result) => {
            if (controller.signal.aborted)
                return;
            setState(previous => result.ok
                ? { key, description: result.value, failure: null }
                : { key, description: previous?.key.startsWith(`${url}\n`) === true ? previous.description : null, failure: result.error.message });
        });
        return () => { controller.abort(); };
    }, [url, key, read]);
    const expireAt = state?.description?.imagesExpireAt ?? null;
    useEffect(() => {
        if (expireAt === null)
            return;
        const delay = Math.max(0, Date.parse(expireAt) - Date.now() - IMAGE_RENEWAL_MS);
        if (!Number.isFinite(delay))
            return;
        const timer = setTimeout(() => { setAttempt(value => value + 1); }, delay);
        return () => { clearTimeout(timer); };
    }, [expireAt]);
    const current = state !== null && state.key.startsWith(`${url}\n`) ? state : null;
    return { description: current?.description ?? null, failure: current?.failure ?? null, retry: () => { setAttempt(value => value + 1); } };
}
/** The ready-for-review action of an open draft, when the surface offers it. */
function MarkReady({ frame, actions, t }) {
    // One request at a time: the action stays disabled until the previous one settles.
    const [busy, setBusy] = useState(false);
    const { markReady } = actions;
    if (markReady === undefined)
        return null;
    return (_jsx("div", { className: css.primary, children: _jsx(Button, { size: "sm", variant: "outline", className: css.readyAction, disabled: busy, onClick: () => {
                setBusy(true);
                void markReady(frame).finally(() => { setBusy(false); });
            }, children: t('change.markReady') }) }));
}
/** The more-actions menu: open in the browser, copy the link, and read the status again. */
function MoreMenu({ url, actions, t }) {
    const [open, setOpen] = useState(false);
    const items = [
        { id: 'open', label: t('change.view') },
        { id: 'copy', label: t('change.copy') },
        { id: 'refresh', label: t('reviewPage.refresh') },
    ];
    return (_jsx(Menu, { open: open, onClose: () => { setOpen(false); }, portal: true, align: "end", anchor: (_jsx(Tooltip, { label: t('reviewPage.more'), side: "bottom", children: _jsx("button", { type: "button", className: css.iconButton, "aria-label": t('reviewPage.more'), "aria-haspopup": "menu", "aria-expanded": open, onClick: () => { setOpen(!open); }, children: _jsx(IconEllipsisOutlineRegular, { size: 16 }) }) })), items: items, onSelect: (id) => {
            setOpen(false);
            if (id === 'open')
                actions.openLink(url);
            else if (id === 'copy')
                actions.copyLink(url);
            else
                actions.retry();
        } }));
}
/** The summary tab: the description beside the card rows. */
function Summary({ frame, snapshot, description, now, locale, actions, t }) {
    const labels = useMemo(() => ({
        code: {
            copyLabel: t('reviewPage.markdown.copy'),
            copiedLabel: t('reviewPage.markdown.copied'),
            toolbarLabels: { codeLabel: t('reviewPage.markdown.code'), wrapLabel: t('reviewPage.markdown.wrap'), unwrapLabel: t('reviewPage.markdown.unwrap') },
        },
        footnotes: t('reviewPage.markdown.footnotes'),
    }), [t]);
    const read = description.description;
    const markdown = useMemo(() => read === null ? null : descriptionMarkdown(read.body, read.images), [read]);
    const name = t('change.number', { number: frame.ref.number });
    return (_jsxs("div", { className: css.summary, children: [_jsxs("section", { className: css.document, "aria-label": t('reviewPage.description'), children: [_jsx("h3", { className: css.caption, children: t('reviewPage.description') }), markdown === null
                        ? description.failure === null
                            ? _jsx(StateDot, { state: "ongoing" })
                            : (_jsxs("div", { className: css.notice, role: "status", children: [_jsx("span", { children: t('reviewPage.descriptionFailed', { message: description.failure }) }), _jsx(Button, { size: "sm", variant: "outline", onClick: description.retry, children: t('retry') })] }))
                        : markdown.trim() === ''
                            ? _jsx("p", { className: css.muted, children: t('reviewPage.descriptionEmpty') })
                            : _jsx(MarkdownText, { text: markdown, labels: labels, omitHtml: true })] }), _jsx("aside", { className: css.facts, "aria-label": t('reviewPage.status'), children: _jsx(ReviewStatus, { frame: frame, snapshot: snapshot, name: name, now: now, actions: actions, locale: locale, t: t }) })] }));
}
/**
 * Render the detail of one change request.
 * @param props - the change request stream, the tab, actions, and copy.
 * @returns the detail.
 */
export function ReviewDetail({ url, read, tab, onTab, listHidden, onToggleList, onBack, now, locale, actions, readDescription, renderChanges, renderChat, unseenQuotes, t, }) {
    const frame = read.frame;
    const snapshot = frame?.snapshot ?? null;
    const description = useDescription(url, snapshot?.updatedAt ?? null, readDescription);
    const listToggle = (_jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: clsx(css.iconButton, css.backButton), "aria-label": t('reviewPage.back'), onClick: onBack, children: _jsx(IconChevronLeftOutlineRegular, { size: 16 }) }), _jsx(Tooltip, { label: t(listHidden ? 'reviewPage.showList' : 'reviewPage.hideList'), side: "bottom", children: _jsx("button", { type: "button", className: clsx(css.iconButton, css.listToggle), "aria-pressed": !listHidden, "aria-label": t(listHidden ? 'reviewPage.showList' : 'reviewPage.hideList'), onClick: onToggleList, children: _jsx(IconPanelLeftOutlineRegular, { size: 16 }) }) })] }));
    if (frame === undefined || snapshot === null) {
        const failure = frame?.update !== undefined && frame.update !== null && 'failure' in frame.update ? frame.update.failure : undefined;
        let body = _jsx(StateDot, { state: "ongoing" });
        if (read.stopped?.code === 'forgePanel/unrecognized-url') {
            body = _jsxs(_Fragment, { children: [_jsx("p", { className: css.emptyTitle, children: t('reviewPage.unrecognized') }), _jsx("p", { className: css.emptyHint, children: t('reviewPage.unrecognizedHint') })] });
        }
        else if (read.stopped !== null || failure !== undefined) {
            body = (_jsxs(_Fragment, { children: [_jsx("p", { className: css.emptyTitle, children: failure === undefined ? t('reviewPage.loadFailed') : t(FAILURE[failure.code]) }), failure !== undefined && failure.message !== '' && _jsx("p", { className: css.emptyHint, children: failure.message }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", variant: "outline", onClick: read.stopped === null ? actions.retry : read.retry, children: t('retry') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => { actions.openLink(url); }, children: t('change.view') })] })] }));
        }
        return (_jsxs("div", { className: css.detail, "data-forge-review-detail": url, children: [_jsx("div", { className: css.detailBar, children: listToggle }), _jsx("div", { className: css.centered, role: "status", children: body })] }));
    }
    const tone = toneOf(snapshot);
    const { repository, number } = frame.ref;
    const name = t('change.number', { number });
    const created = description.description === null ? undefined : formatAgo(description.description.createdAt, now, t);
    const updated = formatAgo(snapshot.updatedAt, now, t);
    const tabLabel = (value) => value === 'changes'
        ? _jsxs(_Fragment, { children: [t('reviewPage.tab.changes'), _jsx("span", { className: css.added, children: `+${snapshot.additions.toLocaleString(locale)}` }), _jsx("span", { className: css.deleted, children: `−${snapshot.deletions.toLocaleString(locale)}` })] })
        : value === 'summary' ? t('reviewPage.tab.summary')
            : _jsxs(_Fragment, { children: [t('reviewPage.tab.chat'), unseenQuotes > 0 && (_jsx("span", { className: css.tabBadge, "aria-label": t('reviewPage.chatQuotes', { count: unseenQuotes }), children: unseenQuotes }))] });
    return (_jsxs("div", { className: css.detail, "data-forge-review-detail": url, children: [_jsxs("header", { className: css.detailHeader, children: [_jsxs("div", { className: css.detailBar, children: [listToggle, _jsxs("span", { className: css.stateChip, "data-tone": tone, children: [_jsx(ChangeRequestGlyph, { tone: tone, size: 14 }), t(TONE_LABEL[tone])] }), _jsxs("a", { className: css.repository, href: snapshot.url, target: "_blank", rel: "noreferrer", onClick: (event) => { event.preventDefault(); actions.openLink(snapshot.url); }, children: [`${repository.owner}/${repository.name}`, _jsx("span", { className: css.number, children: name })] }), _jsx("span", { className: css.labelsSlot, children: description.description !== null && (_jsx(ReviewLabels, { labels: description.description.labels, truncated: description.description.labelsTruncated, t: t })) }), _jsxs("span", { className: css.headerActions, children: [snapshot.state === 'open' && snapshot.draft
                                        ? _jsx(MarkReady, { frame: frame, actions: actions, t: t })
                                        : _jsx(ChangeRequestPrimary, { entry: frame, snapshot: snapshot, name: name, actions: actions, className: css.primary, t: t }), _jsx(MoreMenu, { url: snapshot.url, actions: actions, t: t })] })] }), _jsx("h1", { className: css.detailTitle, children: snapshot.title }), _jsxs("div", { className: css.detailMeta, children: [snapshot.author !== null && _jsx("span", { children: snapshot.author }), created !== undefined && _jsxs(_Fragment, { children: [_jsx("span", { "aria-hidden": "true", children: "\u00B7" }), _jsx("span", { children: t('reviewPage.created', { time: created }) })] }), updated !== undefined && _jsxs(_Fragment, { children: [_jsx("span", { "aria-hidden": "true", children: "\u00B7" }), _jsx("span", { children: t('reviewPage.updated', { time: updated }) })] }), _jsx("span", { "aria-hidden": "true", children: "\u00B7" }), _jsx("span", { className: css.branches, children: `${snapshot.headBranch} → ${snapshot.baseBranch}` })] }), _jsx("div", { className: css.tabs, role: "tablist", "aria-label": t('reviewPage.tabs'), children: TAB_ORDER.map(value => (_jsx("button", { type: "button", role: "tab", className: css.tab, "aria-selected": tab === value, id: `forge-review-tab-${value}`, "aria-controls": "forge-review-panel", onClick: () => { onTab(value); }, children: tabLabel(value) }, value))) })] }), _jsxs("div", { className: clsx(css.panel, tab !== 'summary' && css.panelFill), role: "tabpanel", id: "forge-review-panel", "aria-labelledby": `forge-review-tab-${tab}`, children: [tab === 'summary' && (_jsx(Summary, { frame: frame, snapshot: snapshot, description: description, now: now, locale: locale, actions: actions, t: t })), _jsx("div", { className: css.changes, hidden: tab !== 'changes', children: renderChanges(frame) }), tab === 'chat' && renderChat(frame)] })] }));
}
//# sourceMappingURL=ReviewDetail.js.map