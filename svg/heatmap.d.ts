/**
 * `heatmap` cells (plotly `traces/heatmap/`): the z grid cleaned (`clean_2d_array.ts`), the cells' bounds
 * (`make_bound_array.ts`, `calc.ts`), the image plotly paints them into (`plot.ts`), and the cell under the pointer
 * (`hover.ts`). Values are plotly's calcdata units (`c`): the data on log axes, ms on date axes, an index on category
 * axes.
 */
import type { AxisType } from './ticks.js';
import type { ColorArray } from './colorscale.js';
/** One axis, as a heatmap reads it. */
export interface HeatmapAxis {
    type: AxisType;
    /** Data → calcdata (`ax.d2c`; plotly's `makeCalcdata`). */
    d2c: (v: unknown) => number | undefined;
    /** Category axes: the axis's categories, in order (plotly `ax._categories`). */
    categories: string[] | null;
}
export interface HeatmapInput {
    z: readonly (readonly unknown[])[];
    x?: readonly unknown[];
    y?: readonly unknown[];
    x0?: unknown;
    dx?: number;
    y0?: unknown;
    dy?: number;
    transpose?: boolean;
}
export interface HeatmapCalc {
    /** Rows (along y) of columns (along x); `undefined` where there's no number. */
    z: (number | undefined)[][];
    /** The cells' bounds along x (one more than the columns), calcdata units. */
    x: number[];
    y: number[];
    /** The cells' centers, when `x` gave them (plotly `xCenter`). */
    xc: number[] | null;
    yc: number[] | null;
    /** Whether both axes are linear and the bounds evenly spaced (plotly `trace._islinear`). */
    islinear: boolean;
}
/** plotly: heatmap/clean_2d_array.ts — numbers (or `undefined`), transposed, and on category axes one column (row) per
 *  category, in the axis's order (the trace's `x` (`y`) names its columns (rows)). */
export declare function clean2dArray(zOld: readonly (readonly unknown[])[], input: HeatmapInput, xa: HeatmapAxis, ya: HeatmapAxis): (number | undefined)[][];
/** plotly: heatmap/xyz_defaults.ts#isValidZ — rows of arrays, one not empty, and a number in them (else the trace is
 *  hidden). */
export declare function isValidZ(z: readonly unknown[] | undefined): boolean;
/**
 * plotly: heatmap/make_bound_array.ts — `numbricks + 1` cell bounds: from centers (`arrayIn`, extended past the ends by
 * half a step; on log axes, geometrically), or bounds as given (one more value than cells), or every `dv` from `v0`
 * (also on category axes, from 0).
 */
export declare function makeBoundArray(arrayIn: readonly number[] | null, v0In: number | undefined, dvIn: number | undefined, numbricks: number, type: AxisType): number[];
/** plotly: heatmap/calc.ts (a 2D `z`; no gap filling, no period alignment, no range breaks). */
export declare function heatmapCalc(input: HeatmapInput, xa: HeatmapAxis, ya: HeatmapAxis): HeatmapCalc;
/** A painted cell, in the image's pixels: `[x0, y0)` to `[x1, y1)`. */
export interface HeatmapCell {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    /** Its value (not clamped to the color range). */
    z: number;
    /** `rgba(r, g, b, a)`. */
    color: string;
}
/** What plotly paints into its `<image>`: where the image goes (pixels from the axes' offsets), its own pixel size,
 *  and the cells. */
export interface HeatmapImage {
    x: number;
    y: number;
    width: number;
    height: number;
    /** The image's pixels: one per cell when `fast`, else one per screen pixel. */
    pxWidth: number;
    pxHeight: number;
    /** plotly's `'fast'` drawing (`zsmooth: 'fast'`, or evenly spaced cells with no gaps): a pixel a cell, stretched. */
    fast: boolean;
    /** Stretched smoothly (`zsmooth: 'fast'`: plotly leaves the browser's interpolation on), not pixelated. */
    smooth: boolean;
    cells: HeatmapCell[];
}
/**
 * plotly: heatmap/plot.ts (`zsmooth` false or `'fast'`) — the image's box (at most half a plot past each side, unless
 * `fast`) and its cells. `c2p`: calcdata → pixels from the axis's offset (`undefined` where it has none). `color`: z →
 * channels (rounded here, as plotly's); `colors`: their strings, by z, kept from a layout to the next. Only the cells in view are painted (with `'fast'`, a cell past each edge, for
 * its smoothing): plotly paints the rest for its pans to show, where ours lay the cells out again, so a heatmap much
 * wider than its view (a pan's room) costs what its view does.
 */
export declare function heatmapImage(calc: HeatmapCalc, { color, colors, xgap, ygap, zsmooth }: {
    color: (z: number) => ColorArray;
    colors?: Map<number, string>;
    xgap?: number;
    ygap?: number;
    zsmooth?: false | 'fast';
}, xa: {
    c2p: (v: number) => number | undefined;
    length: number;
}, ya: {
    c2p: (v: number) => number | undefined;
    length: number;
}): HeatmapImage | null;
/** plotly: heatmap/hover.ts — the cell under `(xval, yval)` (calcdata units), `[row, column]`, or `null` outside the
 *  cells. */
export declare function heatmapCell(calc: HeatmapCalc, xval: number, yval: number): [number, number] | null;
