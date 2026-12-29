import { jsx as _jsx } from "react/jsx-runtime";
import { TextLines } from './TextLines.js';
const crisp = { shapeRendering: 'crispEdges' };
export function SegmentLine({ s, stroke, width, dasharray }) {
    return _jsx("line", { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, stroke: stroke, strokeWidth: width, strokeDasharray: dasharray, style: crisp });
}
export function Label({ label, font }) {
    const { x, y, anchor, lines, rotate } = label;
    return (_jsx("text", { x: x, y: y, textAnchor: anchor, fontSize: label.size ?? font.size, fill: font.color, fontFamily: font.family, transform: rotate ? `rotate(${rotate.angle},${rotate.cx},${rotate.cy})` : undefined, children: _jsx(TextLines, { lines: lines, x: x, y: y }) }));
}
