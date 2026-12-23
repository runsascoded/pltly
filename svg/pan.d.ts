/**
 * plotly's `dragmode: 'pan'`: dragging the plot area shifts the ranges of the axes without `fixedrange`, and
 * `onRelayout` gets the new ranges at the end, keyed and formatted as plotly's (`'xaxis.range[0]'`, …; date
 * axes as date strings). Pure; `<SvgPlot>` does the dragging.
 */
import type { AxisId, Layout } from './schema.js';
import type { AxisType } from './ticks.js';
/** plotly's `config.doubleClick`, on the plot area: `'reset'` goes back to the layout's ranges (autoranging axes it
 *  gives none), `'autosize'` autoranges, and `'reset+autosize'` (the default) resets after a pan or zoom and
 *  autoranges otherwise. `false` keeps the ranges (`onRelayout` still gets `{}`, as plotly's `plotly_relayout`). */
export type DoubleClick = false | 'reset' | 'autosize' | 'reset+autosize';
export declare const AXIS_KEYS: {
    readonly x: "xaxis";
    readonly y: "yaxis";
    readonly y2: "yaxis2";
};
/**
 * Per axis, what a pan of it is kept under (plotly `applyUIRevisions`, scoped per axis): its `uirevision` (default
 * the layout's) and its `range` / `autorange` input. Unlike plotly, pans are kept without any `uirevision` too.
 */
export declare function panKeys(layout: Layout): Record<AxisId, string>;
/** The kept ranges whose axes' keys haven't changed (null if none). */
export declare function keptRanges<R>(kept: {
    keys: Record<AxisId, string>;
    ranges: Partial<Record<AxisId, R>>;
} | null, keys: Record<AxisId, string>): Partial<Record<AxisId, R>> | null;
/** What a drag on the plot area does: plotly's `dragmode`, `'zoom'` unless set (`'select'` / `'lasso'` do nothing). */
export declare function dragMode(layout: Layout): 'pan' | 'zoom' | null;
/** The axes a drag on the plot area pans or zooms: those the layout has, without `fixedrange`. */
export declare function dragAxes(layout: Layout): AxisId[];
/** `range` after a drag of `px` along an axis `length` px long: the data moves with the pointer, so dragging right
 *  (x) shows lower values, and dragging down (y) higher ones. */
export declare function panRange(range: readonly [number, number], id: AxisId, px: number, length: number): [number, number];
/** plotly's `Lib.ms2DateTime(ms)` (full precision, Gregorian): `'YYYY-MM-DD'`, then ` HH:MM`, `:SS` and up to 4
 *  fraction digits (tenths of ms), each only when it or a later part isn't zero. */
export declare function ms2DateTime(ms: number): string;
/** plotly's `plotly_relayout` update for panned `ranges`: `{ 'xaxis.range[0]': …, 'xaxis.range[1]': … }` per axis. */
export declare function relayoutUpdate(ranges: Partial<Record<AxisId, readonly [number, number]>>, types: Record<AxisId, AxisType>): Record<string, number | string>;
/** plotly `cartesian/constants`: a zoom box narrower than `MINDRAG` px in a direction doesn't zoom it; past `MINZOOM`
 *  px it zooms both. */
export declare const MINDRAG = 8;
export declare const MINZOOM = 20;
/** A zoom box, in px from the plot area's top left, and the axes it zooms (`''`: none). */
export interface ZoomBox {
    l: number;
    r: number;
    t: number;
    b: number;
    mode: '' | 'x' | 'y' | 'xy';
}
/**
 * plotly `dragbox#zoomMove`: the box a drag from `start` to `end` (plot-area px) selects, `[width, height]` the plot
 * area. A drag mostly along x zooms x, the box the plot's height (and likewise y); one long enough both ways, both.
 * `x` / `y`: whether any x / y axis zooms.
 */
export declare function zoomBox(start: readonly [number, number], end: readonly [number, number], [pw, ph]: readonly [number, number], x: boolean, y: boolean): ZoomBox;
/** plotly `zoomAxRanges`: the part of `range` from fraction `f0` to `f1` of the axis (from its start: x's left,
 *  y's bottom). */
export declare function zoomRange(range: readonly [number, number], f0: number, f1: number): [number, number];
/** The new ranges for `box`, from the plot area's `ranges` and size, for the axes in `ids` its mode zooms. */
export declare function zoomRanges(box: ZoomBox, ranges: Partial<Record<AxisId, readonly [number, number]>>, ids: readonly AxisId[], [pw, ph]: readonly [number, number]): Partial<Record<AxisId, [number, number]>>;
/** plotly `updateZoombox`: the plot area, less the box (an even-odd path, dimmed). */
export declare function zoomboxPath({ l, r, t, b }: ZoomBox, [pw, ph]: readonly [number, number]): string;
/** plotly `xCorners` / `yCorners` / `xyCorners`: the box's corner marks; `start` is where the drag began. */
export declare function zoomCorners(box: ZoomBox, [x0, y0]: readonly [number, number]): string;
