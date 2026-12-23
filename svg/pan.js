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
/** The axes a drag on the plot area pans: those the layout has, without `fixedrange`. */
export function panAxes(layout) {
    if (layout.dragmode !== 'pan')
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
/** `range` after a drag of `px` along an axis `length` px long: the data moves with the pointer, so dragging right
 *  (x) shows lower values, and dragging down (y) higher ones. */
export function panRange(range, id, px, length) {
    const shift = px * (range[1] - range[0]) / length * (id === 'x' ? -1 : 1);
    return [range[0] + shift, range[1] + shift];
}
const pad = (n, w) => String(n).padStart(w, '0');
/** plotly's `Lib.ms2DateTime(ms)` (full precision, Gregorian): `'YYYY-MM-DD'`, then ` HH:MM`, `:SS` and up to 4
 *  fraction digits (tenths of ms), each only when it or a later part isn't zero. */
export function ms2DateTime(ms) {
    const tenths = Math.floor((((ms + 0.05) % 1) + 1) % 1 * 10);
    const d = new Date(Math.round(ms - tenths / 10));
    const y = d.getUTCFullYear();
    let s = `${y < 0 ? '-' : ''}${pad(Math.abs(y), 4)}-${pad(d.getUTCMonth() + 1, 2)}-${pad(d.getUTCDate(), 2)}`;
    const [h, m, sec] = [d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()];
    let msec10 = d.getUTCMilliseconds() * 10 + tenths;
    if (h || m || sec || msec10) {
        s += ` ${pad(h, 2)}:${pad(m, 2)}`;
        if (sec || msec10) {
            s += `:${pad(sec, 2)}`;
            if (msec10) {
                let digits = 4;
                while (msec10 % 10 === 0) {
                    digits -= 1;
                    msec10 /= 10;
                }
                s += `.${pad(msec10, digits)}`;
            }
        }
    }
    return s;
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
