import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * The review page's list column: the search box that also opens a pasted change request link, the repository filter,
 * and one foldable section per list with its items, empty state, and failure.
 */
import { useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Button, HoverCard, IconCheckOutlineRegular, IconChevronDownOutlineRegular, IconFlatListOutlineRegular, IconFolderCloseRegular, IconLayersOutlineRegular, IconSearchOutlineRegular, IconSlidersTwoOutlineRegular, IconUserOutlineRegular, IconUsersOutlineRegular, Input, MarqueeText, Menu, Tooltip, useHoverMarquee, } from '@deepseek-ai/dsh-client-ui-primitives';
import { TextSearchIndex } from '@deepseek-ai/dsh-util-text-search';
import { formatAgo, formatShortAgo } from "../format.js";
import { ChangeRequestGlyph } from "../glyphs.js";
import { RefreshGlyph } from "../RefreshGlyph.js";
import { mergeRepositories, pastedUrl, reviewHint, reviewRepositories, reviewSearchKeys, reviewSections, summaryTone, } from "./review-lists.js";
import loading from '../ChangesLoading.module.css';
import css from './ReviewPage.module.css';
const SECTION = {
    'review-requested': 'reviewPage.section.reviewRequested',
    'authored': 'reviewPage.section.authored',
    'involved': 'reviewPage.section.involved',
};
/**
 * A submenu row's label with the tick a chosen row shows, since a submenu does not mark its own choice.
 * @param text - the row's text.
 * @param chosen - whether the row is the current choice.
 * @returns the label.
 */
function chosenLabel(text, chosen) {
    return (_jsxs("span", { className: css.menuRow, "data-chosen": chosen ? '' : undefined, children: [_jsx("span", { children: text }), chosen && _jsx(IconCheckOutlineRegular, { size: 14, className: css.menuCheck })] }));
}
/** The view menu, laid out like the Session list's: the list view, the repository the lists are read in, and whether team requests show. */
function FilterMenu({ frame, repository, repositories, directOnly, view, onScope, onToggleDirect, onView, t }) {
    const [open, setOpen] = useState(false);
    const chosen = repository === null ? null : `${repository.owner}/${repository.name}`;
    // Lists read in one repository name only that one, so the menu offers the repositories remembered from the lists of
    // every repository, with those the shown lists name and the chosen one, which stays offered while its lists are empty.
    const offered = mergeRepositories(repositories, reviewRepositories(frame), repository === null ? [] : [repository]);
    // Before any list of every repository was read, the offer is still growing.
    const reading = repositories.length === 0 && (frame === undefined || frame.reading);
    const items = [
        { type: 'label', id: 'view', text: t('reviewPage.filter.view') },
        { id: 'view:detailed', label: t('reviewPage.filter.detailed'), icon: _jsx(IconLayersOutlineRegular, {}) },
        { id: 'view:compact', label: t('reviewPage.filter.compact'), icon: _jsx(IconFlatListOutlineRegular, {}) },
        { type: 'separator', id: 'repository-separator' },
        { type: 'label', id: 'repository-label', text: t('reviewPage.filter.repository') },
        {
            id: 'repository',
            icon: _jsx(IconFolderCloseRegular, {}),
            label: (_jsxs("span", { className: css.menuRow, children: [_jsx("span", { children: t('reviewPage.filter.repository') }), _jsx("span", { className: css.menuValue, children: chosen ?? t('reviewPage.filter.allRepositories') })] })),
            submenu: [
                { id: 'repo:', label: chosenLabel(t('reviewPage.filter.allRepositories'), chosen === null) },
                { type: 'separator', id: 'repo-separator' },
                ...offered.map(item => `${item.owner}/${item.name}`).map(name => ({ id: `repo:${name}`, label: chosenLabel(name, name === chosen) })),
                ...reading ? [{ type: 'label', id: 'repo-reading', text: t('reviewPage.loading') }] : [],
            ],
        },
        { type: 'separator', id: 'requests-separator' },
        { type: 'label', id: 'requests', text: t('reviewPage.filter.requests') },
        { id: 'requests:all', label: t('reviewPage.filter.teamRequests'), icon: _jsx(IconUsersOutlineRegular, {}) },
        { id: 'requests:direct', label: t('reviewPage.filter.directOnly'), icon: _jsx(IconUserOutlineRegular, {}) },
    ];
    const active = repository !== null || directOnly;
    return (_jsx(Menu, { open: open, onClose: () => { setOpen(false); }, portal: true, dense: true, align: "end", submenuBackLabel: t('reviewPage.filter.back'), anchor: (_jsx(Tooltip, { label: t('reviewPage.filter'), side: "bottom", children: _jsx("button", { type: "button", className: clsx(css.iconButton, active && css.iconButtonActive), "aria-label": t('reviewPage.filter'), "aria-haspopup": "menu", "aria-expanded": open, onClick: () => { setOpen(!open); }, children: _jsx(IconSlidersTwoOutlineRegular, { size: 16 }) }) })), items: items, selectedIds: [`view:${view}`, `repo:${chosen ?? ''}`, directOnly ? 'requests:direct' : 'requests:all'], onSelect: (id) => {
            setOpen(false);
            if (id === 'view:detailed' || id === 'view:compact')
                onView(id === 'view:compact' ? 'compact' : 'detailed');
            else if (id === 'requests:all' || id === 'requests:direct') {
                if ((id === 'requests:direct') !== directOnly)
                    onToggleDirect();
            }
            else {
                // Menu never selects a submenu parent, so every remaining row is a `repo:` row.
                const [owner = '', name = ''] = id.slice('repo:'.length).split('/');
                onScope(id === 'repo:' ? null : { owner, name });
            }
        } }));
}
/** The closing issues of an item: the first issue's number, and how many more. */
function Issues({ item, t }) {
    const [first] = item.summary.closingIssues;
    if (first === undefined)
        return null;
    const more = item.summary.closingIssues.length - 1 + (item.summary.closingIssuesTruncated ? 1 : 0);
    return (_jsxs(_Fragment, { children: [_jsx("span", { "aria-hidden": "true", children: "\u00B7" }), _jsxs("span", { className: css.itemIssues, children: [_jsx("span", { "aria-hidden": "true", children: "\u2299" }), t('change.number', { number: first.number }), more > 0 && _jsx("span", { children: t(item.summary.closingIssuesTruncated ? 'reviewPage.issuesMoreTruncated' : 'reviewPage.issuesMore', { count: more }) })] })] }));
}
/** The meta line of an item: its name, author, update time, the issues it closes, and what follows them. */
function ItemMeta({ item, name, ago, children, t }) {
    const { author } = item.summary;
    return (_jsxs("span", { className: css.itemMeta, children: [_jsx("span", { children: name }), author !== null && _jsxs(_Fragment, { children: [_jsx("span", { "aria-hidden": "true", children: "\u00B7" }), _jsx("span", { className: css.ellipsis, children: author.login })] }), ago !== undefined && _jsxs(_Fragment, { children: [_jsx("span", { "aria-hidden": "true", children: "\u00B7" }), _jsx("span", { children: ago })] }), _jsx(Issues, { item: item, t: t }), children] }));
}
/** What the hover card of a compact item shows: the full title and every fact the detailed item names. */
function CompactDetails({ item, filter, qualified, now, t }) {
    const { summary } = item;
    const { repository, number } = summary.ref;
    const hint = reviewHint(summary, filter);
    const ago = formatAgo(summary.updatedAt, now, t);
    return (_jsxs("span", { className: css.compactCard, children: [_jsx("span", { className: css.compactCardTitle, children: summary.title }), _jsx(ItemMeta, { item: item, name: qualified ? `${repository.owner}/${repository.name}#${number}` : t('change.number', { number }), ago: ago, t: t }), hint !== undefined && _jsx("span", { className: css.itemHint, "data-tone": hint.tone, children: t(hint.key, hint.params) })] }));
}
/** One listed change request on one line: its glyph, its title, which marquees while hovered, and its update time. */
function CompactItem({ item, filter, selected, qualified, now, onSelect, t }) {
    const { summary } = item;
    const title = useRef(null);
    const marquee = useHoverMarquee(title);
    const checks = summary.checksRollup === 'none' ? undefined : summary.checksRollup;
    const time = formatShortAgo(summary.updatedAt, now, t);
    return (_jsx("li", { children: _jsx(HoverCard, { grouped: true, openDelayMs: 800, copyText: summary.title, copyLabel: t('reviewPage.copyTitle'), copiedLabel: t('toast.copied'), content: _jsx(CompactDetails, { item: item, filter: filter, qualified: qualified, now: now, t: t }), anchor: (_jsxs("button", { type: "button", className: css.compactItem, "aria-current": selected ? 'true' : undefined, "data-forge-review-item": summary.url, onPointerEnter: marquee.onPointerEnter, onPointerLeave: marquee.onPointerLeave, onClick: () => { onSelect(summary.url); }, children: [_jsx("span", { className: css.compactGlyph, children: _jsx(ChangeRequestGlyph, { tone: summaryTone(summary), checks: checks, size: 16 }) }), _jsx(MarqueeText, { ref: title, className: css.compactTitle, children: summary.title }), time !== undefined && _jsx("span", { className: css.compactTime, children: time })] })) }) }));
}
/** One listed change request. */
function Item({ item, filter, selected, qualified, now, onSelect, t }) {
    const { summary } = item;
    const { repository, number } = summary.ref;
    const hint = reviewHint(summary, filter);
    const ago = formatAgo(summary.updatedAt, now, t);
    const checks = summary.checksRollup === 'none' ? undefined : summary.checksRollup;
    return (_jsx("li", { children: _jsxs("button", { type: "button", className: css.item, "aria-current": selected ? 'true' : undefined, "data-forge-review-item": summary.url, onClick: () => { onSelect(summary.url); }, children: [_jsx("span", { className: css.itemGlyph, children: _jsx(ChangeRequestGlyph, { tone: summaryTone(summary), checks: checks, size: 16 }) }), _jsxs("span", { className: css.itemText, children: [_jsx("span", { className: css.itemTitle, children: summary.title }), _jsx(ItemMeta, { item: item, name: qualified ? `${repository.name}#${number}` : t('change.number', { number }), ago: ago, t: t, children: hint !== undefined && _jsxs(_Fragment, { children: [_jsx("span", { "aria-hidden": "true", children: "\u00B7" }), _jsx("span", { className: css.itemHint, "data-tone": hint.tone, children: t(hint.key, hint.params) })] }) })] })] }) }));
}
/** A section's failure: the sign-in command for an unauthenticated GitHub host, otherwise the reason. */
function SectionFailure({ section, copyText, t }) {
    if (section.failure === null)
        return null;
    const { host, forge, failure } = section.failure;
    if (failure.code === 'unauthenticated') {
        const command = forge === 'github' ? `gh auth login --hostname ${host}` : undefined;
        return (_jsxs("div", { className: css.notice, role: "status", children: [_jsx("span", { children: t('reviewPage.signIn', { host }) }), command !== undefined && (_jsxs("span", { className: css.noticeCommand, children: [_jsx("code", { children: command }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => { copyText(command); }, children: t('signin.copy') })] }))] }));
    }
    if (failure.code === 'rate-limited')
        return _jsx("div", { className: css.notice, role: "status", children: t('change.failure.rateLimited') });
    return _jsx("div", { className: css.notice, role: "status", children: t('reviewPage.listFailed', { host, message: failure.message }) });
}
/**
 * Bar widths of the skeleton rows, in percent of a row's text column: the title's first line, its second line or 0
 * for a one-line title, and the meta line.
 */
const SKELETON_ROWS = [
    { title: 94, wrapped: 46, meta: 38 },
    { title: 82, wrapped: 0, meta: 45 },
    { title: 97, wrapped: 63, meta: 33 },
    { title: 71, wrapped: 0, meta: 41 },
    { title: 90, wrapped: 35, meta: 48 },
    { title: 86, wrapped: 57, meta: 36 },
];
/**
 * Listed change requests drawn as skeletons while a list is read, laid out as the rows of the reader's view. They
 * carry no text and are hidden from assistive technology; the caller marks the busy region.
 */
function SkeletonItems({ view, count }) {
    return (_jsx("div", { "aria-hidden": "true", "data-forge-review-skeleton": view, children: SKELETON_ROWS.slice(0, count).map((row, index) => view === 'compact'
            ? (_jsxs("div", { className: css.skeletonCompact, children: [_jsx("span", { className: clsx(loading.fill, css.skeletonGlyph) }), _jsx("span", { className: css.skeletonText, children: _jsx("span", { className: clsx(loading.fill, css.skeletonBar), style: { width: `${row.title}%` } }) }), _jsx("span", { className: clsx(loading.fill, css.skeletonTime) })] }, index))
            : (_jsxs("div", { className: css.skeletonItem, children: [_jsx("span", { className: clsx(loading.fill, css.skeletonGlyph) }), _jsxs("span", { className: css.skeletonText, children: [_jsx("span", { className: clsx(loading.fill, css.skeletonBar), style: { width: `${row.title}%` } }), row.wrapped > 0 && _jsx("span", { className: clsx(loading.fill, css.skeletonBar), style: { width: `${row.wrapped}%` } }), _jsx("span", { className: clsx(loading.fill, css.skeletonBar, css.skeletonMeta), style: { width: `${row.meta}%` } })] })] }, index))) }));
}
/**
 * Render the list column.
 * @param props - the latest frame, the reader's choices, and their handlers.
 * @returns the column.
 */
export function ReviewList(props) {
    const { frame, stopped, selected, query, folded, refreshing, now, view } = props;
    const { onSelect, onSearch, onFold, onRefresh, onRetry, copyText, t } = props;
    const { directOnly } = props;
    // Each section with its search index, rebuilt when the lists change; a blank search returns a list as built.
    const sections = useMemo(() => reviewSections(frame, directOnly).map(section => ({ section, index: new TextSearchIndex(section.items ?? [], reviewSearchKeys) })), [frame, directOnly]);
    const pasted = pastedUrl(query);
    const qualified = reviewRepositories(frame).length > 1;
    let body;
    if (stopped !== null && frame === undefined) {
        body = (_jsxs("div", { className: css.centered, role: "status", children: [_jsx("span", { children: t('reviewPage.streamFailed') }), _jsx(Button, { size: "sm", variant: "outline", onClick: onRetry, children: t('retry') })] }));
    }
    else if (frame === undefined) {
        body = (_jsxs("div", { "aria-busy": "true", "aria-label": t('reviewPage.loading'), children: [_jsx("div", { className: css.skeletonHeader, "aria-hidden": "true", children: _jsx("span", { className: clsx(loading.fill, css.skeletonHeading) }) }), _jsx(SkeletonItems, { view: view, count: SKELETON_ROWS.length })] }));
    }
    else if (sections.length === 0) {
        body = (_jsxs("div", { className: css.empty, children: [_jsx("p", { className: css.emptyTitle, children: t('reviewPage.noHosts') }), _jsx("p", { className: css.emptyHint, children: t('reviewPage.noHostsHint') })] }));
    }
    else {
        body = sections.map(({ section, index }) => {
            const title = t(SECTION[section.filter]);
            const open = folded[section.filter] !== true;
            const shown = index.search(query);
            return (_jsxs("section", { className: css.section, "data-forge-review-section": section.filter, children: [_jsxs("button", { type: "button", className: css.sectionHeader, "aria-expanded": open, onClick: () => { onFold(section.filter); }, children: [_jsx(IconChevronDownOutlineRegular, { size: 12, className: clsx(css.chevron, !open && css.chevronClosed) }), _jsx("span", { className: css.sectionTitle, children: title }), section.items !== null && _jsx("span", { className: css.sectionCount, children: section.total.toLocaleString() })] }), open && _jsxs(_Fragment, { children: [_jsx(SectionFailure, { section: section, copyText: copyText, t: t }), section.items === null
                                ? section.failure === null && _jsx("div", { "aria-busy": "true", children: _jsx(SkeletonItems, { view: view, count: 3 }) })
                                : shown.length === 0
                                    ? _jsx("p", { className: css.sectionEmpty, children: t(query.trim() === '' ? 'reviewPage.empty.section' : 'reviewPage.empty.search') })
                                    : (_jsx("ul", { className: css.items, "data-view": view, children: shown.map((item) => {
                                            const Row = view === 'compact' ? CompactItem : Item;
                                            return _jsx(Row, { item: item, filter: section.filter, selected: item.summary.url === selected, qualified: qualified, now: now, onSelect: onSelect, t: t }, item.summary.url);
                                        }) })), section.truncated && query.trim() === '' && (_jsx("p", { className: css.sectionMore, children: t('reviewPage.truncated', { count: section.total - shown.length }) }))] })] }, section.filter));
        });
    }
    return (_jsxs("div", { className: css.list, "data-forge-review-list": "", children: [_jsxs("div", { className: css.listHeader, children: [_jsx("h2", { className: css.listTitle, children: t('reviewPage.title') }), _jsx(Tooltip, { label: t('reviewPage.refresh'), side: "bottom", children: _jsx("button", { type: "button", className: css.iconButton, "aria-label": t('reviewPage.refresh'), "aria-disabled": refreshing, onClick: onRefresh, children: _jsx(RefreshGlyph, { busy: refreshing || frame?.reading === true, size: 16 }) }) }), _jsx(FilterMenu, { ...props })] }), _jsx("div", { className: css.search, children: _jsx(Input, { icon: _jsx(IconSearchOutlineRegular, { size: 16 }), value: query, placeholder: t('reviewPage.search'), "aria-label": t('reviewPage.search'), onChange: (event) => { onSearch(event.target.value); }, onKeyDown: (event) => {
                        if (event.key === 'Enter' && pasted !== undefined)
                            onSelect(pasted);
                        if (event.key === 'Escape' && query !== '')
                            onSearch('');
                    } }) }), _jsxs("div", { className: css.listBody, children: [pasted !== undefined && (_jsx("button", { type: "button", className: css.openUrl, onClick: () => { onSelect(pasted); }, children: t('reviewPage.openUrl', { url: pasted }) })), body] })] }));
}
//# sourceMappingURL=ReviewList.js.map