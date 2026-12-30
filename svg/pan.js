/**
 * plotly's `dragmode: 'pan'`: dragging the plot area shifts the ranges of the axes without `fixedrange`, and
 * `onRelayout` gets the new ranges at the end, keyed and formatted as plotly's (`'xaxis.range[0]'`, …; date
 * axes as date strings). Pure; `<SvgPlot>` does the dragging.
 */
import { AXIS_IDS, letterOf } from './schema.js';
import { AXIS_KEYS } from './movable.js';
import { linkedZoom } from './constraints.js';
import { ms2DateTime } from '../core/dates.js';
export { ms2DateTime };
/**
 * Per axis, what a pan of it is kept under (plotly `applyUIRevisions`, scoped per axis): its `uirevision` (default
 * the layout's) and its `range` / `autorange` input. Unlike plotly, pans are kept without any `uirevision` too.
 */
export function panKeys(layout) {
    const key = (id) => {
        const ax = layout[AXIS_KEYS[id]];
        return JSON.stringify([ax?.uirevision ?? layout.uirevision, ax?.range, ax?.autorange]);
    };
    return Object.fromEntries(AXIS_IDS.map(id => [id, key(id)]));
}
/** The kept ranges whose axes' keys haven't changed (null if none). */
export function keptRanges(kept, keys) {
    if (!kept)
        return null;
    const out = Object.fromEntries(Object.entries(kept.ranges).filter(([id]) => kept.keys[id] === keys[id]));
    return Object.keys(out).length ? out : null;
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
 *  long), now at `now`. The midpoint pans, and their spacing's change from `from` (default: theirs at `start`) zooms
 *  about it, so the values under the fingers stay under them. `null`, or under `MIN_PINCH`: they only pan. */
export function pinchRange(range, start, now, length, from = Math.abs(start[1] - start[0])) {
    const zoom = from === null || from < MIN_PINCH ? 1 : from / Math.max(Math.abs(now[1] - now[0]), MIN_PINCH);
    const span = range[1] - range[0];
    const v = range[0] + span * (start[0] + start[1]) / 2 / length;
    const lo = v - span * zoom * (now[0] + now[1]) / 2 / length;
    return [lo, lo + span * zoom];
}
/** How much two fingers' distance apart changes, as a fraction of where it began, before `touch: 'scrub'`'s fingers
 *  pinch: until then they only pan, so a slide doesn't creep in or out */
export const PINCH_DEADZONE = 0.08;
/** Whether two fingers that began `d0` px apart (in any direction) and are now `d` apart pinch, and if so, the spacing
 *  along x their zoom counts from (`pinchRange`'s `from`): `sx`, theirs now, less the part of the change the dead zone
 *  took (`PINCH_DEADZONE`), so the zoom starts where the dead zone ends, however far a move went past it. `null`
 *  within it: they pan. Fingers turning about each other keep their distance, and only pan. */
export function pinchFrom(d0, d, sx) {
    if (Math.abs(d - d0) < PINCH_DEADZONE * d0 || !d)
        return null;
    return d0 * (1 + Math.sign(d - d0) * PINCH_DEADZONE) * (sx / d);
}
/** x's range during a two-finger pinch with `touch: 'pan'`: `range` when the fingers were at `start` (px along an
 *  axis `length` px long), zoomed by the change in their spacing about the value between them then. They don't pan
 *  it (one finger does). Fingers under `MIN_PINCH` apart don't zoom it. */
export function pinchZoom(range, start, now, length) {
    const s0 = Math.abs(start[1] - start[0]);
    if (s0 < MIN_PINCH)
        return [range[0], range[1]];
    return zoomAbout(range, (start[0] + start[1]) / 2 / length, s0 / Math.max(Math.abs(now[1] - now[0]), MIN_PINCH));
}
/** `range` after a drag of `px` along an axis `length` px long: the data moves with the pointer, so dragging right
 *  (x) shows lower values, and dragging down (y) higher ones. */
export function panRange(range, id, px, length) {
    const shift = px * (range[1] - range[0]) / length * (letterOf(id) === 'x' ? -1 : 1);
    return [range[0] + shift, range[1] + shift];
}
/** px a finger's band along an x axis's tick labels is at least (`xLabelBand`), from the plot area's edge: a
 *  fingertip's, and then some */
export const LABEL_BAND_MIN = 32;
/** An x axis's tick-label band, where one finger pans x with `touch: 'scrub'` (there's nothing there to scrub): from
 *  the bottom edge of the plot area over its labels, past them by 12px, `LABEL_BAND_MIN` tall at least (within the
 *  figure); as wide as the axis, and its labels where they overhang it. `null` without labels. */
export function xLabelBand(scene, id) {
    const ax = id === 'x2' ? scene.xaxis2 : scene.xaxis;
    const boxes = ax?.ticks.flatMap(t => t.label ? [t.label.box] : []) ?? [];
    const panels = scene.subplots.filter(p => p.xaxis === id);
    if (!ax || !boxes.length || !panels.length)
        return null;
    const top = Math.min(...boxes.map(b => b.top));
    const bottom = Math.max(...boxes.map(b => b.bottom));
    const x0 = Math.min(panels[0].x, ...boxes.map(b => b.left));
    const x1 = Math.max(panels[0].x + panels[0].width, ...boxes.map(b => b.right));
    // (the panels' bottom edge nearest over the labels)
    const edge = Math.max(...panels.map(p => p.y + p.height).filter(y => y <= top + 0.5), Math.min(top, ...panels.map(p => p.y + p.height)));
    const y1 = Math.min(scene.height, Math.max(bottom + 12, edge + LABEL_BAND_MIN));
    return { x: x0, y: edge, width: x1 - x0, height: y1 - edge };
}
/** `range` within `bounds`, at its span: shifted back in, and no wider than they are. So a pan stops at an edge, a
 *  zoom out stops at the bounds, and a zoom about a point that would cross an edge keeps the edge in place, on every
 *  move of a drag (plotly's `limitRange` cuts a range at the end: its pans narrow, then snap). */
export function withinBounds(range, bounds) {
    if (!bounds)
        return [range[0], range[1]];
    const [lo, hi] = bounds;
    const rev = range[1] < range[0];
    let [a, b] = rev ? [range[1], range[0]] : [range[0], range[1]];
    const span = b - a;
    if (lo !== null && hi !== null && span >= hi - lo)
        [a, b] = [lo, hi];
    else if (lo !== null && a < lo)
        [a, b] = [lo, lo + span];
    else if (hi !== null && b > hi)
        [a, b] = [hi - span, hi];
    return rev ? [b, a] : [a, b];
}
/** plotly's `plotly_relayout` update for panned `ranges`: `{ 'xaxis.range[0]': …, 'xaxis.range[1]': … }` per axis. */
export function relayoutUpdate(ranges, types) {
    const out = {};
    for (const id of AXIS_IDS) {
        const r = ranges[id];
        if (!r)
            continue;
        const v = (n) => types[id] === 'date' ? ms2DateTime(n) : n;
        out[`${AXIS_KEYS[id]}.range[0]`] = v(r[0]);
        out[`${AXIS_KEYS[id]}.range[1]`] = v(r[1]);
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
 * `x` / `y`: whether any x / y axis zooms. `constrained` (the plot's x and y keep a ratio, `DragLinks`): past `MINZOOM`
 * px either way the box zooms both, grown to the plot area's aspect along the drag's lesser direction.
 */
export function zoomBox(start, end, [pw, ph], x, y, constrained = false) {
    const [x0, y0] = start;
    const x1 = Math.max(0, Math.min(pw, end[0]));
    const y1 = Math.max(0, Math.min(ph, end[1]));
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const [l, r, t, b] = [Math.min(x0, x1), Math.max(x0, x1), Math.min(y0, y1), Math.max(y0, y1)];
    if (constrained) {
        if (dx <= MINZOOM && dy <= MINZOOM)
            return { l, r: l, t: b, b, mode: '' };
        if (dx / pw > dy / ph) {
            const h = dx * ph / pw;
            return y0 > y1 ? { l, r, t: y0 - h, b, mode: 'xy' } : { l, r, t, b: y0 + h, mode: 'xy' };
        }
        const w = dy * pw / ph;
        return x0 > x1 ? { l: x0 - w, r, t, b, mode: 'xy' } : { l, r: x0 + w, t, b, mode: 'xy' };
    }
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
/** The new ranges for `box`, from the plot area's `ranges` and size, for the axes in `ids` its mode zooms, and those
 *  `links` carries along (plotly `zoomAxRanges`: by as much, about their centers). */
export function zoomRanges(box, ranges, ids, [pw, ph], links = { x: [], y: [] }) {
    const out = {};
    const zoomed = (letter, [f0, f1]) => {
        for (const id of ids) {
            const range = ranges[id];
            if (range && letterOf(id) === letter)
                out[id] = zoomRange(range, f0, f1);
        }
        for (const id of links[letter]) {
            const range = ranges[id];
            if (range)
                out[id] = linkedZoom(range, f0, f1);
        }
    };
    if (box.mode === 'x' || box.mode === 'xy')
        zoomed('x', [box.l / pw, box.r / pw]);
    if (box.mode === 'y' || box.mode === 'xy')
        zoomed('y', [(ph - box.b) / ph, (ph - box.t) / ph]);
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
