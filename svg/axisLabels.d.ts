/**
 * Tick label placement for one axis (pure): anchor points, `text-anchor`, rotation (explicit
 * `tickangle`, or plotly's automatic rotation when labels would overlap), labels hidden for
 * overflowing the figure, the labels' bounding boxes, and what they need from the margins
 * (`automargin`), plus the axis title's nudge away from the labels.
 *
 * Provenance (tripwire rule; paths in the `runsascoded/plotly.js` fork's `src/`):
 * - `plots/cartesian/axes.ts#makeLabelFns`: `xFn`/`yFn` (incl. the ±90° `ff`/`xQ` shifts, which follow
 *   the `tickangle` *attribute*, not an auto angle), `anchorFn`, `heightFn`; outside labels on the
 *   bottom (x) / left (y) side only.
 * - `axes.ts#drawLabels`: `positionLabels` (the `translate · rotate(angle, xFn, yFn − size/2) ·
 *   translate(0, anchorHeight)` transform), `fixLabelOverlaps` (auto angle: the first of
 *   `autotickangles` whose cosine fits the tick spacing, applied only if neighbours' unrotated boxes
 *   plus a 2px gap intersect), `_adjustTickLabelsOverflow` (`ticklabeloverflow: 'hide past div'`),
 *   and the redraw rule that keeps a 90° auto angle during automargin redraws.
 * - `axes.ts#calcLabelLevelBbox` (union of the visible labels' boxes), the automargin push in
 *   `axes.ts#drawOne` (`_depth`, the `l`/`r` or `t`/`b` label overhang), `approxTitleDepth`.
 * - `components/titles/index.ts#draw` `scootTitle`: an axis title moves away from labels it overlaps
 *   (2px pad), at most to the figure edge.
 * - `lib/index.ts#bBoxIntersect`; `components/drawing/index.ts#bBox` semantics: a label's box is its
 *   text box (advance width × font ascent + descent, per line) through the label's transform, then
 *   axis-aligned (what Chrome's `getBoundingClientRect` gives; see `measure.ts`).
 */
import type { MeasureText } from './legend';
import type { MarginPush } from './margins';
/** plotly: plots/cartesian/layout_attributes.ts `autotickangles` default. */
export declare const DEFAULT_AUTOTICKANGLES: number[];
export interface Box {
    left: number;
    top: number;
    right: number;
    bottom: number;
}
export interface LabelRotation {
    angle: number;
    cx: number;
    cy: number;
}
export interface PlacedLabel {
    /** Text anchor (SVG `x`/`y` of the `<text>`, incl. any multi-line shift), absolute, before rotation. */
    x: number;
    y: number;
    anchor: 'start' | 'middle' | 'end';
    lines: string[];
    /** SVG `rotate(angle, cx, cy)` applied to the text, or `null`. */
    rotate: LabelRotation | null;
    /** Axis-aligned bounding box of the (rotated) text, absolute. */
    box: Box;
    /** Hidden by `ticklabeloverflow` (plotly `display: none`). */
    hidden: boolean;
}
export interface TickLabelInput {
    /** Pixel position along the axis, absolute (`_offset + l2p`). */
    pos: number;
    /** Pixel position relative to the axis offset (plotly `ax.l2p`). */
    rel: number;
    /** Tick value (linear space). */
    value: number;
    lines: string[];
}
export interface PlaceLabelsInput {
    letter: 'x' | 'y';
    labels: TickLabelInput[];
    font: {
        family: string;
        size: number;
    };
    /** plotly `mainLinePositionShift`: the axis line's position (bottom x / left y). */
    mainLinePos: number;
    /** plotly `makeLabelFns`' `labelStandoff`. */
    labelStandoff: number;
    /** The `tickangle` attribute (`'auto'` default). */
    tickangle: number | 'auto';
    /** x axes with `tickangle: 'auto'` (plotly doesn't coerce it for y axes). */
    autotickangles: number[] | null;
    /** plotly `ax._m` (pixels per unit). */
    m: number;
    /** plotly `ticklabeloverflow`: `'allow'` on category axes, else `'hide past div'`. */
    overflow: 'allow' | 'hide past div';
    paper: {
        width: number;
        height: number;
    };
    /** Keep this angle without re-checking overlaps (plotly: automargin redraw after a 90° angle). */
    keepAngle: number | null;
}
export interface PlacedLabels {
    labels: PlacedLabel[];
    /** The angle the labels were drawn at (plotly `ax._tickAngles[cls]`). */
    angle: number;
}
/** A text's box (all lines), before its transform. `x`/`y`: first line's anchor/baseline. */
export declare function textBox(lines: string[], x: number, y: number, anchor: 'start' | 'middle' | 'end', font: {
    family: string;
    size: number;
}, measure: MeasureText): Box;
/** Axis-aligned box of `b` rotated by `angle` degrees (SVG `rotate`, clockwise) about `(cx, cy)`. */
export declare function rotateBox(b: Box, r: LabelRotation | null): Box;
/**
 * Place an axis's tick labels. plotly: axes.ts#drawLabels (`positionLabels`, `fixLabelOverlaps`,
 * `_adjustTickLabelsOverflow`).
 */
export declare function placeTickLabels(input: PlaceLabelsInput, measure: MeasureText): PlacedLabels;
/** plotly: axes.ts#calcLabelLevelBbox — union of the visible labels' boxes; with none, the label
 *  anchor of a zero-size label (`labelFns` at font size 0). */
export declare function labelLevelBox(placed: PlacedLabel[], letter: 'x' | 'y', mainLinePos: number, labelStandoff: number): Box & {
    width: number;
    height: number;
};
/** plotly: axes.ts#approxTitleDepth (no `title.standoff`). */
export declare function approxTitleDepth(text: string, fontSize: number): number;
export interface AxisPushInput {
    letter: 'x' | 'y';
    llbbox: Box & {
        width: number;
        height: number;
    };
    /** plotly `axes.getPxPosition`: the plot area's bottom edge (x) / left edge (y). */
    pos: number;
    offset: number;
    length: number;
    /** `ticklen` when `ticks: 'outside'`, else 0. */
    outsideTickLen: number;
    title: {
        text: string;
        fontSize: number;
    } | null;
}
/** The axis's margin push. plotly: axes.ts#drawOne (`ax.automargin`, bottom x / left y). */
export declare function axisMarginPush(a: AxisPushInput): MarginPush;
/**
 * The axis title's shift away from overlapping labels. plotly: titles/index.ts#draw `scootTitle`
 * (`avoid.side` bottom for x, left for y; pad 2; bounded by the figure edge). Returns the `[dx, dy]`
 * translate.
 */
export declare function titleScoot(letter: 'x' | 'y', titleBox: Box, labels: PlacedLabel[], paper: {
    width: number;
    height: number;
}): [number, number];
