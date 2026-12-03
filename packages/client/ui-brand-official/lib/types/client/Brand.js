import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Render the Motif mark with the presentation requested by its host surface.
 * @param props - Host-supplied mark presentation.
 * @returns the Motif logo mark.
 */
export function OfficialBrandMark({ size }) {
    return (_jsxs("svg", { width: size, height: size, viewBox: "0 0 32 32", "aria-hidden": "true", focusable: "false", children: [_jsx("rect", { width: "32", height: "32", rx: "9", fill: "#FF5A36" }), _jsx("path", { d: "M8.5 20.5v-9l7.5 5.6 7.5-5.6v9", fill: "none", stroke: "#fff", strokeWidth: "2.4", strokeLinecap: "round", strokeLinejoin: "round" })] }));
}
/**
 * Render the Motif name without its independently slotted mark.
 * @returns the Motif wordmark.
 */
export function OfficialBrandName() {
    return _jsx("span", { style: { fontWeight: 650, letterSpacing: '-0.02em' }, children: "Motif" });
}
//# sourceMappingURL=Brand.js.map