import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
const SWATCH_SIZE = 12;
const LINE_HEIGHT = 3;
const baseStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.25em',
    padding: '0 0.4em',
    cursor: 'pointer',
    userSelect: 'none',
    WebkitUserSelect: 'none',
    transition: 'opacity 150ms ease',
};
/**
 * Legend swatch + label for use in `<LegendRow>` or standalone custom legends.
 *
 * Supports box (colored square), line (horizontal stroke), or custom icon swatches.
 * State props (`active`, `faded`, `pinned`) control visual appearance.
 */
export function LegendItem({ type = 'box', color, label, active = false, faded = false, pinned = false, icon, onClick, onMouseEnter, onMouseLeave, onPointerEnter, onPointerLeave, className, style: userStyle, }) {
    const opacity = faded ? 0.3 : 1;
    const fontWeight = (active || pinned) ? 600 : 'normal';
    const itemStyle = {
        ...baseStyle,
        opacity,
        fontWeight,
        ...userStyle,
    };
    let swatch;
    if (type === 'icon' && icon) {
        swatch = icon;
    }
    else if (type === 'line') {
        swatch = (_jsx("span", { style: {
                display: 'inline-block',
                width: SWATCH_SIZE,
                height: LINE_HEIGHT,
                background: color,
                borderRadius: 1,
            } }));
    }
    else {
        swatch = (_jsx("span", { style: {
                display: 'inline-block',
                width: SWATCH_SIZE,
                height: SWATCH_SIZE,
                background: color,
                borderRadius: 2,
            } }));
    }
    return (_jsxs("span", { className: className ? `pltly-legend-item ${className}` : 'pltly-legend-item', style: itemStyle, onClick: onClick, onMouseEnter: onMouseEnter, onMouseLeave: onMouseLeave, onPointerEnter: onPointerEnter, onPointerLeave: onPointerLeave, children: [swatch, _jsx("span", { children: label })] }));
}
//# sourceMappingURL=LegendItem.js.map