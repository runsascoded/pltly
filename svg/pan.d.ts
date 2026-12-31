/**
 * plotly's `dragmode: 'pan'`: dragging the plot area shifts the ranges of the axes without `fixedrange`, and
 * `onRelayout` gets the new ranges at the end, keyed and formatted as plotly's (`'xaxis.range[0]'`, …; date
 * axes as date strings). Pure; `<SvgPlot>` does the dragging.
 */
import { type AxisId, type Layout, type XAxisId } from './schema.js';
import { type DragLinks } from './constraints.js';
import type { AxisType } from './ticks.js';
import type { Scene } from './scene.js';
import { ms2DateTime } from '../core/dates.js';
export { ms2DateTime };
/** plotly's `config.doubleClick`, on the plot area: `'reset'` goes back to the layout's ranges (autoranging axes it
 *  gives none), `'autosize'` autoranges, and `'reset+autosize'` (the default) resets after a pan or zoom and
 *  autoranges otherwise. `false` keeps the ranges (`onRelayout` still gets `{}`, as plotly's `plotly_relayout`). */
export type DoubleClick = false | 'reset' | 'autosize' | 'reset+autosize';
/** What touch does on the plot area (pltly's; plotly's touch drags pan or zoom wherever `dragmode` allows):
 *  - `'scroll'` (default): a swipe scrolls the page; a tap shows the hover there.
 *  - `'drag'`: one finger pans or zooms, per `dragmode`, as the mouse does, and the page doesn't scroll.
 *  - `'scrub'`: one finger dragged sideways moves the hover with it (no pan, no scroll), and the hover stays when it
 *    lifts; a vertical swipe scrolls the page (`touch-action: pan-y`), or, with `ScrubDirection` `'any'`, moves the
 *    hover too (the page scrolls from outside the plot areas); two fingers pan x with their midpoint, and pinch
 *    it about them once their distance apart changes by `PINCH_DEADZONE` (a slide, or a turn, doesn't zoom); a double
 *    tap is a double-click. With `loupe`, a finger held still `LONG_PRESS_MS` shows what's under it, magnified, as it
 *    then drags any way (the page doesn't scroll), until it lifts.
 *  - `'pan'`: one finger dragged sideways pans x, and a vertical swipe scrolls the page; two fingers zoom x about
 *    where they began (no pan); a tap shows the hover (pins a heatmap cell); a long press (`LONG_PRESS_MS`), then a
 *    drag, moves the hover with the finger (`'scrub'`'s, which stays when it lifts; `loupe` magnifies what's under
 *    it); a double tap is a double-click. */
export type TouchMode = 'scroll' | 'drag' | 'scrub' | 'pan';
/** With `touch: 'scrub'`, which one-finger drags on a plot area move the hover: `'sideways'` (default) those mostly
 *  sideways, a vertical swipe scrolling the page; `'any'` all of them, so the page scrolls only from outside the plot
 *  areas (the margins, tick labels, the legend, the page beside the plot). Either way two fingers pan and pinch x, and
 *  one on an x axis's tick labels pans it. */
export type ScrubDirection = 'sideways' | 'any';
/** A finger on the plot area with `touch: 'pan'`, and which gesture has it: a pan (`usePan`) or a long press's scrub
 *  (`HoverLayer`). The first to claim it keeps it (`<SvgPlot>` shares one between them). */
export interface TouchClaim {
    id: number;
    by: 'pan' | 'scrub' | null;
}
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
/** plotly `dragbox#zoomWheel`: how much a wheel event's `deltaY` scales the ranges (over 1 zooms out). */
export declare function wheelZoom(deltaY: number): number;
/** `range` scaled by `zoom` about the value at fraction `f` of it (from its start: x's left, y's bottom), which
 *  stays put (plotly `zoomWheelOneAxis`). */
export declare function zoomAbout(range: readonly [number, number], f: number, zoom: number): [number, number];
/** Fingers closer than this (px, horizontally) only pan a pinch: they're stacked, not spread along x. */
export declare const MIN_PINCH = 24;
/** x's range during a two-finger gesture: `range` when the fingers were at `start` (px along an axis `length` px
 *  long), now at `now`. The midpoint pans, and their spacing's change from `from` (default: theirs at `start`) zooms
 *  about it, so the values under the fingers stay under them. `null`, or under `MIN_PINCH`: they only pan. */
export declare function pinchRange(range: readonly [number, number], start: readonly [number, number], now: readonly [number, number], length: number, from?: number | null): [number, number];
/** How much two fingers' distance apart changes, as a fraction of where it began, before `touch: 'scrub'`'s fingers
 *  pinch: until then they only pan, so a slide doesn't creep in or out */
export declare const PINCH_DEADZONE = 0.08;
/** Whether two fingers that began `d0` px apart (in any direction) and are now `d` apart pinch, and if so, the spacing
 *  along x their zoom counts from (`pinchRange`'s `from`): `sx`, theirs now, less the part of the change the dead zone
 *  took (`PINCH_DEADZONE`), so the zoom starts where the dead zone ends, however far a move went past it. `null`
 *  within it: they pan. Fingers turning about each other keep their distance, and only pan. */
export declare function pinchFrom(d0: number, d: number, sx: number): number | null;
/** x's range during a two-finger pinch with `touch: 'pan'`: `range` when the fingers were at `start` (px along an
 *  axis `length` px long), zoomed by the change in their spacing about the value between them then. They don't pan
 *  it (one finger does). Fingers under `MIN_PINCH` apart don't zoom it. */
export declare function pinchZoom(range: readonly [number, number], start: readonly [number, number], now: readonly [number, number], length: number): [number, number];
/** `range` after a drag of `px` along an axis `length` px long: the data moves with the pointer, so dragging right
 *  (x) shows lower values, and dragging down (y) higher ones. */
export declare function panRange(range: readonly [number, number], id: AxisId, px: number, length: number): [number, number];
/** px a finger's band along an x axis's tick labels is at least (`xLabelBand`), from the plot area's edge: a
 *  fingertip's, and then some */
export declare const LABEL_BAND_MIN = 32;
/** An x axis's tick-label band, where one finger pans x with `touch: 'scrub'` (there's nothing there to scrub): from
 *  the bottom edge of the plot area over its labels, past them by 12px, `LABEL_BAND_MIN` tall at least (within the
 *  figure); as wide as the axis, and its labels where they overhang it. `null` without labels. */
export declare function xLabelBand(scene: Scene, id: XAxisId): {
    x: number;
    y: number;
    width: number;
    height: number;
} | null;
/** An axis's `minallowed` / `maxallowed`, in its range's units (`null`: that end has none) */
export type AxisBounds = readonly [number | null, number | null];
/** `range` within `bounds`, at its span: shifted back in, and no wider than they are. So a pan stops at an edge, a
 *  zoom out stops at the bounds, and a zoom about a point that would cross an edge keeps the edge in place, on every
 *  move of a drag (plotly's `limitRange` cuts a range at the end: its pans narrow, then snap). */
export declare function withinBounds(range: readonly [number, number], bounds: AxisBounds | undefined): [number, number];
/** plotly's `plotly_relayout` update for panned `ranges`: `{ 'xaxis.range[0]': …, 'xaxis.range[1]': … }` per axis. */
export declare function relayoutUpdate(ranges: Partial<Record<AxisId, readonly [number, number]>>, types: Partial<Record<AxisId, AxisType>>): Record<string, number | string>;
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
 * `x` / `y`: whether any x / y axis zooms. `constrained` (the plot's x and y keep a ratio, `DragLinks`): past `MINZOOM`
 * px either way the box zooms both, grown to the plot area's aspect along the drag's lesser direction.
 */
export declare function zoomBox(start: readonly [number, number], end: readonly [number, number], [pw, ph]: readonly [number, number], x: boolean, y: boolean, constrained?: boolean): ZoomBox;
/** plotly `zoomAxRanges`: the part of `range` from fraction `f0` to `f1` of the axis (from its start: x's left,
 *  y's bottom). */
export declare function zoomRange(range: readonly [number, number], f0: number, f1: number): [number, number];
/** The new ranges for `box`, from the plot area's `ranges` and size, for the axes in `ids` its mode zooms, and those
 *  `links` carries along (plotly `zoomAxRanges`: by as much, about their centers). */
export declare function zoomRanges(box: ZoomBox, ranges: Partial<Record<AxisId, readonly [number, number]>>, ids: readonly AxisId[], [pw, ph]: readonly [number, number], links?: Pick<DragLinks, 'x' | 'y'>): Partial<Record<AxisId, [number, number]>>;
/** plotly `updateZoombox`: the plot area, less the box (an even-odd path, dimmed). */
export declare function zoomboxPath({ l, r, t, b }: ZoomBox, [pw, ph]: readonly [number, number]): string;
/** plotly `xCorners` / `yCorners` / `xyCorners`: the box's corner marks; `start` is where the drag began. */
export declare function zoomCorners(box: ZoomBox, [x0, y0]: readonly [number, number]): string;
