import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useRef } from 'react';
const SWATCH_SIZE = 12;
const LINE_HEIGHT = 3;
/** A hollow swatch's outline, px */
const HOLLOW = 1.5;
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
/** Its own span's events, for a part */
const partEvents = (onTarget, target) => ({
    onClick: (e) => { e.stopPropagation(); onTarget(target, 'click'); },
    onPointerEnter: (e) => { if (e.pointerType === 'mouse')
        onTarget(target, 'hover'); },
    onPointerLeave: (e) => { if (e.pointerType === 'mouse')
        onTarget(target, 'unhover'); },
});
/**
 * Legend swatch + label for use in `<LegendRow>` or standalone custom legends.
 *
 * Supports box (colored square), line (horizontal stroke), or custom icon swatches.
 * State props (`active`, `faded`, `pinned`, `hidden`) control visual appearance. With `onTarget`, the swatch and the
 * label each take their own hover and click; from the keyboard, focus hovers the label, Enter / Space click it, and
 * Shift+Enter / Space click the swatch.
 */
export function LegendItem({ type = 'box', color, label, active = false, faded = false, pinned, hidden, icon, onTarget, onClick, onMouseEnter, onMouseLeave, onPointerEnter, onPointerLeave, tabIndex, className, style: userStyle, }) {
    const opacity = faded ? 0.3 : 1;
    const fontWeight = pinned ? 600 : 'normal';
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
                background: hidden ? undefined : color,
                borderTop: hidden ? `${LINE_HEIGHT}px dotted ${color}` : undefined,
                boxSizing: 'border-box',
                borderRadius: 1,
            } }));
    }
    else {
        swatch = (_jsx("span", { style: {
                display: 'inline-block',
                width: SWATCH_SIZE,
                height: SWATCH_SIZE,
                background: hidden ? undefined : color,
                border: hidden ? `${HOLLOW}px solid ${color}` : undefined,
                boxSizing: 'border-box',
                borderRadius: 2,
            } }));
    }
    const focusable = !!(onTarget || onClick);
    const onKeyDown = focusable ? (e) => {
        if (e.key !== 'Enter' && e.key !== ' ')
            return;
        e.preventDefault();
        if (onTarget)
            onTarget(e.shiftKey ? 'swatch' : 'label', 'click');
        else
            onClick?.();
    } : undefined;
    // focus hovers the label: keyboard focus only (a click focuses the item too, and the pointer has hovered its part)
    const keyFocus = useRef(false);
    const onFocus = onTarget ? (e) => {
        if (!e.currentTarget.matches(':focus-visible'))
            return;
        keyFocus.current = true;
        onTarget('label', 'hover');
    } : undefined;
    const onBlur = onTarget ? () => {
        if (!keyFocus.current)
            return;
        keyFocus.current = false;
        onTarget('label', 'unhover');
    } : undefined;
    return (_jsx("span", { className: [
            'pltly-legend-item',
            hidden && 'pltly-legend-item--hidden',
            className,
        ].filter(Boolean).join(' '), style: itemStyle, role: focusable ? 'button' : undefined, "aria-pressed": focusable ? pinned ?? (hidden === undefined ? undefined : !hidden) : undefined, "aria-label": focusable && hidden && pinned !== undefined ? `${label}, hidden` : undefined, tabIndex: focusable ? tabIndex ?? 0 : tabIndex, onClick: onClick, onKeyDown: onKeyDown, onFocus: onFocus, onBlur: onBlur, onMouseEnter: onMouseEnter, onMouseLeave: onMouseLeave, onPointerEnter: onPointerEnter, onPointerLeave: onPointerLeave, children: onTarget
            ? (_jsxs(_Fragment, { children: [_jsx("span", { className: "pltly-legend-swatch", style: { display: 'inline-flex' }, ...partEvents(onTarget, 'swatch'), children: swatch }), _jsx("span", { className: "pltly-legend-label", ...partEvents(onTarget, 'label'), children: label })] }))
            : (_jsxs(_Fragment, { children: [swatch, _jsx("span", { children: label })] })) }));
}
