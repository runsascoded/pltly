import { jsx as _jsx } from "react/jsx-runtime";
import { useRef, useEffect, useState } from 'react';
import { useTheme } from './useTheme.js';
/**
 * Positioned hover box that renders near the Plotly hover location.
 * Handles viewport-aware flipping; its colors follow the page's light or dark theme (`theme`).
 *
 * Style with CSS variables:
 * - `--pltly-hover-bg` (default: the theme's background)
 * - `--pltly-hover-border` (default: its text color, at 30%)
 * - `--pltly-hover-color` (default: the theme's text color)
 */
export function HoverBox({ state, children, offset, className, style, theme: themeProp }) {
    const page = useTheme().theme;
    const theme = themeProp ?? page;
    const { groups, x, position, isActive } = state;
    const boxRef = useRef(null);
    const [flip, setFlip] = useState({ x: false, y: false });
    const ox = offset?.x ?? 10;
    const oy = offset?.y ?? 0;
    useEffect(() => {
        if (!isActive || !position || !boxRef.current)
            return;
        const box = boxRef.current;
        const parent = box.parentElement;
        if (!parent)
            return;
        const parentRect = parent.getBoundingClientRect();
        const boxRect = box.getBoundingClientRect();
        setFlip({
            x: position.x + ox + boxRect.width > parentRect.width,
            y: position.y + oy + boxRect.height > parentRect.height,
        });
    }, [isActive, position, ox, oy]);
    if (!isActive || !position || x == null)
        return null;
    const left = flip.x ? position.x - ox : position.x + ox;
    const top = flip.y ? position.y - oy : position.y + oy;
    const boxStyle = {
        position: 'absolute',
        left,
        top,
        transform: `translate(${flip.x ? '-100%' : '0'}, ${flip.y ? '-100%' : '0'})`,
        background: `var(--pltly-hover-bg, ${theme.bg})`,
        border: '1px solid var(--pltly-hover-border, color-mix(in srgb, currentColor 30%, transparent))',
        borderRadius: 4,
        padding: '6px 10px',
        fontSize: 12,
        color: `var(--pltly-hover-color, ${theme.font})`,
        pointerEvents: 'none',
        whiteSpace: 'nowrap',
        zIndex: 1000,
        ...style,
    };
    return (_jsx("div", { ref: boxRef, className: className, style: boxStyle, children: children(groups, x) }));
}
