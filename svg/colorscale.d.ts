/** `[fraction, color]` stops, from 0 to 1. */
export type ColorScale = [number, string][];
/** plotly: components/colorscale/scales.ts */
export declare const COLORSCALES: Record<string, ColorScale>;
export type ColorScaleName = keyof typeof COLORSCALES;
/** plotly: scales.ts#getScale (a name, or `[fraction, color]` stops; else RdBu), helpers.ts#flipScale. */
export declare function colorscaleOf(scl: string | ColorScale | undefined, reversescale?: boolean): ColorScale;
/** Whether `scl` is a scale `colorscaleOf` reads (not its RdBu fallback). */
export declare function isColorScale(scl: unknown): boolean;
/** A trace's color range options (plotly's `zmin` / `zmax` / `zauto` / `zmid`). */
export interface ColorRangeOpts {
    min?: number;
    max?: number;
    auto?: boolean;
    mid?: number;
}
/**
 * plotly: colorscale/defaults.ts (`zauto` defaults to whether `zmin` < `zmax` aren't both set; with it, they're
 * ignored) + calc.ts (the values' extent; `zmid` centers it; an empty one is ±0.5 around its value).
 */
export declare function colorRange(vals: Iterable<number | undefined>, opts: ColorRangeOpts): [number, number];
/** `[r, g, b, a]`: channels 0–255, not rounded; alpha 0–1. */
export type ColorArray = [number, number, number, number];
/**
 * plotly: helpers.ts#extractScale + #makeColorScaleFunc — d3 v3's clamped polylinear scale from the stops (at
 * `cmin + f × (cmax − cmin)`) to their colors (tinycolor's rounded channels), each channel interpolated.
 */
export declare function colorScaleFunc(scale: ColorScale, [cmin, cmax]: [number, number]): (v: number) => ColorArray;
