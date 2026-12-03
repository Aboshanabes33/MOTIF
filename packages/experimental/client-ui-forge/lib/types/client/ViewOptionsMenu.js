import { jsx as _jsx } from "react/jsx-runtime";
/** The changes toolbar's More menu, which holds the view controls a narrow toolbar folds out of its row. */
import { useState } from 'react';
import clsx from 'clsx';
import { IconEllipsisOutlineRegular, Menu, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives';
import { foldOf } from "./toolbar-fold.js";
import { lensEntries, lensOfRow, NO_LENS } from "./LensFilter.js";
import css from './ChangesTab.module.css';
/**
 * Render the More button and its menu, which lists the controls of the toolbar's fold level when it opens (see
 * `observeToolbarFold`), then the rows of plugin toolbar entries; the toolbar's styles hide the button while nothing folds.
 * @param props - the toolbar state and actions, whether the owning tab is visible, and copy.
 * @returns the button and its portalled menu.
 */
export function ViewOptionsMenu({ options, visible, t }) {
    const [fold, setFold] = useState(null);
    const open = visible && fold !== null;
    const entries = [];
    if (fold !== null) {
        entries.push({ id: 'expansion', label: t(options.anyExpanded ? 'diff.collapseAll' : 'diff.expandAll'), disabled: !options.hasFiles }, { id: 'split', label: t('diff.splitAria') }, { id: 'wrap', label: t('diff.wrapAria') });
        if (fold >= 2 && options.hideTests !== undefined)
            entries.push({ type: 'separator', id: 'tests-separator' }, { id: 'tests', label: t('tests.hide') });
        if (fold >= 2 && options.lenses.length > 0)
            entries.push({ type: 'separator', id: 'lens-separator' }, ...lensEntries(options.lenses, t));
        if (fold >= 3)
            entries.push({ type: 'separator', id: 'refresh-separator' }, { id: 'refresh', label: t('diff.refresh') });
    }
    const selected = [options.split && 'split', options.wrap && 'wrap', options.hideTests === true && 'tests', options.lenses.length > 0 && NO_LENS]
        .filter(item => item !== false);
    const run = (id) => {
        const lens = lensOfRow(id);
        if (lens !== undefined) {
            options.chooseLens(lens);
            return;
        }
        switch (id) {
            case 'expansion':
                options.toggleExpansion();
                break;
            case 'split':
                options.toggleSplit();
                break;
            case 'wrap':
                options.toggleWrap();
                break;
            case 'tests':
                options.toggleTests();
                break;
            case 'refresh':
                options.refresh();
                break;
            /* v8 ignore next -- the menu offers only the rows above */
            default: break;
        }
    };
    return (_jsx(Menu, { open: open, portal: true, dense: true, align: "end", autoFocus: true, items: entries, selectedIds: selected, onClose: () => { setFold(null); }, onSelect: (id) => {
            setFold(null);
            run(id);
        }, anchor: (_jsx(Tooltip, { label: t('diff.moreOptions'), side: "bottom", delayMs: 500, children: _jsx("button", { type: "button", className: clsx(css.tool, css.more), "aria-label": t('diff.moreOptions'), "aria-haspopup": "menu", "aria-expanded": open, "data-forge-view-options": "", onClick: (event) => { setFold(fold === null ? foldOf(event.currentTarget) : null); }, children: _jsx(IconEllipsisOutlineRegular, {}) }) })), children: fold !== null && _jsx("div", { className: css.menuPlugins, children: options.plugins(() => { setFold(null); }) }) }));
}
//# sourceMappingURL=ViewOptionsMenu.js.map