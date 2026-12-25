export interface Extreme {
    val: number;
    /** Pixel padding beyond `val` (e.g. marker radius). */
    pad: number;
    /** Whether this point also wants the 5%-of-length `extrapad`. */
    extrapad: boolean;
    /** Internal to `getAutoRange` (a clamped end that gets no padding). */
    nopad?: boolean;
}
export interface Extremes {
    min: Extreme[];
    max: Extreme[];
}
export interface FindExtremesOpts {
    /** Add plotly's 5%-of-length padding at both ends (unless an end is clamped by `tozero`). */
    padded?: boolean;
    /** Include zero, tightly if possible (linear axes only, as in plotly). */
    tozero?: boolean;
    /** Pixel pad per point (scalar or per-point array). */
    ppad?: number | number[];
    /** Pixel pads past the smallest / largest value, when they differ (instead of `ppad`; plotly
     *  `ppadminus` / `ppadplus`, which it swaps on y axes). */
    ppadMin?: number;
    ppadMax?: number;
}
export type AxisKind = 'linear' | 'log' | 'date' | 'category';
export declare function collapseMin(array: Extreme[], val: number, pad: number, opts: {
    tozero: boolean;
    extrapad: boolean;
}): void;
export declare function collapseMax(array: Extreme[], val: number, pad: number, opts: {
    tozero: boolean;
    extrapad: boolean;
}): void;
/**
 * Extremes of one trace's coordinates on one axis. plotly: autorange.ts#findExtremes (no
 * `vpad*`, log). `data` is already in linear space (ms for dates);
 * non-finite entries (plotly's `BADNUM`) are skipped.
 */
export declare function findExtremes(data: ArrayLike<number | undefined>, opts: FindExtremesOpts, kind: AxisKind): Extremes;
/** Merge several traces' extremes for one axis. plotly: autorange.ts#concatExtremes. */
export declare function concatExtremes(list: Extremes[]): Extremes;
export type RangeMode = 'normal' | 'tozero' | 'nonnegative';
/**
 * Autorange from merged extremes. plotly: autorange.ts#getAutoRange (+ `makePadFn`: pad =
 * `pt.pad + (pt.extrapad ? 5% of length : 0)`). Returns `null` when there are no extremes (plotly
 * then keeps the axis's default range).
 */
export declare function getAutoRange(extremes: Extremes, length: number, rangemode?: RangeMode): [number, number] | null;
