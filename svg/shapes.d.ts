/**
 * `layout.shapes`: lines, rects and paths on the axes or in paper coordinates, sized in their units or in px
 * (`*sizemode: 'pixel'`).
 *
 * Source (tripwire rule): plotly `src/components/shapes/` — `defaults.ts`, `calc_autorange.ts`
 * (`shapeBounds`, `calcPaddingOptions`), `draw.ts#drawOne` (layer choice, `setClipPath`),
 * `helpers.ts#getPathString` / `convertPath`, `constants.ts` (path segments).
 *
 * Not covered (callers reject them): `circle`, `layer: 'between'`, `label`, `* domain` refs, category shifts, legend
 * entries, editing. Unlike plotly, a shape with a missing or unusable coordinate isn't drawn (plotly puts it at 1/4
 * and 3/4 of the axis).
 */
import { type AxisKind, type Extremes } from './autorange.js';
import type { PlotSize } from './margins.js';
import { type AxisId, type AxisInput, type ShapeLayout, type XAxisId, type YAxisId } from './schema.js';
/** Which axis positions a coordinate, or the plot area (`0`–`1`, up from the bottom). */
export type PositionRef = AxisId | 'paper';
/** A shape along one axis. `v0` / `v1`: its two coordinates, or a path's extent (its drawn points' least and most). */
interface ShapeCoords {
    ref: PositionRef;
    /** `*sizemode: 'pixel'`: where the px values (`v0` / `v1`, a path's) are measured from, right and up. */
    anchor: number | null;
    v0: number;
    v1: number;
}
/** A `type: 'path'` segment: its command, and its params, each on `x` or `y` (calc units, paper fractions, or px
 *  with `*sizemode: 'pixel'`). */
export interface PathSegment {
    cmd: string;
    params: {
        dim: 'x' | 'y';
        v: number;
    }[];
}
export interface ResolvedShape {
    /** Index in `layout.shapes`. */
    i: number;
    type: 'line' | 'rect' | 'path';
    /** `type: 'path'`'s segments. */
    path: PathSegment[] | null;
    layer: 'above' | 'below';
    /** In calc units (dates in ms, categories by index), or plot-area fractions for `'paper'`. */
    x: ShapeCoords;
    y: ShapeCoords;
    opacity: number;
    fill: string;
    line: {
        color: string;
        width: number;
        dash: string;
    };
}
export interface ShapeScene {
    i: number;
    /** SVG path. */
    d: string;
    fill: string;
    stroke: string;
    strokeWidth: number;
    dasharray: string;
    opacity: number;
    /** The axes it's clipped to: both, one (free along the other), or `null`. */
    clip: ClipAxes | null;
}
/** plotly's clip ids (`clip<uid><id>`): an x and a y axis (a subplot's plot area), or one of them, spanning the
 *  paper the other way. */
export type ClipAxes = XAxisId | YAxisId | `${XAxisId}${YAxisId}`;
/** The clip for something on an axis or paper, each way (`null`: paper both ways). */
export declare function clipAxes(x: AxisId | 'paper', y: AxisId | 'paper'): ClipAxes | null;
/** A layout coordinate on an axis → calc units; `undefined` if it has no place there. */
export type ToCalc = (v: AxisInput | null | undefined) => number | undefined;
/** A `'paper'` coordinate: a plot-area fraction. */
export declare const paperPosition: ToCalc;
export declare function resolveShapes(shapes: readonly ShapeLayout[], toCalc: Record<AxisId, ToCalc>, dfltRefs: {
    x: XAxisId;
    y: YAxisId;
}, dfltLineColor: string): ResolvedShape[];
/** What the shapes on axis `id` add to its autorange: both coordinates (a path's extent), padded by half the line;
 *  or, sized in px, the anchor, padded past it by the px they reach (plotly `calcPaddingOptions`). */
export declare function shapeExtremes(shapes: readonly ResolvedShape[], id: AxisId, kind: AxisKind): Extremes[];
/** Absolute pixel position on an axis (`Mapped.abs` in `scene.ts`). */
type ToPx = (v: number) => number;
/** Shapes by layer, in paint order: under the gridlines (those in paper coordinates first), or over
 *  the traces and axes. */
export declare function layoutShapes(shapes: readonly ResolvedShape[], abs: Record<AxisId, ToPx>, gs: PlotSize): {
    below: ShapeScene[];
    above: ShapeScene[];
};
export {};
