import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export const LEGEND_BUTTON_SIZE = 16;
/** An eye, in its item's color: open while pressed (its item shows), struck through and faint while not */
export function eyeIcon({ pressed, color, size: s }) {
    const m = s / 2;
    return (_jsxs("g", { fill: "none", stroke: color, strokeWidth: 1.5, strokeLinecap: "round", opacity: pressed ? undefined : 0.6, children: [_jsx("path", { d: `M${s * 0.08},${m} Q${m},${s * 0.12} ${s * 0.92},${m} Q${m},${s * 0.88} ${s * 0.08},${m} Z` }), _jsx("circle", { cx: m, cy: m, r: s * 0.14, fill: color, stroke: "none" }), !pressed && _jsx("line", { x1: s * 0.15, y1: s * 0.85, x2: s * 0.85, y2: s * 0.15 })] }));
}
/** Two arrows at a line (things lined up on it), in the legend's text color: on a tinted square while pressed */
export function alignIcon({ pressed, textColor, size: s }) {
    const m = s / 2;
    const a = s * 0.16;
    return (_jsxs("g", { fill: "none", stroke: textColor, strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round", children: [pressed && _jsx("rect", { x: 0.5, y: 0.5, width: s - 1, height: s - 1, rx: 3, fill: textColor, fillOpacity: 0.22, stroke: "none" }), _jsx("line", { x1: m, y1: s * 0.12, x2: m, y2: s * 0.88 }), _jsx("path", { d: `M${s * 0.1},${m} H${m - 2.5} M${m - 2.5 - a},${m - a} L${m - 2.5},${m} L${m - 2.5 - a},${m + a}` }), _jsx("path", { d: `M${s * 0.9},${m} H${m + 2.5} M${m + 2.5 + a},${m - a} L${m + 2.5},${m} L${m + 2.5 + a},${m + a}` })] }));
}
