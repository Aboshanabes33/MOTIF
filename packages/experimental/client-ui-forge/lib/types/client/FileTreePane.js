import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Resizable file navigation; width belongs to the mounted tab and survives hiding the pane. */
import clsx from 'clsx';
import changesCss from './ChangesTab.module.css';
import { useLayoutEffect, useRef, useState } from 'react';
import { ChangedFiles } from "./ChangedFiles.js";
import css from './FileTreePane.module.css';
const MIN_WIDTH = 200;
const MAX_WIDTH = 600;
const DIFF_MIN_WIDTH = 320;
/**
 * Render a keyboard- and pointer-resizable tree beside the diff.
 * @param props - tree rows, pane position, the toggle's controlled element id, the width the cell above the tree needs,
 * and the receiver of the shown width.
 * @returns the bounded pane and its resize separator.
 */
export function FileTreePane({ position, id, least = 0, onWidth, ...props }) {
    const pane = useRef(null);
    const drag = useRef(null);
    const [width, setWidth] = useState(240);
    const [maximum, setMaximum] = useState(MAX_WIDTH);
    useLayoutEffect(() => {
        const parent = pane.current?.parentElement;
        if (parent === undefined || parent === null)
            return;
        const measure = () => {
            const available = parent.clientWidth;
            // A retained tab has no measurable width while its session or pane is hidden.
            if (available === 0)
                return;
            setMaximum(Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, available - DIFF_MIN_WIDTH)));
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(parent);
        return () => { observer.disconnect(); };
    }, []);
    const floor = Math.max(MIN_WIDTH, least);
    const top = Math.max(floor, maximum);
    const shown = Math.max(floor, Math.min(width, top));
    useLayoutEffect(() => { onWidth(shown); }, [shown, onWidth]);
    const direction = position === 'left' ? 1 : -1;
    const resize = (next) => { setWidth(Math.round(Math.max(floor, Math.min(top, next)))); };
    return _jsxs("div", { ref: pane, className: clsx(css.pane, changesCss.treePane), "data-position": position, hidden: position === 'hidden', style: { width: shown }, children: [_jsx("div", { className: css.resize, role: "separator", tabIndex: 0, "aria-label": props.t('diff.resizeFileTree'), "aria-orientation": "vertical", "aria-controls": id, "aria-valuemin": floor, "aria-valuemax": top, "aria-valuenow": shown, onPointerDown: (event) => {
                    if (event.button !== 0)
                        return;
                    event.preventDefault();
                    event.currentTarget.setPointerCapture(event.pointerId);
                    drag.current = { pointer: event.pointerId, x: event.clientX, width: shown };
                }, onPointerMove: (event) => {
                    const active = drag.current;
                    if (active?.pointer === event.pointerId)
                        resize(active.width + direction * (event.clientX - active.x));
                }, onPointerUp: (event) => {
                    const active = drag.current;
                    if (active?.pointer !== event.pointerId)
                        return;
                    resize(active.width + direction * (event.clientX - active.x));
                    drag.current = null;
                    event.currentTarget.releasePointerCapture(event.pointerId);
                }, onPointerCancel: () => { drag.current = null; }, onLostPointerCapture: () => { drag.current = null; }, onKeyDown: (event) => {
                    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
                        return;
                    event.preventDefault();
                    resize(event.key === 'Home' ? floor : event.key === 'End' ? top : shown + direction * (event.key === 'ArrowRight' ? 20 : -20));
                } }), _jsx("nav", { id: id, className: css.navigation, "aria-label": props.t('diff.allFiles', { count: props.files.length }), children: _jsx(ChangedFiles, { ...props }) })] });
}
//# sourceMappingURL=FileTreePane.js.map