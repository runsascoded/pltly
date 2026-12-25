import { ms2DateTime } from '../core/dates.js';
export { ms2DateTime };
export const AXIS_KEYS = { x: 'xaxis', y: 'yaxis', y2: 'yaxis2' };
/**
 * Per axis, what a pan of it is kept under (plotly `applyUIRevisions`, scoped per axis): its `uirevision` (default
 * the layout's) and its `range` / `autorange` input. Unlike plotly, pans are kept without any `uirevision` too.
 */
export function panKeys(layout) {
    const key = (id) => {
        const ax = layout[AXIS_KEYS[id]];
        return JSON.stringify([ax?.uirevision ?? layout.uirevision, ax?.range, ax?.autorange]);
    };
    return { x: key('x'), y: key('y'), y2: key('y2') };
}
/** The kept ranges whose axes' keys haven't changed (null if none). */
export function keptRanges(kept, keys) {
    if (!kept)
        return null;
    const out = Object.fromEntries(Object.entries(kept.ranges).filter(([id]) => kept.keys[id] === keys[id]));
    return Object.keys(out).length ? out : null;
}
/** What a drag on the plot area does: plotly's `dragmode`, `'zoom'` unless set (`'select'` / `'lasso'` do nothing). */
export function dragMode(layout) {
    const mode = layout.dragmode === undefined ? 'zoom' : layout.dragmode;
    return mode === 'pan' || mode === 'zoom' ? mode : null;
}
/** The axes a drag on the plot area pans or zooms: those the layout has, without `fixedrange`. */
export function dragAxes(layout) {
    if (!dragMode(layout))
        return [];
    const ids = [];
    if (!layout.xaxis?.fixedrange)
        ids.push('x');
    if (!layout.yaxis?.fixedrange)
        ids.push('y');
    if (layout.yaxis2 && !layout.yaxis2.fixedrange)
        ids.push('y2');
    return ids;
}
/** The axes a wheel zooms (`config.scrollZoom`): those the layout has, without `fixedrange`, whatever the `dragmode`
 *  (plotly attaches its wheel handler to every drag cover). */
export function zoomAxes(layout) {
    const ids = [];
    if (!layout.xaxis?.fixedrange)
        ids.push('x');
    if (!layout.yaxis?.fixedrange)
        ids.push('y');
    if (layout.yaxis2 && !layout.yaxis2.fixedrange)
        ids.push('y2');
    return ids;
}
/** plotly `dragbox#zoomWheel`: how much a wheel event's `deltaY` scales the ranges (over 1 zooms out). */
export function wheelZoom(deltaY) {
    return Math.exp(Math.min(Math.max(deltaY, -20), 20) / 200);
}
/** `range` scaled by `zoom` about the value at fraction `f` of it (from its start: x's left, y's bottom), which
 *  stays put (plotly `zoomWheelOneAxis`). */
export function zoomAbout(range, f, zoom) {
    const v0 = range[0] + (range[1] - range[0]) * f;
    return [v0 + (range[0] - v0) * zoom, v0 + (range[1] - v0) * zoom];
}
/** Fingers closer than this (px, horizontally) only pan a pinch: they're stacked, not spread along x. */
export const MIN_PINCH = 24;
/** x's range during a two-finger gesture: `range` when the fingers were at `start` (px along an axis `length` px
 *  long), now at `now`. The midpoint pans, and the change in their spacing zooms about it, so the values under the
 *  fingers stay under them. Fingers that start under `MIN_PINCH` apart only pan. */
export function pinchRange(range, start, now, length) {
    const s0 = Math.abs(start[1] - start[0]);
    const zoom = s0 < MIN_PINCH ? 1 : s0 / Math.max(Math.abs(now[1] - now[0]), MIN_PINCH);
    const span = range[1] - range[0];
    const v = range[0] + span * (start[0] + start[1]) / 2 / length;
    const lo = v - span * zoom * (now[0] + now[1]) / 2 / length;
    return [lo, lo + span * zoom];
}
/** `range` after a drag of `px` along an axis `length` px long: the data moves with the pointer, so dragging right
 *  (x) shows lower values, and dragging down (y) higher ones. */
export function panRange(range, id, px, length) {
    const shift = px * (range[1] - range[0]) / length * (id === 'x' ? -1 : 1);
    return [range[0] + shift, range[1] + shift];
}
const AXIS_NAMES = { x: 'xaxis', y: 'yaxis', y2: 'yaxis2' };
/** plotly's `plotly_relayout` update for panned `ranges`: `{ 'xaxis.range[0]': …, 'xaxis.range[1]': … }` per axis. */
export function relayoutUpdate(ranges, types) {
    const out = {};
    for (const id of ['x', 'y', 'y2']) {
        const r = ranges[id];
        if (!r)
            continue;
        const v = (n) => types[id] === 'date' ? ms2DateTime(n) : n;
        out[`${AXIS_NAMES[id]}.range[0]`] = v(r[0]);
        out[`${AXIS_NAMES[id]}.range[1]`] = v(r[1]);
    }
    return out;
}
/** plotly `cartesian/constants`: a zoom box narrower than `MINDRAG` px in a direction doesn't zoom it; past `MINZOOM`
 *  px it zooms both. */
export const MINDRAG = 8;
export const MINZOOM = 20;
/**
 * plotly `dragbox#zoomMove`: the box a drag from `start` to `end` (plot-area px) selects, `[width, height]` the plot
 * area. A drag mostly along x zooms x, the box the plot's height (and likewise y); one long enough both ways, both.
 * `x` / `y`: whether any x / y axis zooms.
 */
export function zoomBox(start, end, [pw, ph], x, y) {
    const [x0, y0] = start;
    const x1 = Math.max(0, Math.min(pw, end[0]));
    const y1 = Math.max(0, Math.min(ph, end[1]));
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const [l, r, t, b] = [Math.min(x0, x1), Math.max(x0, x1), Math.min(y0, y1), Math.max(y0, y1)];
    if (!y || dy < Math.min(Math.max(dx * 0.6, MINDRAG), MINZOOM)) {
        return dx < MINDRAG || !x ? { l, r: l, t: b, b, mode: '' } : { l, r, t: 0, b: ph, mode: 'x' };
    }
    if (!x || dx < Math.min(dy * 0.6, MINZOOM))
        return { l: 0, r: pw, t, b, mode: 'y' };
    return { l, r, t, b, mode: 'xy' };
}
/** plotly `zoomAxRanges`: the part of `range` from fraction `f0` to `f1` of the axis (from its start: x's left,
 *  y's bottom). */
export function zoomRange(range, f0, f1) {
    const span = range[1] - range[0];
    return [range[0] + span * f0, range[0] + span * f1];
}
/** The new ranges for `box`, from the plot area's `ranges` and size, for the axes in `ids` its mode zooms. */
export function zoomRanges(box, ranges, ids, [pw, ph]) {
    const out = {};
    for (const id of ids) {
        const range = ranges[id];
        if (!range)
            continue;
        if (id === 'x' && box.mode !== 'y' && box.mode)
            out.x = zoomRange(range, box.l / pw, box.r / pw);
        if (id !== 'x' && (box.mode === 'y' || box.mode === 'xy'))
            out[id] = zoomRange(range, (ph - box.b) / ph, (ph - box.t) / ph);
    }
    return out;
}
/** plotly `updateZoombox`: the plot area, less the box (an even-odd path, dimmed). */
export function zoomboxPath({ l, r, t, b }, [pw, ph]) {
    return `M0,0H${pw}V${ph}H0V0M${l},${t}v${b - t}h${r - l}v-${b - t}h-${r - l}Z`;
}
/** plotly `xCorners` / `yCorners` / `xyCorners`: the box's corner marks; `start` is where the drag began. */
export function zoomCorners(box, [x0, y0]) {
    const { l, r, t, b, mode } = box;
    if (mode === 'x')
        return `M${l - 0.5},${y0 - MINZOOM - 0.5}h-3v${2 * MINZOOM + 1}h3ZM${r + 0.5},${y0 - MINZOOM - 0.5}h3v${2 * MINZOOM + 1}h-3Z`;
    if (mode === 'y')
        return `M${x0 - MINZOOM - 0.5},${t - 0.5}v-3h${2 * MINZOOM + 1}v3ZM${x0 - MINZOOM - 0.5},${b + 0.5}v3h${2 * MINZOOM + 1}v-3Z`;
    if (mode !== 'xy')
        return 'M0,0Z';
    const c = Math.floor(Math.min(b - t, r - l, MINZOOM) / 2);
    return `M${l - 3.5},${t - 0.5 + c}h3v${-c}h${c}v-3h-${c + 3}Z`
        + `M${r + 3.5},${t - 0.5 + c}h-3v${-c}h${-c}v-3h${c + 3}Z`
        + `M${r + 3.5},${b + 0.5 - c}h-3v${c}h${-c}v3h${c + 3}Z`
        + `M${l - 3.5},${b + 0.5 - c}h3v${c}h${c}v3h-${c + 3}Z`;
}
