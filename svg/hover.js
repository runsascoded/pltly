/**
 * Hover hit-testing (pure): which points a pointer position hovers, per plotly's rules, plus the
 * spike points. `layoutScene` builds the `HoverModel` (`scene.hover`); `hoverPoints` runs per
 * pointer move without touching the rest of the scene. Label text and geometry are
 * `hoverLabels.ts`.
 *
 * Provenance (tripwire rule; paths in the `runsascoded/plotly.js` fork's `src/`):
 * - `components/fx/hover.ts#_hover`: pointer → data values (`p2c`), trace search order
 *   (`zorder`-sorted calcdata minus `hoverinfo: 'skip'`), per-trace distance cap
 *   (`min(distance, hoverdistance)`), `closest` pruning, `sortHoverData` + `orderRangePoints` (bars
 *   last), compare mode for `x`/unified (winning point, re-search at its coordinates, the `insert`
 *   dedupe), spike point selection (`selectClosestPoint`, `fillSpikePoint`, `spikeOnWinning`), the
 *   spike-only search when nothing hovers, `hoverChanged`.
 * - `components/fx/hover.ts#cleanPoint`: per-point `hoverinfo`/`hoverlabel` fields, `posref`,
 *   clamping to the plot area, axis hover labels (`Axes.hoverLabelText` → `ticks.ts#hoverLabelText`),
 *   `hoverinfo` flag filtering.
 * - `components/fx/helpers.ts`: `getClosest` (last index wins ties: `<=`), `inbox`, `quadrature`,
 *   `getDistanceFunction`, `makeEventData`.
 * - `traces/scatter/hover.ts#hoverPoints` (points only; no fills), `get_trace_color.ts`.
 * - `traces/bar/hover.ts#hoverOnBars` + `getTraceColor`, `bar/event_data.ts`.
 * - `traces/heatmap/hover.ts` (the cell under the pointer, at the most distance any point may be, so a real point
 *   wins), `helpers.ts#appendArrayPointValue` (a cell's `[row, column]`).
 * - defaults: `components/fx/layout_attributes.ts` (`hoverdistance` 20, `spikedistance` -1),
 *   `lib/coerce.ts#coerceHoverinfo` (a lone trace's default drops `name`).
 *
 * Efficiency: plotly's `getClosest` scans every point on every move. For scatter traces whose
 * valid x values are non-decreasing, `x`/unified search is a binary search plus a scan over tied
 * distances, and `closest` expands outward from the insertion point until `|dx| - radius` exceeds
 * the best distance: same winner (including plotly's last-index tie-break), O(log n + k).
 */
import { clipC2l, dataHoverLabelText, dateToMs, hoverLabelText, msToDate } from './ticks.js';
import { mix, parseColor, toRgbString } from '../core/color.js';
const { abs, max, min, sqrt } = Math;
/** An axis by id. */
export const axisById = (model, id) => id === 'x2' ? model.xaxis2 : id === 'y2' ? model.yaxis2 : id === 'x' ? model.xaxis : model.yaxis;
/** A y axis by id. */
export const yAxisById = (model, id) => axisById(model, id);
/** The x axis a trace is on. */
export const xAxisOf = (model, t) => axisById(model, t.xaxis);
/** The y axis a trace is on. */
export const yAxisOf = (model, t) => axisById(model, t.yaxis);
/** A trace's subplot (plotly's id: `xy`, `x2y`, …). */
const subplotOf = (t) => `${t.xaxis}${t.yaxis}`;
// ---------------------------------------------------------------------------
// Axis helpers
/** plotly: set_convert.ts `_l2p` — rounded to 2 decimals. */
export function l2p(ax, v) {
    return Math.round((ax.b + ax.m * v) * 100) / 100;
}
function p2l(ax, px) {
    return (px - ax.b) / ax.m;
}
/** plotly `ax.c2d`: linear values as numbers, dates as date strings, category indices as names (on log axes,
 *  events report the data itself: `xData` / `yData`). */
export function c2d(ax, v) {
    if (ax.type === 'category')
        return (ax.ticks.categories ?? [])[Math.round(v)];
    return ax.type === 'date' ? msToDate(v) : l2c(ax, v);
}
/** plotly `ax.l2c`: a log axis's log10 values back to data (`10^v`); other axes' are the same. */
function l2c(ax, v) {
    return ax.type === 'log' ? 10 ** v : v;
}
const isNum = (v) => typeof v === 'number' && isFinite(v);
/** plotly: fx/helpers.ts#inbox */
function inbox(v0, v1, passVal) {
    return v0 * v1 < 0 || v0 === 0 ? passVal : Infinity;
}
/** plotly: lib#fillText — per-point `hovertext`, else `text`; `0` counts. */
function fillText(t, i) {
    const pick = (v) => {
        const x = Array.isArray(v) ? (i === null ? undefined : v[i]) : v;
        return x || x === 0 ? String(x) : undefined;
    };
    return pick(t.hovertext) ?? pick(t.text);
}
/**
 * Index of the closest point, plotly's `getClosest` semantics: the minimum of `dist` over `idx`,
 * ties to the larger index, only if `≤ cap`.
 */
function scanClosest(n, dist, cap) {
    let index = -1;
    let distance = cap;
    for (let i = 0; i < n; i++) {
        const d = dist(i);
        if (d <= distance) {
            index = i;
            distance = d;
        }
    }
    return index < 0 ? null : { index, distance };
}
/** First index `k` in `[0, n)` with `x[k] >= v` among valid entries (invalid ones skipped by the
 *  caller's `valid` walk); `n` if none. Assumes valid values non-decreasing. */
function lowerBound(x, v) {
    let lo = 0;
    let hi = x.length;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        // an invalid entry sorts with its nearest valid neighbor to the left
        let k = mid;
        while (k >= lo && x[k] === undefined)
            k--;
        if (k < lo || x[k] < v)
            lo = mid + 1;
        else
            hi = mid;
    }
    return lo;
}
function scatterHover(t, xa, ya, xval, yval, mode, pd) {
    if (t.gl)
        return glHover(t, xa, ya, xval, yval, mode, pd);
    const xpx = l2p(xa, xval);
    const ypx = l2p(ya, yval);
    const n = t.x.length;
    // plotly: scatter/hover.ts — dx/dy with a "kink" so the marker interior always wins
    // a point a stack added has no marker (plotly's inserted `di` has no `mrc`)
    const mrc = (i) => t.stack && t.stack.i[i] === null ? 0 : typeof t.mrc === 'number' ? t.mrc : t.mrc[i] ?? 0;
    const kinked = (raw, i) => {
        const rad1 = max(3, mrc(i));
        const kink = 1 - 1 / rad1;
        return raw < rad1 ? kink * raw / rad1 : raw - rad1 + kink;
    };
    const dxRaw = (i) => abs(l2p(xa, t.x[i]) - xpx);
    const dx = (i) => kinked(dxRaw(i), i);
    const dy = (i) => kinked(abs(l2p(ya, t.y[i]) - ypx), i);
    const minRad = t.hasMarkers ? 3 : 0.5;
    // (the sorted search's reach: the largest radius)
    const radC = max(minRad, typeof t.mrc === 'number' ? t.mrc : t.mrc.reduce((a, b) => max(a, b), 0));
    const dxy = (i) => {
        const rad = max(minRad, mrc(i));
        const ddx = l2p(xa, t.x[i]) - xpx;
        const ddy = l2p(ya, t.y[i]) - ypx;
        return max(sqrt(ddx * ddx + ddy * ddy) - rad, 1 - minRad / rad);
    };
    const valid = (i) => t.x[i] !== undefined;
    let found;
    if (mode === 'y' || !t.sortedX) {
        const f = mode === 'x' ? dx : mode === 'y' ? dy : dxy;
        found = scanClosest(n, i => valid(i) ? f(i) : NaN, pd.distance);
    }
    else if (mode === 'x') {
        found = sortedClosestX(t.x, xval, dx, pd.distance);
    }
    else {
        found = sortedClosestXY(t.x, xval, dxRaw, radC, dxy, pd.distance);
    }
    if (!found)
        return null;
    const i = found.index;
    const xc = l2p(xa, t.x[i]);
    const yc = l2p(ya, t.y[i]);
    const rad = mrc(i) || 1;
    const di = t.stack ? t.stack.i[i] : i;
    return {
        trace: t,
        index: di,
        distance: found.distance,
        spikeDistance: dxy(i),
        x0: xc - rad,
        x1: xc + rad,
        y0: yc - rad,
        y1: yc + rad,
        xLabelVal: t.x[i],
        yLabelVal: t.stack ? t.stack.s[i] : t.y[i],
        ...t.xData && { xData: t.xData[i] },
        ...t.yData && { yData: t.yData[i] },
        color: t.color,
        text: fillText(t, di),
    };
}
/**
 * plotly: scattergl/hover.ts — the distance to a point's center, with no marker "kink": in `x` mode along x (ties to
 * the first point), else (`closest`, and `y`) straight (ties to the last), under `pd.distance`. Labels sit 1px either
 * side of the point (`di.mrc` is unset). With a tree (`TOO_MANY_POINTS`), `x` mode only searches the y range shown.
 */
function glHover(t, xa, ya, xval, yval, mode, pd) {
    const xpx = l2p(xa, xval);
    const ypx = l2p(ya, yval);
    const n = t.x.length;
    let index = -1;
    let distance = pd.distance;
    let dxy = 0;
    if (mode === 'x') {
        const [y0, y1] = [min(...ya.range), max(...ya.range)];
        for (let i = 0; i < n; i++) {
            const x = t.x[i];
            const y = t.y[i];
            if (x === undefined || y === undefined || (t.gl.tree && !(y >= y0 && y <= y1)))
                continue;
            const dx = abs(l2p(xa, x) - xpx);
            if (dx < distance) {
                distance = dx;
                const dy = l2p(ya, y) - ypx;
                dxy = sqrt(dx * dx + dy * dy);
                index = i;
            }
        }
    }
    else {
        for (let i = n - 1; i >= 0; i--) {
            const x = t.x[i];
            const y = t.y[i];
            if (x === undefined || y === undefined)
                continue;
            const dx = l2p(xa, x) - xpx;
            const dy = l2p(ya, y) - ypx;
            const d = sqrt(dx * dx + dy * dy);
            if (d < distance) {
                distance = dxy = d;
                index = i;
            }
        }
    }
    if (index < 0)
        return null;
    const xc = l2p(xa, t.x[index]);
    const yc = l2p(ya, t.y[index]);
    return {
        trace: t,
        index,
        distance,
        spikeDistance: dxy,
        x0: xc - 1,
        x1: xc + 1,
        y0: yc - 1,
        y1: yc + 1,
        xLabelVal: t.x[index],
        yLabelVal: t.y[index],
        ...t.xData && { xData: t.xData[index] },
        ...t.yData && { yData: t.yData[index] },
        color: t.color,
        text: fillText(t, index),
    };
}
/**
 * `getClosest` for a monotone-in-|x - xval| distance over sorted valid x: the minimum sits at the
 * insertion point's neighbors; ties (duplicates, equal rounded pixels, equidistant neighbors) go to
 * the largest index, as plotly's `<=` scan gives.
 */
function sortedClosestX(x, xval, dist, cap) {
    const n = x.length;
    const j = lowerBound(x, xval);
    const prevValid = (k) => { while (k >= 0 && x[k] === undefined)
        k--; return k; };
    const nextValid = (k) => { while (k < n && x[k] === undefined)
        k++; return k; };
    const l = prevValid(j - 1);
    const r = nextValid(j);
    const dl = l >= 0 ? dist(l) : Infinity;
    const dr = r < n ? dist(r) : Infinity;
    const d = min(dl, dr);
    if (!(d <= cap))
        return null;
    if (dr === d) {
        // run right while tied
        let k = r;
        for (let k2 = nextValid(r + 1); k2 < n && dist(k2) === d; k2 = nextValid(k2 + 1))
            k = k2;
        return { index: k, distance: d };
    }
    return { index: l, distance: d };
}
/** `getClosest` with plotly's `dxy`, pruned by `|dx| - rad` (a lower bound of `dxy`). */
function sortedClosestXY(x, xval, dxRaw, rad, dist, cap) {
    const n = x.length;
    const j = lowerBound(x, xval);
    let best = cap;
    let index = -1;
    const consider = (k) => {
        const d = dist(k);
        if (d < best || (d === best && k > index)) {
            best = d;
            index = k;
        }
    };
    for (let k = j; k < n; k++) {
        if (x[k] === undefined)
            continue;
        if (dxRaw(k) - rad > best)
            break;
        consider(k);
    }
    for (let k = j - 1; k >= 0; k--) {
        if (x[k] === undefined)
            continue;
        if (dxRaw(k) - rad > best)
            break;
        consider(k);
    }
    return index < 0 ? null : { index, distance: best };
}
/** plotly: bar/hover.ts#getTraceColor */
function barTraceColor(t) {
    return t.color;
}
function barHover(t, xa, ya, xval, yval, mode, pd, finiteRange) {
    const isClosest = mode === 'closest';
    const isH = t.orientation === 'h';
    const [pa, sa] = isH ? [ya, xa] : [xa, ya];
    // bars' sizes are data units (on a log axis too, as plotly's), and so is what the pointer's compared with
    const [posVal, sizeVal] = isH ? [yval, l2c(sa, xval)] : [xval, l2c(sa, yval)];
    const thisBarMinPos = (d) => d.center - d.w / 2;
    const thisBarMaxPos = (d) => d.center + d.w / 2;
    let minPos = isClosest ? thisBarMinPos : (d) => min(thisBarMinPos(d), d.p - t.bardelta / 2);
    let maxPos = isClosest ? thisBarMaxPos : (d) => max(thisBarMaxPos(d), d.p + t.bardelta / 2);
    const pRangeCalc = abs(pa.range[1] - pa.range[0]);
    const posInbox = (lo, hi, maxDistance) => {
        if (finiteRange)
            maxDistance = 0;
        return inbox(lo - posVal, hi - posVal, maxDistance + min(1, abs(hi - lo) / pRangeCalc) - 1);
    };
    const top = (d) => d.b + d.s;
    const positionFn = (d) => posInbox(minPos(d), maxPos(d), pd.maxHoverDistance);
    const thisBarPositionFn = (d) => posInbox(thisBarMinPos(d), thisBarMaxPos(d), pd.maxSpikeDistance);
    const sizeFn = (d) => {
        const s = top(d);
        return inbox(d.b - sizeVal, s - sizeVal, pd.maxHoverDistance + (s - sizeVal) / (s - d.b) - 1);
    };
    const thisBarSizeFn = (d) => {
        const s = top(d);
        return inbox(d.b - sizeVal, s - sizeVal, pd.maxSpikeDistance + (s - sizeVal) / (s - d.b) - 1);
    };
    const [dxf, dyf] = isH ? [sizeFn, positionFn] : [positionFn, sizeFn];
    const distfn = mode === 'closest' ? (d) => (dxf(d) + dyf(d)) / 2 : mode === 'x' ? dxf : dyf;
    const found = scanClosest(t.bars.length, k => distfn(t.bars[k]), pd.distance);
    if (!found)
        return null;
    const di = t.bars[found.index];
    if (di.p === undefined)
        return null;
    if (!isClosest) {
        minPos = d => min(thisBarMinPos(d), d.p - t.bargroupwidth / 2);
        maxPos = d => max(thisBarMaxPos(d), d.p + t.bargroupwidth / 2);
    }
    const sizePx = l2p(sa, clipC2l(sa.type, sa.range, top(di)));
    const extent = t.extents.get(t.extentKey(di.p));
    const pos0 = l2p(pa, isClosest ? minPos(di) : extent[0]);
    const pos1 = l2p(pa, isClosest ? maxPos(di) : extent[1]);
    const spikeDistance = (thisBarSizeFn(di) + thisBarPositionFn(di)) / 2;
    const posSpike = l2p(pa, di.p);
    // plotly: bar/hover.ts — `trace.base ? di.b + di.s : di.s`
    const value = t.hasBase ? di.b + di.s : di.s;
    const valueL = clipC2l(sa.type, sa.range, value);
    // a log axis's label for a data value (zero, which has no log10, included)
    const logged = sa.type === 'log'
        ? { label: dataHoverLabelText(sa.ticks, value, (isH ? t.xhoverformat : t.yhoverformat) || sa.hoverformat), data: value }
        : null;
    // plotly: histogram/hover.ts — the bin's span (`hoverLabelText` of `[ph0, ph1]`), or its one value
    const ph = t.histogram?.ph?.[di.i];
    const posFormat = (isH ? t.yhoverformat : t.xhoverformat) || pa.hoverformat;
    const posLabel = ph && (ph[1] !== ph[0]
        ? `${hoverLabelText(pa.ticks, ph[0], posFormat)} - ${hoverLabelText(pa.ticks, ph[1], posFormat)}`
        : hoverLabelText(pa.ticks, ph[0], posFormat));
    return {
        trace: t,
        index: di.i,
        distance: found.distance,
        spikeDistance,
        ...(isH
            ? { x0: sizePx, x1: sizePx, y0: pos0, y1: pos1, xLabelVal: valueL, yLabelVal: di.p, ySpike: posSpike, ...logged && { xLabel: logged.label, xData: logged.data }, ...posLabel !== undefined && { yLabel: posLabel } }
            : { x0: pos0, x1: pos1, y0: sizePx, y1: sizePx, xLabelVal: di.p, yLabelVal: valueL, xSpike: posSpike, ...logged && { yLabel: logged.label, yData: logged.data }, ...posLabel !== undefined && { xLabel: posLabel } }),
        color: barTraceColor(t),
        text: fillText(t, di.i),
    };
}
/** plotly: heatmap/hover.ts — the cell under the pointer (in any hover mode), labeled at its value's position (its
 *  center, or `x` / `y` where they give centers) with `x: …<br>y: …<br>z: …`. */
function heatmapHover(t, xa, ya, xval, yval, pd) {
    const { x, y, z, xc, yc } = t.calc;
    const cell = t.cell(t.calc, l2c(xa, xval), l2c(ya, yval));
    if (!cell)
        return null;
    const [ny, nx] = cell;
    let { x0, x1, y0, y1 } = cellPx(t, xa, ya, cell);
    let xl = xc ? xc[nx] : (x[nx] + x[nx + 1]) / 2;
    let yl = yc ? yc[ny] : (y[ny] + y[ny + 1]) / 2;
    if (xa.type === 'category')
        xl = x[nx];
    if (ya.type === 'category')
        yl = y[ny];
    if (t.zsmooth) {
        x0 = x1 = c2p(xa, xl);
        y0 = y1 = c2p(ya, yl);
    }
    const zVal = z[ny]?.[nx];
    if (zVal === undefined && !t.hoverongaps)
        return null;
    const at = (grid) => Array.isArray(grid) && Array.isArray(grid[ny]) ? grid[ny][nx] : undefined;
    const v = Array.isArray(t.cellHovertext) && Array.isArray(t.cellHovertext[ny]) ? at(t.cellHovertext) : at(t.cellText);
    const n = max(0, ...z.map(r => r.length));
    // plotly's dummy z axis: linear, over the color range
    const zAxis = {
        type: 'linear', letter: 'y', range: t.zrange, dtick: 1, tick0: 0, tickround: 0, tickexponent: 0,
        exponentformat: 'B', separatethousands: false, minexponent: 3, tickmode: 'auto',
    };
    return {
        trace: t,
        index: ny * n + nx,
        cell: [ny, nx],
        distance: pd.maxHoverDistance,
        spikeDistance: pd.maxSpikeDistance,
        x0,
        x1,
        y0,
        y1,
        xLabelVal: c2l(xa, xl),
        yLabelVal: c2l(ya, yl),
        ...xa.type === 'log' && { xData: xl },
        ...ya.type === 'log' && { yData: yl },
        color: t.color,
        text: v || v === 0 ? String(v) : undefined,
        zLabelVal: zVal,
        zLabel: hoverLabelText(zAxis, zVal ?? NaN, t.zhoverformat),
    };
}
/** Calcdata → px along an axis (log axes: calcdata is the data) */
const c2l = (ax, v) => ax.type === 'log' ? (v > 0 ? Math.log10(v) : NaN) : v;
const c2p = (ax, v) => l2p(ax, c2l(ax, v));
/** A heatmap cell's bounds, px from its axes' starts */
function cellPx(t, xa, ya, [ny, nx]) {
    const { x, y } = t.calc;
    return { x0: c2p(xa, x[nx]), x1: c2p(xa, x[nx + 1]), y0: c2p(ya, y[ny]), y1: c2p(ya, y[ny + 1]) };
}
/** A cell's trace, when it's a heatmap's (with cells: not `zsmooth`) and has that cell */
function cellTrace(model, ref) {
    const t = model.traces.find(t => t.index === ref.trace);
    if (t?.kind !== 'heatmap' || t.zsmooth)
        return null;
    const [ny, nx] = ref.cell;
    return ny >= 0 && nx >= 0 && ny < t.calc.y.length - 1 && nx < t.calc.x.length - 1 ? t : null;
}
/** A heatmap cell's box on the figure (px), clipped to its panel; `null` out of view, or for a cell the trace doesn't
 *  have (`zsmooth`: none) */
export function cellBox(model, ref) {
    const t = cellTrace(model, ref);
    if (!t)
        return null;
    const xa = xAxisOf(model, t);
    const ya = yAxisOf(model, t);
    const b = cellPx(t, xa, ya, ref.cell);
    const [x0, x1] = [max(min(b.x0, b.x1), 0), min(max(b.x0, b.x1), xa.length)];
    const [y0, y1] = [max(min(b.y0, b.y1), 0), min(max(b.y0, b.y1), ya.length)];
    if (!(x1 > x0 && y1 > y0))
        return null;
    return { x: xa.offset + x0, y: ya.offset + y0, width: x1 - x0, height: y1 - y0 };
}
/** The panel of the first heatmap with cells: where the keyboard's tab stop goes */
export function cellsPanel(model) {
    const t = model.traces.find(t => t.kind === 'heatmap' && !t.zsmooth);
    if (!t)
        return null;
    const xa = xAxisOf(model, t);
    const ya = yAxisOf(model, t);
    return { x: xa.offset, y: ya.offset, width: xa.length, height: ya.length };
}
/** A hover's cross: at its heatmap cell, else at its first other point */
export function hoverCrossAt(result) {
    if (!result)
        return null;
    const cell = result.points.find(p => p.cell && p.trace.kind === 'heatmap');
    if (cell)
        return { cell: { trace: cell.trace.index, cell: cell.cell } };
    const point = result.points.find(p => p.trace.kind !== 'heatmap' && p.index !== null);
    return point ? { trace: point.trace.index, x: point.xAnchor, y: point.yAnchor } : null;
}
/** A pinned point's cross: at its mark (a scatter trace's; `null` out of view) */
export function pointCrossAt(model, ref) {
    const c = pointCenter(model, ref);
    const t = model.traces.find(t => t.index === ref.trace);
    return c && t ? { trace: ref.trace, x: c.x - xAxisOf(model, t).offset, y: c.y - yAxisOf(model, t).offset } : null;
}
/** The band (index) of `edges` (a heatmap's cell bounds, calcdata) that `px` (along their axis) is in */
function bandAt(ax, edges, px) {
    for (let i = 0; i + 1 < edges.length; i++) {
        const [a, b] = [c2p(ax, edges[i]), c2p(ax, edges[i + 1])];
        if (px >= min(a, b) && px < max(a, b))
            return i;
    }
    return null;
}
/** A scatter trace's point nearest the middle of `[lo, hi)` (px from its axis's start, along x or y), within it */
function pointIn(model, t, letter, lo, hi) {
    const ax = letter === 'x' ? xAxisOf(model, t) : yAxisOf(model, t);
    const vs = letter === 'x' ? t.x : t.y;
    const mid = (lo + hi) / 2;
    let [best, nearest] = [-1, Infinity];
    for (let k = 0; k < vs.length; k++) {
        const v = vs[k];
        if (v === undefined || t.x[k] === undefined || t.y[k] === undefined)
            continue;
        const px = l2p(ax, v);
        if (px >= lo && px < hi && abs(px - mid) < nearest)
            [best, nearest] = [k, abs(px - mid)];
    }
    if (best < 0)
        return null;
    const index = t.stack ? t.stack.i[best] : best;
    return index === null ? null : { trace: t.index, index };
}
/** The cross at a heatmap cell with `hovercross`, or (at another trace's point) on the heatmaps with one on its axes, at
 *  the cells there (a line's under a heatmap: the column at its x). `null` with none, or out of view */
export function hoverCross(model, at) {
    if (!at)
        return null;
    const of = 'cell' in at ? null : model.traces.find(t => t.index === at.trace);
    const crossed = model.traces.flatMap(t => {
        if (t.kind !== 'heatmap' || t.zsmooth || !t.cross)
            return [];
        const [xa, ya] = [xAxisOf(model, t), yAxisOf(model, t)];
        if ('cell' in at)
            return at.cell.trace === t.index ? [{ t, xa, ya, row: t.cross.row ? at.cell.cell[0] : null, column: t.cross.column ? at.cell.cell[1] : null }] : [];
        if (!of)
            return [];
        const column = t.cross.column && t.xaxis === of.xaxis ? bandAt(xa, t.calc.x, at.x) : null;
        const row = t.cross.row && t.yaxis === of.yaxis ? bandAt(ya, t.calc.y, at.y) : null;
        return [{ t, xa, ya, row, column }];
    });
    const cross = { veil: [], cells: [], rails: [], bands: [], points: [] };
    const { veil, cells, rails, bands, points } = cross;
    for (const { t, xa, ya, row, column } of crossed) {
        const st = t.cross;
        // (px from the axes' starts, in view)
        const span = (ax, a, b) => {
            const [lo, hi] = [max(min(a, b), 0), min(max(a, b), ax.length)];
            return hi > lo ? [lo, hi] : null;
        };
        const { x, y, z } = t.calc;
        const ext = [span(xa, c2p(xa, x[0]), c2p(xa, x[x.length - 1])), span(ya, c2p(ya, y[0]), c2p(ya, y[y.length - 1]))];
        const col = column === null ? null : span(xa, c2p(xa, x[column]), c2p(xa, x[column + 1]));
        const rw = row === null ? null : span(ya, c2p(ya, y[row]), c2p(ya, y[row + 1]));
        if (!ext[0] || !ext[1] || (!col && !rw))
            continue;
        // (the cells' extent cut at the row and column: each piece in neither is veiled)
        const pieces = (e, cut) => cut ? [[e[0], cut[0], false], [cut[0], cut[1], true], [cut[1], e[1], false]] : [[e[0], e[1], false]];
        if (st.fade) {
            for (const [x0, x1, inCol] of pieces(ext[0], col)) {
                for (const [y0, y1, inRow] of pieces(ext[1], rw)) {
                    if (!inCol && !inRow && x1 > x0 && y1 > y0)
                        veil.push({ x: xa.offset + x0, y: ya.offset + y0, width: x1 - x0, height: y1 - y0, opacity: st.fade });
                }
            }
        }
        // (grown by `widen`, within the axis; a cell's own box is inset by half its gap)
        const grown = (ax, [lo, hi], gap) => [max(lo + gap / 2 - st.widen / 2, 0), min(hi - gap / 2 + st.widen / 2, ax.length)];
        const [xg, yg] = st.gap;
        const colAt = col && grown(xa, col, xg);
        const rowAt = rw && grown(ya, rw, yg);
        if (st.widen || st.brighten) {
            const white = { r: 255, g: 255, b: 255, a: 1 };
            const colored = (v) => {
                const c = st.color(v);
                const rgba = st.brighten ? parseColor(c) : null;
                return rgba ? toRgbString(mix(rgba, { ...white, a: rgba.a }, 100 * st.brighten)) : c;
            };
            // (the row's cells, then the column's over them)
            if (rowAt) {
                for (let c = 0; c + 1 < x.length; c++) {
                    const v = z[row][c], s = span(xa, c2p(xa, x[c]), c2p(xa, x[c + 1]));
                    if (v === undefined || !s)
                        continue;
                    const [x0, x1] = [s[0] + xg / 2, s[1] - xg / 2];
                    if (x1 > x0)
                        cells.push({ x: xa.offset + x0, y: ya.offset + rowAt[0], width: x1 - x0, height: rowAt[1] - rowAt[0], color: colored(v), part: 'row' });
                }
            }
            if (colAt) {
                for (let r = 0; r + 1 < y.length; r++) {
                    const v = z[r][column], s = span(ya, c2p(ya, y[r]), c2p(ya, y[r + 1]));
                    if (v === undefined || !s)
                        continue;
                    const [y0, y1] = [s[0] + yg / 2, s[1] - yg / 2];
                    if (y1 > y0)
                        cells.push({ x: xa.offset + colAt[0], y: ya.offset + y0, width: colAt[1] - colAt[0], height: y1 - y0, color: colored(v), part: 'column' });
                }
            }
        }
        if (st.outline) {
            const o = st.outline;
            if (colAt)
                for (const px of [colAt[0] - o / 2, colAt[1] + o / 2])
                    rails.push({ x1: xa.offset + px, y1: ya.offset + ext[1][0], x2: xa.offset + px, y2: ya.offset + ext[1][1], width: o });
            if (rowAt)
                for (const py of [rowAt[0] - o / 2, rowAt[1] + o / 2])
                    rails.push({ x1: xa.offset + ext[0][0], y1: ya.offset + py, x2: xa.offset + ext[0][1], y2: ya.offset + py, width: o });
        }
        // (the bands: the row's and column's bounds, grown by `widen`)
        const band = (ax, b) => [max(b[0] - st.widen / 2, 0), min(b[1] + st.widen / 2, ax.length)];
        const colBand = col && band(xa, col);
        const rowBand = rw && band(ya, rw);
        for (const s of model.subplots) {
            const own = s.xaxis === t.xaxis && s.yaxes.includes(t.yaxis);
            if (own)
                continue;
            if (colBand && s.xaxis === t.xaxis) {
                const pa = axisById(model, s.yaxes[0]);
                bands.push({ x: xa.offset + colBand[0], y: pa.offset, width: colBand[1] - colBand[0], height: pa.length });
            }
            if (rowBand && s.yaxes.includes(t.yaxis)) {
                const pa = axisById(model, s.xaxis);
                bands.push({ x: pa.offset, y: ya.offset + rowBand[0], width: pa.length, height: rowBand[1] - rowBand[0] });
            }
        }
        // (the other traces' points in the column (row): not the one the cross is at)
        for (const u of model.traces) {
            if (u.kind !== 'scatter' || ('cell' in at ? false : u.index === at.trace))
                continue;
            const p = col && u.xaxis === t.xaxis ? pointIn(model, u, 'x', col[0], col[1]) : rw && u.yaxis === t.yaxis ? pointIn(model, u, 'y', rw[0], rw[1]) : null;
            if (p && !points.some(q => q.trace === p.trace && q.index === p.index))
                points.push(p);
        }
    }
    return veil.length || cells.length || rails.length || bands.length ? cross : null;
}
/** A scatter point's center on the figure (px), and its color; `null` out of view, or for a point that isn't a scatter
 *  trace's (a bar's, a cell) */
export function pointCenter(model, ref) {
    const t = model.traces.find(t => t.index === ref.trace);
    if (t?.kind !== 'scatter')
        return null;
    // (stacked: `x` / `y` are in x order)
    const i = t.stack ? t.stack.i.indexOf(ref.index) : ref.index;
    const [x, y] = [t.x[i], t.y[i]];
    if (x === undefined || y === undefined)
        return null;
    const xa = xAxisOf(model, t);
    const ya = yAxisOf(model, t);
    const [xc, yc] = [l2p(xa, x), l2p(ya, y)];
    if (!(xc >= 0 && xc <= xa.length && yc >= 0 && yc <= ya.length))
        return null;
    return { x: xa.offset + xc, y: ya.offset + yc, color: Array.isArray(t.color) ? t.color[i] : t.color };
}
/** Whether a hover there finds the cell: one with a value, or any with `hoverongaps` */
const hoverable = (t, [ny, nx]) => t.hoverongaps || t.calc.z[ny]?.[nx] !== undefined;
/** The cell an arrow key steps to from one in view: the next that hovers, that way on screen; `null` past the last in
 *  view */
export function stepCell(model, from, step) {
    const t = cellTrace(model, from);
    if (!t)
        return null;
    const { x, y } = t.calc;
    const horizontal = step === 'left' || step === 'right';
    // (which way the index runs on screen: right along x, down along y)
    const ax = horizontal ? xAxisOf(model, t) : yAxisOf(model, t);
    const bounds = horizontal ? x : y;
    const runs = c2p(ax, bounds[bounds.length - 1]) - c2p(ax, bounds[0]);
    const d = (step === 'right' || step === 'down') === runs > 0 ? 1 : -1;
    let [ny, nx] = from.cell;
    for (;;) {
        if (horizontal)
            nx += d;
        else
            ny += d;
        const ref = { trace: from.trace, cell: [ny, nx] };
        // (out of view, or past the trace's last: so is every cell after it)
        if (!cellBox(model, ref))
            return null;
        if (hoverable(t, ref.cell))
            return ref;
    }
}
/** Where the keyboard starts with nothing hovered or pinned: the cell in the middle of the first heatmap's panel (or
 *  the next one that hovers) */
export function middleCell(model) {
    const t = model.traces.find((t) => t.kind === 'heatmap' && !t.zsmooth);
    if (!t)
        return null;
    const mid = (ax) => l2c(ax, p2l(ax, ax.length / 2));
    const cell = t.cell(t.calc, mid(xAxisOf(model, t)), mid(yAxisOf(model, t)));
    if (!cell)
        return null;
    const ref = { trace: t.index, cell };
    if (hoverable(t, cell))
        return ref;
    for (const s of ['right', 'left', 'up', 'down']) {
        const next = stepCell(model, ref, s);
        if (next)
            return next;
    }
    return null;
}
// ---------------------------------------------------------------------------
// cleanPoint
function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}
/** plotly `Lib.castOption`: a trace's value, or its point's where it's an array (a heatmap cell's `[row][column]`). */
function pointOption(v, p) {
    if (!Array.isArray(v))
        return v;
    if (p.index === null)
        return undefined;
    if (!p.cell)
        return v[p.index];
    const row = v[p.cell[0]];
    return Array.isArray(row) ? row[p.cell[1]] : undefined;
}
/** plotly: fx/hover.ts#cleanPoint (our trace types: no error bars). */
function cleanPoint(p, model) {
    const t = p.trace;
    const [xa, ya] = [xAxisOf(model, t), yAxisOf(model, t)];
    const hl = t.hoverlabel;
    const orientation = t.kind === 'bar' ? t.orientation : undefined;
    const posref = model.hovermode === 'closest' && orientation === 'h'
        ? xa.offset + (p.x0 + p.x1) / 2
        : ya.offset + (p.y0 + p.y1) / 2;
    const out = {
        trace: t,
        index: p.index,
        x0: clamp(p.x0, 0, xa.length),
        x1: clamp(p.x1, 0, xa.length),
        y0: clamp(p.y0, 0, ya.length),
        y1: clamp(p.y1, 0, ya.length),
        xAnchor: p.xSpike ?? (p.x0 + p.x1) / 2,
        yAnchor: p.ySpike ?? (p.y0 + p.y1) / 2,
        distance: p.distance,
        spikeDistance: p.spikeDistance,
        xSpike: p.xSpike,
        ySpike: p.ySpike,
        posref,
        color: p.color,
        xLabelVal: p.xLabelVal,
        yLabelVal: p.yLabelVal,
        xLabel: p.xLabel ?? hoverLabelText(xa.ticks, p.xLabelVal, t.xhoverformat || xa.hoverformat),
        yLabel: p.yLabel ?? hoverLabelText(ya.ticks, p.yLabelVal, t.yhoverformat || ya.hoverformat),
        xVal: p.xData ?? c2d(xa, p.xLabelVal),
        yVal: p.yData ?? c2d(ya, p.yLabelVal),
        ...p.cell && { cell: p.cell, zLabelVal: p.zLabelVal, zLabel: p.zLabel ?? (p.zLabelVal === undefined ? undefined : String(p.zLabelVal)) },
        name: t.name,
        text: p.text,
        hoverinfo: t.hoverinfo,
        hovertemplate: pointOption(t.hovertemplate, p),
        bgcolor: hl.bgcolor || undefined,
        borderColor: hl.bordercolor || undefined,
        fontFamily: hl.font.family || undefined,
        fontSize: hl.font.size || undefined,
        fontColor: hl.font.color || undefined,
        nameLength: hl.namelength,
        textAlign: hl.align,
    };
    const infomode = t.hoverinfo;
    if (infomode && infomode !== 'all') {
        const flags = infomode.split('+');
        if (!flags.includes('x'))
            out.xLabel = undefined;
        if (!flags.includes('y'))
            out.yLabel = undefined;
        if (!flags.includes('z'))
            out.zLabel = undefined;
        if (!flags.includes('text'))
            out.text = undefined;
        if (!flags.includes('name'))
            out.name = undefined;
    }
    return out;
}
// ---------------------------------------------------------------------------
// _hover
const isUnified = (m) => m === 'x unified' || m === 'y unified';
/** plotly: fx/hover.ts#orderRangePoints — bars (range points) after points. */
function orderRangePoints(points) {
    return [...points.filter(p => p.trace.kind !== 'bar'), ...points.filter(p => p.trace.kind === 'bar')];
}
/** plotly: fx/hover.ts#sortHoverData — by distance (`Array#sort` is stable, as plotly relies on), the hovered
 *  panel's points first when `first` (its main subplot, under `hoversubplots: 'axis'`) is given. */
function sortHoverData(points, first) {
    const byDistance = (ps) => ps.sort((a, b) => a.distance - b.distance);
    const inSubplot = points.filter(p => subplotOf(p.trace) === first);
    return orderRangePoints([...byDistance(inSubplot), ...byDistance(points.filter(p => subplotOf(p.trace) !== first))]);
}
function fillSpikePoint(p, axes) {
    if (!p)
        return null;
    return {
        axes,
        x: p.xSpike !== undefined ? p.xSpike : (p.x0 + p.x1) / 2,
        y: p.ySpike !== undefined ? p.ySpike : (p.y0 + p.y1) / 2,
        spikeDistance: p.spikeDistance,
        curveNumber: p.trace.index,
        xaxis: p.trace.xaxis,
        yaxis: p.trace.yaxis,
        color: p.color,
        pointNumber: p.index,
    };
}
/** plotly: fx/hover.ts#selectClosestPoint — under `hoversubplots: 'axis'` (`first`), only the hovered panel's points
 *  get spikes. */
function selectClosestPoint(points, spikedistance, spikeOnWinning, first) {
    let result = null;
    let minDistance = Infinity;
    points.forEach((p, i) => {
        if (first && subplotOf(p.trace) !== first)
            return;
        const d = spikeOnWinning && i === 0 ? -Infinity : p.spikeDistance;
        if (d <= minDistance && d <= spikedistance) {
            result = p;
            minDistance = d;
        }
    });
    return result;
}
/**
 * Hover at `pointer` (absolute SVG pixels). `null` when the pointer is off the plot area or hover
 * is disabled (plotly unhovers). Otherwise the hovered points (possibly none) and spike points.
 */
export function hoverPoints(model, pointer) {
    const hovermode = model.hovermode;
    if (!hovermode)
        return null;
    // the panel under the pointer (plotly: the subplot whose drag cover has it); `xpx` / `ypx` are from its left / top,
    // on every panel searched (plotly `p2c(xaArray, xpx)`)
    const inside = (ax, v) => v >= ax.offset && v <= ax.offset + ax.length;
    const panel = model.subplots.find(p => inside(axisById(model, p.xaxis), pointer.x) && inside(axisById(model, p.yaxes[0]), pointer.y));
    if (!panel)
        return null;
    const xa = axisById(model, panel.xaxis);
    const ya = axisById(model, panel.yaxes[0]);
    const xpx = pointer.x - xa.offset;
    const ypx = pointer.y - ya.offset;
    const keys = (p) => p.yaxes.map(y => `${p.xaxis}${y}`);
    // plotly `hoversubplots`: the panel's main subplot (`'single'`), with those overlaying it (`'overlaying'`), and in `x`
    // modes every panel along its x axis (`'axis'`: its `_subplotsWith`)
    const searched = new Set(model.hoversubplots === 'single' ? keys(panel).slice(0, 1)
        : model.hoversubplots === 'axis' && hovermode.charAt(0) === 'x' ? model.subplots.filter(p => p.xaxis === panel.xaxis).flatMap(keys)
            : keys(panel));
    const traces = model.traces.filter(t => searched.has(subplotOf(t)));
    /** plotly `firstYaxis`: set only under `'axis'` (in `x` / `y` modes), where the hovered panel's points sort first. */
    const first = model.hoversubplots === 'axis' && hovermode !== 'closest' ? keys(panel)[0] : null;
    const xval = p2l(xa, xpx);
    const hoverdistance = model.hoverdistance === -1 ? Infinity : model.hoverdistance;
    const spikedistance = model.spikedistance === -1 ? Infinity : model.spikedistance;
    const mode1 = isUnified(hovermode) ? hovermode.charAt(0) : hovermode;
    let hoverData = [];
    let distance = Infinity;
    let vLinePoint = null;
    let hLinePoint = null;
    const hasSpikeSnap = (ax) => !!ax.spikes && ax.spikes.snap !== 'hovered data';
    const search = (t, xv, yv, mode, pd, finiteRange) => t.kind === 'scatter' ? scatterHover(t, xAxisOf(model, t), yAxisOf(model, t), xv, yv, mode, pd)
        : t.kind === 'heatmap' ? heatmapHover(t, xAxisOf(model, t), yAxisOf(model, t), xv, yv, pd)
            : barHover(t, xAxisOf(model, t), yAxisOf(model, t), xv, yv, mode, pd, finiteRange);
    const findHoverPoints = (custom) => {
        for (const t of traces) {
            const traceXa = xAxisOf(model, t);
            const traceYa = yAxisOf(model, t);
            const [xv, yv] = custom ?? [p2l(traceXa, xpx), p2l(traceYa, ypx)];
            const before = hoverData.length;
            if (hoverdistance !== 0) {
                const pd = { distance: min(distance, hoverdistance), maxHoverDistance: hoverdistance, maxSpikeDistance: spikedistance };
                const p = search(t, xv, yv, mode1, pd, true);
                if (p && isNum(p.x0) && isNum(p.y0))
                    hoverData.push(cleanPoint(p, model));
            }
            if (hovermode === 'closest' && hoverData.length > before) {
                hoverData.splice(0, before);
                distance = hoverData[0].distance;
            }
            // spikes for traces nothing hovers (only with `spikesnap` other than 'hovered data')
            if (spikedistance !== 0 && hoverData.length === 0 && (hasSpikeSnap(traceXa) || hasSpikeSnap(traceYa))) {
                const pd = { distance: spikedistance, maxHoverDistance: hoverdistance, maxSpikeDistance: spikedistance };
                // (plotly uses these points as `hoverPoints` returns them: no `cleanPoint` clamping)
                const raw = search(t, xv, yv, 'closest', pd, false);
                const cp = raw && raw.spikeDistance <= spikedistance ? raw : null;
                if (cp && isNum(cp.x0) && isNum(cp.y0)) {
                    if (hasSpikeSnap(traceXa)) {
                        const v = fillSpikePoint(cp, 'x');
                        if (!vLinePoint || vLinePoint.spikeDistance > v.spikeDistance)
                            vLinePoint = v;
                    }
                    if (hasSpikeSnap(traceYa)) {
                        const h = fillSpikePoint(cp, 'y');
                        if (!hLinePoint || hLinePoint.spikeDistance > h.spikeDistance)
                            hLinePoint = h;
                    }
                }
            }
        }
    };
    findHoverPoints();
    hoverData = sortHoverData(hoverData, first);
    const spikeOnWinning = mode1 !== 'closest' && !!hoverData[0] && hoverData[0].trace.kind === 'scatter';
    if (spikedistance !== 0 && hoverData.length) {
        hLinePoint = fillSpikePoint(selectClosestPoint(hoverData.filter(p => !!yAxisOf(model, p.trace).spikes), spikedistance, spikeOnWinning, first), 'y');
        vLinePoint = fillSpikePoint(selectClosestPoint(hoverData.filter(p => !!xAxisOf(model, p.trace).spikes), spikedistance, spikeOnWinning, first), 'x');
    }
    if (hoverData.length && mode1 !== 'closest') {
        // compare mode (`x`, and unified via its first letter): every trace at the winner's position
        const winning = hoverData[0];
        const initLen = 1;
        hoverData = [winning];
        // plotly `getCoord`: the winner's `xVal`/`yVal` back to linear (dates round-trip a date string)
        const coord = (ax, v) => ax.type === 'date' ? dateToMs(msToDate(v)) : v;
        const winX = coord(xAxisOf(model, winning.trace), winning.xLabelVal);
        const winY = coord(yAxisOf(model, winning.trace), winning.yLabelVal);
        findHoverPoints([winX, winY]);
        const finalPoints = [];
        const seen = new Map();
        const insert = (p) => {
            const key = p.trace.index;
            const id = seen.get(key);
            if (id === undefined) {
                seen.set(key, finalPoints.length + 1);
                finalPoints.push(p);
            }
            else {
                const oldId = id - 1;
                if (oldId > 0 && abs(p.distance) < abs(finalPoints[oldId].distance))
                    finalPoints[oldId] = p;
            }
        };
        for (let k = 0; k < initLen; k++)
            insert(hoverData[k]);
        for (let k = hoverData.length - 1; k > initLen - 1; k--)
            insert(hoverData[k]);
        hoverData = sortHoverData(finalPoints, first);
    }
    return { mode: hovermode, points: hoverData, hLinePoint, vLinePoint, pointer, xval: l2c(xa, xval), yval: l2c(ya, p2l(ya, ypx)) };
}
/** plotly: fx/hover.ts#hoverChanged — whether a new result should emit `onHover`. */
export function hoverChanged(prev, next) {
    const a = prev?.points ?? [];
    const b = next?.points ?? [];
    if (!prev?.points.length || a.length !== b.length)
        return true;
    return a.some((p, i) => p.trace.index !== b[i].trace.index || p.index !== b[i].index);
}
export function placedEventPoint(p, model) {
    return { ...eventPoint(p), xpx: xAxisOf(model, p.trace).offset + p.xAnchor, ypx: yAxisOf(model, p.trace).offset + p.yAnchor };
}
export function eventPoint(p) {
    const t = p.trace;
    const out = {
        curveNumber: t.index,
        pointNumber: p.index,
        pointIndex: p.index,
        x: p.xVal,
        y: p.yVal,
        data: t.input,
        fullData: { index: t.index, name: t.name, type: t.input.type ?? 'scatter' },
    };
    if (t.kind === 'bar' && t.histogram && p.index !== null) {
        // plotly: histogram/event_data.ts
        const pts = t.histogram.pts[p.index];
        delete out.pointNumber;
        delete out.pointIndex;
        Object.assign(out, { binNumber: p.index, pointNumbers: pts, pointIndices: pts });
    }
    else if (t.kind === 'bar') {
        out.label = t.orientation === 'h' ? p.yVal : p.xVal;
        out.value = t.orientation === 'h' ? p.xVal : p.yVal;
        const mean = p.index === null ? undefined : t.groupmean?.row[p.index];
        if (mean !== undefined)
            out.groupmean = mean;
    }
    // (a heatmap's arrays are `[row][column]`)
    const { cell } = p;
    const arr = (v) => {
        if (!Array.isArray(v) || p.index === null)
            return undefined;
        if (!cell)
            return v[p.index];
        const row = v[cell[0]];
        return Array.isArray(row) ? row[cell[1]] : undefined;
    };
    if (cell) {
        out.pointNumber = out.pointIndex = cell;
        // (in a gap: the data's own value, as plotly's `appendArrayPointValue`)
        const z = p.zLabelVal ?? arr(t.input.z);
        if (z !== undefined)
            out.z = z;
    }
    if (t.customdata) {
        const v = arr(t.customdata);
        if (v !== undefined)
            out.customdata = v;
    }
    const text = arr(t.kind === 'heatmap' ? t.cellText : t.text);
    if (text !== undefined)
        out.text = text;
    const hovertext = arr(t.kind === 'heatmap' ? t.cellHovertext : t.hovertext);
    if (hovertext !== undefined)
        out.hovertext = hovertext;
    return out;
}
