import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Fragment } from 'react';
import { LINE_SPACING, RESET_DY, SHIFT_DY, SHIFT_SIZE, convertEntities, lineRuns } from './text.js';
function Runs({ line }) {
    if (!line.includes('<'))
        return _jsx(_Fragment, { children: convertEntities(line) });
    return _jsx(_Fragment, { children: lineRuns(line).map(({ text, bold, size, color, family, shift }, i) => {
            if (shift) {
                // (then a zero-width space, at the size around it, back on the baseline: plotly's)
                return (_jsxs(Fragment, { children: [_jsx("tspan", { fontWeight: bold ? 'bold' : undefined, fontSize: size ? size * SHIFT_SIZE : `${SHIFT_SIZE * 100}%`, fill: color, fontFamily: family, dy: `${SHIFT_DY[shift]}em`, children: text }), _jsx("tspan", { fontSize: size, dy: `${RESET_DY[shift]}em`, children: '\u200b' })] }, i));
            }
            return bold || size || color || family
                ? _jsx("tspan", { fontWeight: bold ? 'bold' : undefined, fontSize: size, fill: color, fontFamily: family, children: text }, i)
                : text;
        }) });
}
/** The contents of a `<text>` at `(x, y)`: `lines` from `splitLines`, bold and styled runs as `<tspan>`s. */
export function TextLines({ lines, x, y }) {
    if (lines.length === 1)
        return _jsx(Runs, { line: lines[0] });
    return _jsx(_Fragment, { children: lines.map((l, i) => _jsx("tspan", { className: "line", x: x, y: y, dy: `${i * LINE_SPACING}em`, children: _jsx(Runs, { line: l }) }, i)) });
}
/** A `<text>` with its position, font and lines. */
export function TextAt({ t, className }) {
    const { x, y, lines, font } = t;
    return (_jsx("text", { className: className, x: x, y: y, textAnchor: t.anchor, fontFamily: font.family, fontSize: font.size, fill: font.color, style: { whiteSpace: 'pre', textShadow: font.shadow }, children: _jsx(TextLines, { lines: lines, x: x, y: y }) }));
}
