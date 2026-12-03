import { jsx as _jsx } from "react/jsx-runtime";
/** Refresh glyph that turns while a refresh runs. */
import { useState } from 'react';
import { IconRefreshOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './RefreshGlyph.module.css';
/**
 * Render the refresh glyph. It turns while `busy` and, once `busy` ends,
 * completes the turn under way, so a quick refresh still shows a whole turn
 * and the glyph stops upright. Under reduced motion it dims and returns instead of turning.
 * @param props - whether the refresh runs, and the glyph size.
 * @returns the glyph.
 */
export function RefreshGlyph({ busy, size }) {
    // Set when a turn starts and cleared at the first turn boundary after `busy` ends.
    const [turning, setTurning] = useState(false);
    return (_jsx("span", { className: css.glyph, "data-turning": busy || turning ? '' : undefined, onAnimationStart: () => { setTurning(true); }, onAnimationIteration: () => { if (!busy)
            setTurning(false); }, children: _jsx(IconRefreshOutlineRegular, { size: size }) }));
}
//# sourceMappingURL=RefreshGlyph.js.map