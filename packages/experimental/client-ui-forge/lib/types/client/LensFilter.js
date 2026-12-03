import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** The changes toolbar's filter lens menu: the Host's lenses with the files each keeps among the shown files. */
import { useState } from 'react';
import { IconChevronDownOutlineRegular, IconLayersOutlineRegular, IconLoadingOutlineRegular, Menu } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './LensFilter.module.css';
/** Menu row identity of choosing no lens. */
export const NO_LENS = 'lens:none';
/**
 * Menu row identity of choosing a lens.
 * @param id - the lens identity.
 * @returns the row identity.
 */
export function lensRowId(id) {
    return `lens:${id}`;
}
/**
 * Read the lens a menu row chooses.
 * @param row - a row identity.
 * @returns the lens identity, null for no lens, or undefined for a row that chooses no lens.
 */
export function lensOfRow(row) {
    if (row === NO_LENS)
        return null;
    return row.startsWith('lens:') ? row.slice('lens:'.length) : undefined;
}
/**
 * The rows that choose a lens: a heading, No lens, and each lens with its count.
 * @param lenses - the lenses offered.
 * @param t - forge panel copy.
 * @returns the menu entries.
 */
export function lensEntries(lenses, t) {
    return [
        { type: 'label', id: 'lens:heading', text: t('filterLens.heading') },
        { id: NO_LENS, label: t('filterLens.none') },
        ...lenses.map((lens) => ({
            id: lensRowId(lens.id),
            label: _jsxs("span", { className: css.row, children: [_jsx("span", { className: css.rowLabel, children: lens.title }), _jsx("span", { className: css.rowCount, children: lens.count ?? '—' })] }),
        })),
    ];
}
/**
 * Render the lens menu button: Lens while none is chosen; the chosen lens's title, tinted, with the files it keeps, or
 * its progress while it runs.
 * @param props - the offered lenses, the chosen one, its run, the choose action, whether the owning tab is visible, and copy.
 * @returns the trigger with its portalled menu.
 */
export function LensFilterMenu({ lenses, chosen, run, choose, visible, t }) {
    const [open, setOpen] = useState(false);
    let status = null;
    if (run.kind === 'running') {
        status = _jsxs(_Fragment, { children: [_jsx(IconLoadingOutlineRegular, { size: 12, className: css.spin }), run.done !== null && run.total !== null && _jsx("span", { className: css.count, children: t('filterLens.progress', { done: String(run.done), total: String(run.total) }) })] });
    }
    else if (chosen?.count !== null && chosen?.count !== undefined) {
        status = _jsx("span", { className: css.count, children: chosen.count });
    }
    return (_jsx(Menu, { open: visible && open, portal: true, dense: true, align: "start", autoFocus: true, items: lensEntries(lenses, t), selectedId: chosen === null ? NO_LENS : lensRowId(chosen.id), onClose: () => { setOpen(false); }, onSelect: (row) => {
            setOpen(false);
            const lens = lensOfRow(row);
            /* v8 ignore next -- the menu offers only rows that choose a lens */
            if (lens === undefined)
                return;
            choose(lens);
        }, anchor: (_jsxs("button", { type: "button", className: css.trigger, "aria-haspopup": "menu", "aria-expanded": visible && open, "aria-label": chosen === null ? t('filterLens.aria') : t('filterLens.chosenAria', { lens: chosen.title }), "data-active": chosen === null ? undefined : '', "data-forge-filter-lens": chosen?.id ?? '', onClick: () => { setOpen(value => !value); }, children: [_jsx(IconLayersOutlineRegular, { size: 14 }), _jsx("span", { className: css.label, children: chosen === null ? t('filterLens.label') : chosen.title }), status, _jsx(IconChevronDownOutlineRegular, { size: 12 })] })) }));
}
//# sourceMappingURL=LensFilter.js.map