import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { IconFilesDiffOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives';
import { changesTitle, parseChangesAddress } from "./changes-address.js";
import css from './Forge.module.css';
/**
 * Render the chip title of a changes tab; an address this package did not mint keeps the captured title.
 * @param props - tab information and forge panel copy.
 * @returns the icon followed by the title.
 */
export function ChangesTabTitle({ useTabInfo, t }) {
    const { tab } = useTabInfo();
    const target = parseChangesAddress(tab.contentId);
    return (_jsxs(_Fragment, { children: [_jsx("span", { className: css.titleIcon, children: _jsx(IconFilesDiffOutlineRegular, { size: 16 }) }), _jsx("span", { className: css.titleText, children: target === undefined ? tab.title : changesTitle(target.source, t) })] }));
}
//# sourceMappingURL=ChangesTabTitle.js.map