/**
 * `colorbar.highlight` (pltly's): a value v on a heatmap's colorbar picks out its cells: those near v, at or above it,
 * or at or below it. Cells match by their color's value (z clamped to the color range), as they're colored. Outside
 * the `heatmap` module: `<SvgPlot>` draws the highlight.
 */
const { max, min } = Math;
export const DEFAULT_HIGHLIGHT_BAND = 0.05;
/** A trace's `colorbar.highlight` / `highlightband`, resolved (`null`: off) */
export function colorbarHighlight(opts) {
    if (opts.highlight === false)
        return null;
    return { mode: opts.highlight ?? 'near', band: opts.highlightband ?? DEFAULT_HIGHLIGHT_BAND };
}
const clamp = (v, [z0, z1]) => min(max(v, min(z0, z1)), max(z0, z1));
/** The values `v` picks, `[lo, hi]`, within the color range `zrange` (`v` clamped to it) */
export function highlightRange(v, { mode, band }, zrange) {
    const lo = min(...zrange), hi = max(...zrange);
    const c = clamp(v, zrange);
    if (mode === 'above')
        return [c, hi];
    if (mode === 'below')
        return [lo, c];
    const b = band * (hi - lo);
    return [max(lo, c - b), min(hi, c + b)];
}
/** Whether a cell of value `z` matches `range`: by its color's value (clamped to `zrange`) */
export const highlightMatch = (z, [lo, hi], zrange) => {
    const c = clamp(z, zrange);
    return c >= lo && c <= hi;
};
/** How many of a heatmap's cells match `range`: its `z`, rows of columns (`undefined` where there's no number) */
export function highlightCount(z, range, zrange) {
    let n = 0;
    for (const row of z)
        for (const v of row)
            if (v !== undefined && highlightMatch(v, range, zrange))
                n++;
    return n;
}
/** The bar's value at pixel `y` (clamped to the bar): `zrange[0]` at its bottom, `zrange[1]` at its top */
export function zAtY({ y: top, height }, [z0, z1], y) {
    const f = height > 0 ? min(max((top + height - y) / height, 0), 1) : 0;
    return z0 + f * (z1 - z0);
}
/** The bar's pixel y of value `z` */
export function yOfZ({ y: top, height }, [z0, z1], z) {
    const f = z1 === z0 ? 0 : (z - z0) / (z1 - z0);
    return top + height - f * height;
}
/** A horizontal bar's value at pixel `x` (clamped to the bar): `zrange[0]` at its left end, `zrange[1]` at its right */
export function zAtX({ x: left, width }, [z0, z1], x) {
    const f = width > 0 ? min(max((x - left) / width, 0), 1) : 0;
    return z0 + f * (z1 - z0);
}
/** A horizontal bar's pixel x of value `z` */
export function xOfZ({ x: left, width }, [z0, z1], z) {
    const f = z1 === z0 ? 0 : (z - z0) / (z1 - z0);
    return left + f * width;
}
/** A bar's value at a point (its x along a horizontal bar, its y up a vertical one) */
export const zAtPoint = (cb, x, y) => cb.orientation === 'h' ? zAtX(cb.fill, cb.zrange, x) : zAtY(cb.fill, cb.zrange, y);
/** Where value `z` is along a bar: its x (horizontal) or y (vertical) */
export const posOfZ = (cb, z) => cb.orientation === 'h' ? xOfZ(cb.fill, cb.zrange, z) : yOfZ(cb.fill, cb.zrange, z);
