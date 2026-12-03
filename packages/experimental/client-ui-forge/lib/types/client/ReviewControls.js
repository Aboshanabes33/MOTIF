import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Review controls of the changes toolbar: the lens that keeps the files of one review layer, as a full-width
 * radio group above the file tree or as a menu where no tree shows; the switch that hides test files; and the
 * share of shown files the reader marked viewed. The thread list shares the segmented radio group.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { IconChevronDownOutlineRegular, Menu, Switch, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './ReviewControls.module.css';
/** Lenses in display order. */
export const LENSES = ['all', 'interface', 'implementation', 'test'];
const LENS_LABEL = {
    all: 'lens.all',
    interface: 'lens.interface',
    implementation: 'lens.implementation',
    test: 'lens.test',
};
/**
 * Render a radio group whose segments share its width, each with a count after its label; arrow keys, Home, and End
 * move between enabled segments. Segments are equally wide, or as wide as their labels with the rest shared equally.
 * Without shown counts, a segment keeps its count in its accessible name and its hover text.
 * @param props - the segments, the chosen value, the choose action, the group's localized accessible name, how segments
 * size, and whether counts show.
 * @returns the radio group.
 */
export function SegmentedChoice({ segments, value, choose, label, sizing = 'equal', counted = true }) {
    const group = useRef(null);
    const enabled = segments.filter(segment => segment.disabledTip === null).map(segment => segment.value);
    const move = (event) => {
        const at = enabled.indexOf(value);
        let next;
        switch (event.key) {
            case 'ArrowLeft':
            case 'ArrowUp':
                next = enabled[(at + enabled.length - 1) % enabled.length];
                break;
            case 'ArrowRight':
            case 'ArrowDown':
                next = enabled[(at + 1) % enabled.length];
                break;
            case 'Home':
                next = enabled[0];
                break;
            case 'End':
                next = enabled.at(-1);
                break;
            default: return;
        }
        event.preventDefault();
        event.stopPropagation();
        /* v8 ignore next -- every caller keeps a segment enabled, so every key lands on one */
        if (next === undefined)
            return;
        choose(next);
        group.current?.querySelector(`[data-segment="${next}"]`)?.focus();
    };
    return (_jsx("div", { ref: group, role: "radiogroup", "aria-label": label, className: css.segmented, "data-sizing": sizing, children: segments.map((segment) => {
            const button = (_jsxs("button", { type: "button", role: "radio", className: css.segment, "aria-checked": value === segment.value, disabled: segment.disabledTip !== null, tabIndex: value === segment.value ? 0 : -1, "data-segment": segment.value, onKeyDown: move, onClick: () => { choose(segment.value); }, children: [_jsx("span", { className: css.segmentLabel, children: segment.label }), _jsx("span", { className: counted ? css.count : css.hiddenCount, children: segment.count ?? '' })] }));
            const tip = segment.disabledTip ?? (counted || segment.count === null ? null : `${segment.label} ${String(segment.count)}`);
            // Every segment keeps its Tooltip, disabled without hover text, so showing or hiding the counts keeps the
            // button mounted and the focus on it.
            return _jsx(Tooltip, { label: tip ?? segment.label, side: "bottom", delayMs: 500, disabled: tip === null, children: button }, segment.value);
        }) }));
}
/**
 * Render the lens above the file tree as a radio group whose segments are as wide as their labels. Counts show while
 * every segment fits whole beside its count; otherwise only labels show. The widths both forms need are measured on
 * hidden copies whenever the cell, the labels, the counts, or the fonts change, and `need` receives the width of the
 * cell that labels alone fill, which the file tree keeps as its least width.
 * @param props - the lens, its counts, whether test files hide, the choose action, copy, and the receiver of the
 * labels' width.
 * @returns the radio group with its hidden measures.
 */
export function LensControl({ lens, counts, hideTests, choose, t, need }) {
    const root = useRef(null);
    const withCounts = useRef(null);
    const labelsOnly = useRef(null);
    const [counted, setCounted] = useState(true);
    // A disabled lens shows no count, since hidden test files are not counted.
    const segments = LENSES.map((item) => item === 'test' && hideTests
        ? { value: item, label: t(LENS_LABEL[item]), count: null, disabledTip: t('lens.testHidden') }
        : { value: item, label: t(LENS_LABEL[item]), count: counts[item], disabledTip: null });
    const key = JSON.stringify(segments.map(segment => [segment.label, segment.count]));
    const needRef = useRef(need);
    needRef.current = need;
    useLayoutEffect(() => {
        const element = root.current;
        const full = withCounts.current;
        const bare = labelsOnly.current;
        const cell = element?.parentElement;
        /* v8 ignore next -- the refs are attached, inside a cell, before layout effects run */
        if (element === null || full === null || bare === null || cell === null || cell === undefined)
            return;
        let live = true;
        // Fractional widths: a segment row a fraction of a pixel short of its labels still cuts every label short.
        const width = (node) => node.getBoundingClientRect().width;
        const measure = () => {
            const available = width(element);
            // A hidden cell, such as one below the tree's breakpoint or in a hidden tab, has no width to compare.
            if (!live || available === 0)
                return;
            setCounted(width(full) <= available);
            needRef.current(Math.ceil(width(bare) + width(cell) - available));
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        const fonts = document.fonts;
        fonts.addEventListener('loadingdone', measure);
        return () => {
            live = false;
            observer.disconnect();
            fonts.removeEventListener('loadingdone', measure);
        };
    }, [key]);
    return _jsxs("div", { ref: root, className: css.lensFit, children: [_jsx(SegmentedChoice, { label: t('lens.aria'), value: lens, choose: choose, segments: segments, sizing: "content", counted: counted }), _jsxs("div", { className: css.measures, "aria-hidden": "true", inert: '', children: [_jsx("div", { ref: withCounts, children: _jsx(SegmentedChoice, { label: "", value: lens, choose: choose, segments: segments, sizing: "content" }) }), _jsx("div", { ref: labelsOnly, children: _jsx(SegmentedChoice, { label: "", value: lens, choose: choose, segments: segments, sizing: "content", counted: false }) })] })] });
}
/**
 * Render the lens as a menu button, for a toolbar without the file tree beside it.
 * @param props - the lens, its counts, whether test files hide, the choose action, copy, and whether the owning tab is visible.
 * @returns the trigger with its portalled menu.
 */
export function LensMenu({ lens, counts, hideTests, choose, visible, t }) {
    const [open, setOpen] = useState(false);
    const items = LENSES.map((item) => {
        // Like the segment, a disabled lens shows no count, since hidden test files are not counted.
        const disabled = item === 'test' && hideTests;
        return {
            id: item,
            disabled,
            label: _jsxs("span", { className: css.menuRow, children: [_jsx("span", { children: t(LENS_LABEL[item]) }), _jsx("span", { className: css.count, children: disabled ? '' : counts[item] })] }),
        };
    });
    return (_jsx(Menu, { open: visible && open, portal: true, dense: true, align: "start", autoFocus: true, selectedId: lens, items: items, onClose: () => { setOpen(false); }, onSelect: (id) => {
            setOpen(false);
            choose(id);
        }, anchor: (_jsxs("button", { type: "button", className: css.trigger, "aria-haspopup": "menu", "aria-expanded": visible && open, "aria-label": t('lens.menuAria', { lens: t(LENS_LABEL[lens]) }), "data-forge-lens-menu": lens, onClick: () => { setOpen(value => !value); }, children: [t(LENS_LABEL[lens]), _jsx(IconChevronDownOutlineRegular, { size: 12 })] })) }));
}
/**
 * Render the switch that hides test files, with its label beside it where the toolbar has room.
 * @param props - whether test files hide, the toggle action, and copy.
 * @returns the switch and its label.
 */
export function HideTestsSwitch({ hidden, toggle, t }) {
    return (_jsx(Tooltip, { label: t('tests.hideHint'), side: "bottom", delayMs: 500, children: _jsxs("label", { className: css.switch, "data-forge-hide-tests": "", children: [_jsx(Switch, { checked: hidden, label: t('tests.hide'), onChange: toggle }), _jsx("span", { className: css.switchLabel, "aria-hidden": "true", children: t('tests.hide') })] }) }));
}
/** Radius of the progress ring, inside its 14px box with a 2px stroke. */
const RING_RADIUS = 5.5;
/**
 * Render how many of the shown files the reader marked viewed: a ring filled to the viewed share, then a label, or the
 * bare count that a narrow toolbar shows instead (`data-forge-progress` names each form for the toolbar's styles).
 * @param props - the viewed and shown file counts, and copy.
 * @returns the progress, or nothing without shown files.
 */
export function ViewedProgress({ viewed, total, t }) {
    if (total === 0)
        return null;
    const counts = { viewed: String(viewed), total: String(total) };
    const label = t('viewed.progress', counts);
    const circumference = 2 * Math.PI * RING_RADIUS;
    return (_jsxs("span", { className: css.progress, role: "progressbar", "aria-label": t('viewed.progressAria'), "aria-valuemin": 0, "aria-valuemax": total, "aria-valuenow": viewed, "aria-valuetext": label, "data-forge-viewed-progress": `${viewed}/${total}`, children: [_jsxs("svg", { className: css.ring, viewBox: "0 0 14 14", "aria-hidden": "true", children: [_jsx("circle", { className: css.ringTrack, cx: "7", cy: "7", r: RING_RADIUS }), _jsx("circle", { className: css.ringFill, cx: "7", cy: "7", r: RING_RADIUS, strokeDasharray: `${(viewed / total) * circumference} ${circumference}` })] }), _jsx("span", { className: css.progressForm, "data-forge-progress": "full", children: label }), _jsx("span", { className: css.progressForm, "data-forge-progress": "compact", children: t('viewed.count', counts) })] }));
}
//# sourceMappingURL=ReviewControls.js.map