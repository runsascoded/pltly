import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Renders `pattern.ts` tiles: the `<pattern>` itself, and legend / hover swatches that use one. */
import { useId } from 'react';
export function PatternDef({ id, pattern: { width, height, x, y, scale, bg, color, opacity, mark } }) {
    return (_jsxs("pattern", { id: id, width: width, height: height, patternUnits: "userSpaceOnUse", patternTransform: `translate(${x},${y})${scale === 1 ? '' : ` scale(${scale})`}`, children: [bg && _jsx("rect", { width: width, height: height, fill: bg }), 'd' in mark
                ? _jsx("path", { d: mark.d, fill: "none", stroke: color, strokeWidth: mark.strokeWidth, opacity: opacity })
                : _jsx("circle", { cx: mark.cx, cy: mark.cy, r: mark.r, fill: color, opacity: opacity })] }));
}
/** A legend item's (or unified hover row's) bar symbol. */
export function BarSwatch({ bar }) {
    const id = `pltly-swatch-${useId().replace(/:/g, '')}`;
    return (_jsxs(_Fragment, { children: [bar.pattern && _jsx("defs", { children: _jsx(PatternDef, { id: id, pattern: bar.pattern }) }), _jsx("rect", { x: bar.x, y: bar.y, width: bar.width, height: bar.height, fill: bar.pattern ? `url(#${id})` : bar.fill, stroke: bar.stroke ?? undefined, strokeWidth: bar.stroke ? bar.strokeWidth : undefined })] }));
}
