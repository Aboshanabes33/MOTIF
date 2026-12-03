import { jsx as _jsx } from "react/jsx-runtime";
import { needsAttention } from "./status.js";
import css from './Forge.module.css';
/**
 * Render a yellow dot, named for assistive technology, while any bound change
 * request has failing checks, requested changes, or a merge conflict.
 * @param props - panel snapshot hook and copy.
 * @returns the indicator, or null while nothing needs attention.
 */
export function AttentionIndicator({ usePanel, t }) {
    const attention = usePanel(snapshot => snapshot.state?.changeRequests.some(needsAttention) === true);
    if (!attention)
        return null;
    return (_jsx("span", { className: css.attention, "data-forge-attention": "", children: _jsx("span", { className: css.visuallyHidden, children: t('header.attention') }) }));
}
//# sourceMappingURL=AttentionIndicator.js.map