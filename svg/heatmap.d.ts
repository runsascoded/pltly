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
/** A cell as drawn (`heatmapCells`): its box, in the image's coordinates (absolute in a Scene), its value and color. */
export interface HeatmapCell {
    x: number;
    y: number;
    width: number;
    height: number;
    /** Its value (not clamped to the color range). */
    z: number;
    /** `rgba(r, g, b, a)`. */
    color: string;
}
/** A cell's pixels along one axis, `[start, end)`, from the image's left (top). */
export type HeatmapSpan = [number, number];
/** A heatmap's cells as a bitmap, a pixel a cell, in screen order (left to right, top to bottom: reversed where an
 *  axis runs the other way), RGBA (clear where there's no number). Built when its values, colors or axes' directions
 *  change, not as it moves: a canvas draws it stretched to the cells' places each frame (`drawImage`), so a frame
 *  costs what the screen's pixels do, not the cells. */
export interface HeatmapBitmap {
    width: number;
    height: number;
    rgba: Uint8ClampedArray;
}
/** The most cells a bitmap holds (a canvas's area in Safari); a bigger heatmap's cells are painted one by one */
export declare const BITMAP_MAX_CELLS = 16777216;
/** The most columns (rows) a bitmap holds (a canvas's side, in most browsers) */
export declare const BITMAP_MAX_SIDE = 16384;
/** What plotly paints into its `<image>`, and how: where the image goes (pixels from the axes' offsets), the cells'
 *  bitmap, and where its columns and rows go in the image. */
export interface HeatmapImage {
    x: number;
    y: number;
    width: number;
    height: number;
    /** plotly's `'fast'` drawing (`zsmooth: 'fast'`, or evenly spaced cells with no gaps): the bitmap stretched over the
     *  image. */
    fast: boolean;
    /** Stretched smoothly (`zsmooth: 'fast'`: plotly leaves the browser's interpolation on), not pixelated. */
    smooth: boolean;
    /** Rows (along y) of columns (along x), in data order (the trace's, cleaned). */
    z: readonly (readonly (number | undefined)[])[];
    /** How many columns and rows of cells (the longest row's length, and `z`'s). */
    columns: number;
    rows: number;
    /** Whether the bitmap's columns (rows) run against the data's. */
    xrev: boolean;
    yrev: boolean;
    /** The cells as a bitmap; `null` past `BITMAP_MAX_CELLS` / `BITMAP_MAX_SIDE`. */
    bitmap: HeatmapBitmap | null;
    /** Without `fast`: each of the bitmap's columns' (rows') pixels, in screen order, gaps left out; `null` where it
     *  isn't drawn (no bound, or nothing left of it). */
    colSpans: (HeatmapSpan | null)[] | null;
    rowSpans: (HeatmapSpan | null)[] | null;
    /** The same at the cells' own edges, unrounded: for a view that magnifies them (the loupe), where a column under a
     *  pixel wide, which `colSpans` rounds to one or none, keeps its width */
    colExact: (HeatmapSpan | null)[] | null;
    rowExact: (HeatmapSpan | null)[] | null;
    /** A cell's color, by its value: `rgba(…)`, channels rounded, as plotly's. */
    color: (z: number) => string;
}
/** A heatmap's cells as a bitmap, in screen order (`xrev` / `yrev`: its columns (rows) reversed from the data's). */
export declare function heatmapBitmap(z: readonly (readonly (number | undefined)[])[], n: number, color: (z: number) => ColorArray, xrev: boolean, yrev: boolean): HeatmapBitmap;
/**
 * plotly: heatmap/plot.ts (`zsmooth` false or `'fast'`) — the image's box (at most half a plot past each side, unless
 * `fast`), where its columns and rows go, and the cells' bitmap. `c2p`: calcdata → pixels from the axis's offset
 * (`undefined` where it has none). `color`: z → channels; `colors`: their strings, by z, kept from a layout to the
 * next; `bitmaps`: the bitmap, by the axes' directions, kept the same way (a layout costs the columns and rows, not
 * the cells: a pan lays a heatmap out each frame).
 */
export declare function heatmapImage(calc: HeatmapCalc, { color, colors, bitmaps, xgap, ygap, zsmooth }: {
    color: (z: number) => ColorArray;
    colors?: Map<number, string>;
    bitmaps?: Map<string, HeatmapBitmap | null>;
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
type Box = {
    x: number;
    y: number;
    width: number;
    height: number;
};
/** The bitmap's columns (rows) a heatmap draws in `view` (its image's coordinates): `[first, end)`, and their
 *  places in the image. `fast`: those in view, and one past each edge (plotly paints a smooth heatmap's edge with
 *  them); else those with a span in it (`exact`: at the cells' own edges, not rounded to pixels). */
export declare function heatmapSpans(image: HeatmapImage, view: Box, exact?: boolean): {
    cols: [number, number][];
    rows: [number, number][];
    at: {
        cols: (k: number) => HeatmapSpan;
        rows: (k: number) => HeatmapSpan;
    };
};
/** A heatmap's cells in `view` (its image's coordinates; `heatmapSpans`, `exact` or not), each with a number, in data
 *  order: what draws them as rects (`sceneToSvg`; and a canvas, one by one, past the bitmap's size). */
export declare function heatmapCells(image: HeatmapImage, view: Box, exact?: boolean): HeatmapCell[];
/** plotly: heatmap/hover.ts — the cell under `(xval, yval)` (calcdata units), `[row, column]`, or `null` outside the
 *  cells. */
export declare function heatmapCell(calc: HeatmapCalc, xval: number, yval: number): [number, number] | null;
export {};
