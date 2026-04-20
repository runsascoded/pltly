import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
const wideRowStyle = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    width: '100%',
};
const sideStyle = (side) => ({
    position: 'absolute',
    top: '50%',
    transform: 'translateY(-50%)',
    [side]: 0,
    display: 'flex',
    alignItems: 'center',
    gap: '0.25em',
});
const narrowContainerStyle = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    width: '100%',
    gap: '0.25em',
};
const narrowCenterStyle = {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
};
const narrowBottomStyle = {
    display: 'flex',
    justifyContent: 'flex-start',
    alignItems: 'center',
    width: '100%',
    gap: '0.5em',
};
/**
 * Below-plot toolbar with 3-slot layout: left icons, centered legend, right controls.
 *
 * **Wide** (>breakpoint): single row. Left/right absolutely positioned, center flexed.
 * **Narrow** (<=breakpoint): stacks to two rows. Row 1: centered legend (wraps).
 * Row 2: left + right content, left-justified.
 *
 * Pass `width` (from `useContainerWidth`) for JS-driven responsive layout,
 * or omit to always use the wide layout (CSS container queries are not yet
 * widely enough supported for library use).
 */
export function LegendRow({ left, center, right, breakpoint = 600, width, gap = 0, minHeight = 0, className, style: userStyle, }) {
    const isNarrow = width !== undefined && width <= breakpoint;
    const hasLeft = !!left;
    const hasRight = !!right;
    const outerStyle = {
        ...(minHeight > 0 ? { minHeight } : {}),
        ...userStyle,
    };
    const gapValue = typeof gap === 'number' && gap === 0 ? undefined : gap;
    const centerStyle = {
        display: 'inline-flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        ...(gapValue !== undefined ? { gap: gapValue } : {}),
    };
    const cls = className ? `pltly-legend-row ${className}` : 'pltly-legend-row';
    if (isNarrow) {
        const hasBottom = hasLeft || hasRight;
        return (_jsxs("div", { className: cls, style: { ...narrowContainerStyle, ...outerStyle }, children: [center && _jsx("div", { style: { ...narrowCenterStyle, ...(gapValue !== undefined ? { gap: gapValue } : {}) }, children: center }), hasBottom && (_jsxs("div", { style: narrowBottomStyle, children: [left, right] }))] }));
    }
    return (_jsxs("div", { className: cls, style: { ...wideRowStyle, ...outerStyle }, children: [hasLeft && _jsx("div", { style: sideStyle('left'), children: left }), center && _jsx("div", { style: centerStyle, children: center }), hasRight && _jsx("div", { style: sideStyle('right'), children: right })] }));
}
