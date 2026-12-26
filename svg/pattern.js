/**
 * `marker.pattern`: hatched bars, as SVG `<pattern>` tiles.
 *
 * Provenance (tripwire rule; paths in the `runsascoded/plotly.js` fork's `src/`):
 * - `components/drawing/index.ts#pattern` (tile sizes, marks, colors), `#singlePointStyle` and
 *   `#getPatternAttr` (per-bar values); `lib/coerce.ts#coercePattern` (defaults).
 * - `components/legend/style.ts#styleBars` (the legend's swatch: the first bar's pattern, smaller).
 */
import { contrast } from '../core/color.js';
const { PI, min, sqrt } = Math;
/** plotly: drawing/index.ts#pattern — one tile's size and marks. */
function tile(shape, size, solidity) {
    const s = shape === '/' || shape === '\\' || shape === 'x' ? size * sqrt(2) : size;
    const square = (mark) => ({ width: s, height: s, mark });
    const up = `M${-s / 4},${s / 4}l${s / 2},${-s / 2}M0,${s}L${s},0M${s / 4 * 3},${s / 4 * 5}l${s / 2},${-s / 2}`;
    const down = `M${s / 4 * 3},${-s / 4}l${s / 2},${s / 2}M0,0L${s},${s}M${-s / 4},${s / 4 * 3}l${s / 2},${s / 2}`;
    const vertical = `M${s / 2},0L${s / 2},${s}`;
    const horizontal = `M0,${s / 2}L${s},${s / 2}`;
    // (two crossing lines cover their intersection once)
    const crossed = size - size * sqrt(1 - solidity);
    switch (shape) {
        case '/': return square({ d: up, strokeWidth: solidity * size });
        case '\\': return square({ d: down, strokeWidth: solidity * size });
        case 'x': return square({ d: up + down, strokeWidth: crossed });
        case '|': return square({ d: vertical, strokeWidth: solidity * size });
        case '-': return square({ d: horizontal, strokeWidth: solidity * size });
        case '+': return square({ d: vertical + horizontal, strokeWidth: crossed });
        case '.': {
            // past π/4 the dots overlap, up to covering the tile
            const r = solidity < PI / 4
                ? sqrt(solidity * size * size / PI)
                : size / 2 + (size / sqrt(2) - size / 2) * (solidity - PI / 4) / (1 - PI / 4);
            return square({ cx: s / 2, cy: s / 2, r });
        }
    }
}
/**
 * Bar `i`'s pattern, or `null` for a plain fill. `origin` is where plotly's tiles start: the plot
 * area's corner for bars, the swatch's center for the legend (`legend: true`: capped size, 80% scale).
 */
export function patternScene(p, i, color, origin, { legend = false } = {}) {
    const at = (v, dflt) => Array.isArray(v) ? (i < v.length ? v[i] : dflt) : v;
    const shape = at(p?.shape ?? '', '');
    if (!p || !shape)
        return null;
    const overlay = p.fillmode === 'overlay';
    let bg;
    let fg;
    if (Array.isArray(color)) {
        // plotly: with per-bar colors, those win over `bgcolor` / `fgcolor`
        bg = overlay ? color[i] : null;
        fg = overlay ? contrast(color[i]) : color[i];
    }
    else {
        bg = at(p.bgcolor ?? (overlay ? color : null), null);
        fg = at(p.fgcolor ?? (overlay ? contrast(bg ?? color) : color), color);
    }
    const size = legend ? (Array.isArray(p.size) ? 8 : min(p.size ?? 8, 10)) : at(p.size ?? 8, 8);
    const solidity = legend && Array.isArray(p.solidity) ? 0.5 : at(p.solidity ?? 0.3, 0.3);
    return {
        ...tile(shape, size, solidity),
        ...origin,
        scale: legend ? 0.8 : 1,
        bg,
        color: fg,
        opacity: p.fgopacity ?? (overlay ? 0.5 : 1),
    };
}
