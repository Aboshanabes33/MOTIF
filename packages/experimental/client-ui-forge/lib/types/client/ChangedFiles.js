import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Changed-file navigation shared by the toolbar menu and wide diff pane, with a disclosure column on every row. */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { FileTypeIcon, IconChevronDownOutlineRegular, IconFolderCloseRegular, Input, MarqueeText, Menu, Tooltip, useHoverMarquee, } from '@deepseek-ai/dsh-client-ui-primitives';
import { Counts } from "./DiffFile.js";
import { changedFileTree, filesInTreeOrder, filterFileTree, viewedNodes } from "./file-tree.js";
import css from './ChangedFiles.module.css';
const NONE_VIEWED = new Set();
function Rows({ nodes, depth, done, props }) {
    return nodes.map(node => _jsx(Row, { node: node, depth: depth, done: done, props: props }, node.path));
}
/**
 * One file or directory of the tree. The tree already shows each row's directory, so only a renamed file
 * names its paths in a tooltip; a name the row clips crawls into view while the pointer rests on the row.
 */
function Row({ node, depth, done, props }) {
    const { state, toggle, jump, menu, threadCounts, t } = props;
    const nameRef = useRef(null);
    const marquee = useHoverMarquee(nameRef);
    const directory = node.kind === 'directory';
    const expanded = directory && (state.query.trim() !== '' || state.collapsed[node.path] !== true);
    const threads = node.kind === 'file' ? threadCounts?.get(node.path) ?? 0 : 0;
    const renamed = node.kind === 'file' && node.file.previousPath !== null
        ? t('diff.renamedPath', { from: node.file.previousPath, path: node.path }) : null;
    const viewed = done.has(node.path);
    const button = (_jsxs("button", { type: "button", role: menu ? 'menuitem' : undefined, className: clsx(css.row, !directory && state.selected === node.path && css.selected, viewed && css.viewed), style: { paddingInlineStart: `${8 + depth * 14}px` }, "aria-label": renamed ?? node.path, "aria-expanded": directory ? expanded : undefined, "aria-description": viewed ? t(directory ? 'viewed.directory' : 'viewed.label') : undefined, "data-viewed": viewed ? '' : undefined, "aria-current": !directory && state.selected === node.path ? 'true' : undefined, ...marquee, onKeyDown: (event) => {
            if (!directory || !['ArrowLeft', 'ArrowRight'].includes(event.key))
                return;
            event.preventDefault();
            if ((event.key === 'ArrowRight') !== expanded)
                toggle(node.path);
        }, onClick: (event) => { if (directory) {
            event.stopPropagation();
            toggle(node.path);
        }
        else
            jump(node.path); }, children: [_jsx("span", { className: css.chevron, "aria-hidden": "true", children: directory && _jsx(IconChevronDownOutlineRegular, { size: 12, className: clsx(!expanded && css.collapsed) }) }), directory ? _jsx(IconFolderCloseRegular, { size: 14 }) : _jsx(FileTypeIcon, { path: node.path, size: 14 }), _jsx(MarqueeText, { ref: nameRef, className: css.name, "data-forge-tree-name": "", children: node.name }), threads > 0 && (_jsx(Tooltip, { label: t('thread.treeCount', { count: threads }), portal: true, side: "bottom", delayMs: 500, children: _jsx("span", { className: css.threads, children: threads }) })), node.kind === 'file' && _jsx(Counts, { file: node.file, t: t })] }));
    return _jsxs("div", { children: [renamed === null ? button : _jsx(Tooltip, { label: renamed, portal: true, side: "left", delayMs: 500, children: button }), node.kind === 'directory' && expanded && _jsx(Rows, { nodes: node.children, depth: depth + 1, done: done, props: props })] });
}
/**
 * Scroll only the row container to show a row that is not wholly visible; a visible row stays where it is.
 * `scrollIntoView` would also scroll every scrollable ancestor, moving the menu card or the page behind it, and
 * its `container` option is not yet supported widely enough, so the offset is measured here.
 * @param container - the scrolling rows.
 * @param row - the row to show.
 * @param align - `center` places the row mid-view with its neighbors; `nearest` scrolls by the least distance.
 */
function revealRow(container, row, align) {
    const top = container.getBoundingClientRect().top + container.clientTop;
    const bottom = top + container.clientHeight;
    const box = row.getBoundingClientRect();
    if (box.top >= top && box.bottom <= bottom)
        return;
    if (align === 'center')
        container.scrollTop += (box.top + box.bottom - top - bottom) / 2;
    else
        container.scrollTop += box.top < top ? box.top - top : box.bottom - bottom;
}
/**
 * Render searchable directory navigation without reading file contents.
 * @param props - changed files, per-tab choices, navigation actions, and localized copy.
 * @returns the search field and matching branches.
 */
export function ChangedFiles(props) {
    const tree = useMemo(() => changedFileTree(props.files), [props.files]);
    const nodes = useMemo(() => filterFileTree(tree, props.state.query), [tree, props.state.query]);
    const order = useMemo(() => filesInTreeOrder(tree), [tree]);
    const done = useMemo(() => viewedNodes(tree, props.viewed ?? NONE_VIEWED), [tree, props.viewed]);
    const selectedIndex = order.findIndex(file => file.path === props.state.selected);
    const rows = useRef(null);
    const query = useRef(props.state.query);
    // A changed filter shows its results from the top.
    useLayoutEffect(() => {
        if (query.current === props.state.query)
            return;
        query.current = props.state.query;
        const container = rows.current;
        /* v8 ignore next -- the ref is attached before layout effects run. */
        if (container === null)
            return;
        container.scrollTop = 0;
    }, [props.state.query]);
    const mounted = useRef(false);
    // The toolbar menu mounts these rows at the top on every opening, so mounting centers the selected file. Later, a
    // file step in the diff, or files arriving or reordering around a selection, scrolls by the least distance; a
    // refresh that keeps the selected file's position leaves the reader's scroll alone.
    useLayoutEffect(() => {
        const align = mounted.current ? 'nearest' : 'center';
        mounted.current = true;
        const container = rows.current;
        const row = container?.querySelector('[aria-current="true"]');
        if (container == null || row == null)
            return;
        revealRow(container, row, align);
    }, [props.state.selected, selectedIndex]);
    return _jsxs("div", { className: css.root, "data-forge-file-tree": "", children: [_jsx("div", { className: css.search, children: _jsx(Input, { className: clsx(css.searchInput), "aria-label": props.t('diff.filterFiles'), placeholder: props.t('diff.filterFiles'), value: props.state.query, onChange: (event) => { props.filter(event.target.value); }, onKeyDown: (event) => { if (['Home', 'End', 'ArrowLeft', 'ArrowRight'].includes(event.key))
                        event.stopPropagation(); } }) }), _jsx("div", { ref: rows, className: css.rows, children: nodes.length === 0 ? _jsx("div", { className: css.empty, children: props.t('diff.noMatchingFiles') }) : _jsx(Rows, { nodes: nodes, depth: 0, done: done, props: props }) })] });
}
/**
 * Open directory navigation through the existing files toolbar entry.
 * @param props - navigator data, whether its owning tab is visible, and whether the files are still being read, when
 * the entry names no count.
 * @returns the toolbar entry and its portalled menu.
 */
export function ChangedFilesMenu({ visible, loading = false, ...props }) {
    const [open, setOpen] = useState(false);
    return _jsx(Menu, { open: visible && open, portal: true, dense: true, align: "start", className: css.anchor, listClassName: css.menu, onClose: () => { setOpen(false); }, anchor: _jsxs("button", { type: "button", className: css.trigger, "aria-haspopup": "menu", "aria-expanded": visible && open, disabled: props.files.length === 0, onClick: () => { setOpen(value => !value); }, children: [_jsx("span", { className: css.triggerLabel, children: loading ? props.t('diff.allFilesLoading') : props.t('diff.allFiles', { count: props.files.length }) }), _jsx(IconChevronDownOutlineRegular, { size: 12, className: css.triggerChevron })] }), children: _jsx(ChangedFiles, { ...props, menu: true, jump: (path) => { setOpen(false); props.jump(path); } }) });
}
//# sourceMappingURL=ChangedFiles.js.map