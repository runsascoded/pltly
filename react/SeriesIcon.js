import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { ICON_COLORS, ICON_FADE, ICON_H, ICON_W, iconShapes, MONO_OPACITY } from '../core/series-icons.js';
const Icon = ({ className, children }) => _jsx("svg", { width: ICON_W, height: ICON_H, viewBox: `0 0 ${ICON_W} ${ICON_H}`, "aria-hidden": true, className: className, children: children });
/** A small plot icon: stacked / grouped bars or lines. Decorative (`aria-hidden`): label its button. */
export function SeriesIcon({ mode, show = 'all', colors = ICON_COLORS, className }) {
    return (_jsx(Icon, { className: className, children: iconShapes(mode, show).map((sh, k) => {
            const color = colors === 'mono' ? 'currentColor' : colors[sh.s];
            const opacity = (colors === 'mono' ? MONO_OPACITY[sh.s] : 1) * (sh.faded ? ICON_FADE : 1);
            return sh.kind === 'rect'
                ? _jsx("rect", { x: sh.x, y: sh.y, width: sh.w, height: sh.h, fill: color, opacity: opacity }, k)
                : _jsx("polyline", { points: sh.points.map(p => p.join(',')).join(' '), fill: "none", stroke: color, strokeWidth: sh.width, strokeLinejoin: "round", strokeLinecap: "round", opacity: opacity }, k);
        }) }));
}
/** Two bars with their value labels (dashes) inside or above them, or none. */
export function LabelIcon({ mode, className }) {
    const bars = mode === 'out' ? [[3, 7], [11, 10]] : [[3, 3], [11, 7]];
    const base = ICON_H - 1;
    return (_jsx(Icon, { className: className, children: bars.map(([x, top], k) => (_jsxs("g", { children: [_jsx("rect", { x: x, y: top, width: 6, height: base - top, fill: k ? ICON_COLORS.b : ICON_COLORS.a }), mode !== 'off' && _jsx("rect", { x: x + 1, y: mode === 'in' ? (top + base) / 2 - 0.75 : top - 3, width: 4, height: 1.5, fill: mode === 'in' ? '#fff' : 'currentColor' })] }, k))) }));
}
