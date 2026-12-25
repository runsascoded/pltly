/**
 * Tick label placement for one axis (pure): anchor points, `text-anchor`, rotation (explicit
 * `tickangle`, or plotly's automatic rotation when labels would overlap), labels hidden for
 * overflowing the figure, the labels' bounding boxes, and what they need from the margins
 * (`automargin`), plus the axis title's nudge away from the labels.
 *
 * Provenance (tripwire rule; paths in the `runsascoded/plotly.js` fork's `src/`):
 * - `plots/cartesian/axes.ts#makeLabelFns`: `xFn`/`yFn` (incl. the ±90° `ff`/`xQ` shifts, which follow
 *   the `tickangle` *attribute*, not an auto angle), `anchorFn`, `heightFn`; outside labels only, at
 *   the bottom (x) or on either side (y).
 * - `axes.ts#drawLabels`: `positionLabels` (the `translate · rotate(angle, xFn, yFn − size/2) ·
 *   translate(0, anchorHeight)` transform), `fixLabelOverlaps` (auto angle: the first of
 *   `autotickangles` whose cosine fits the tick spacing, applied only if neighbours' unrotated boxes
 *   plus a 2px gap intersect), `_adjustTickLabelsOverflow` (`ticklabeloverflow: 'hide past div'`),
 *   and the redraw rule that keeps a 90° auto angle during automargin redraws.
 * - `axes.ts#calcLabelLevelBbox` (union of the visible labels' boxes), the automargin push in
 *   `axes.ts#drawOne` (`_depth`, the `l`/`r` or `t`/`b` label overhang), `approxTitleDepth`;
 *   `axes.ts#drawTitle`'s distance from the axis (with or without `title.standoff`).
 * - `components/titles/index.ts#draw` `scootTitle`: an axis title moves away from labels it overlaps
 *   (2px pad, none with `title.standoff`), at most to the figure edge.
 * - `lib/index.ts#bBoxIntersect`; `components/drawing/index.ts#bBox` semantics: a label's box is its
 *   text box (advance width × font ascent + descent, per line) through the label's transform, then
 *   axis-aligned (what Chrome's `getBoundingClientRect` gives; see `measure.ts`).
 */
import type { MeasureText } from './legend.js';
import type { MarginPush } from './margins.js';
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
    /** Its font size (the axis's, but for log axes' small digits). */
    size: number;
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
    /** Its own font size and shift, px (log axes; plotly `tickText`'s `fontSize`, `dx`, `dy`). */
    style?: {
        size: number;
        dx: number;
        dy: number;
    };
}
export interface PlaceLabelsInput {
    side: AxisSide;
    labels: TickLabelInput[];
    font: {
        family: string;
        size: number;
    };
    /** plotly `mainLinePositionShift`: the axis line's position. */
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
/** Where an axis's labels and title go: x axes at the bottom, y axes on either side. */
export type AxisSide = 'bottom' | 'left' | 'right';
/**
 * Place an axis's tick labels. plotly: axes.ts#drawLabels (`positionLabels`, `fixLabelOverlaps`,
 * `_adjustTickLabelsOverflow`).
 */
export declare function placeTickLabels(input: PlaceLabelsInput, measure: MeasureText): PlacedLabels;
/** plotly: axes.ts#calcLabelLevelBbox — union of the visible labels' boxes; with none, the label
 *  anchor of a zero-size label (`labelFns` at font size 0). */
export declare function labelLevelBox(placed: PlacedLabel[], side: AxisSide, mainLinePos: number, labelStandoff: number): Box & {
    width: number;
    height: number;
};
/** plotly: axes.ts#approxTitleDepth */
export declare function approxTitleDepth(text: string, fontSize: number, hasStandoff?: boolean): number;
export interface AxisPushInput {
    side: AxisSide;
    llbbox: Box & {
        width: number;
        height: number;
    };
    /** plotly `axes.getPxPosition`: the plot area's edge on the axis's side. */
    pos: number;
    /** That edge, as a fraction of the area inside the margins (the counter axis's `domain`). */
    edge: number;
    offset: number;
    length: number;
    /** `ticklen` when `ticks: 'outside'`, else 0. */
    outsideTickLen: number;
    title: {
        text: string;
        fontSize: number;
        standoff?: number;
    } | null;
}
/** plotly `ax._titleStandoff` (axes.ts#drawTitle): how far from the axis's edge the title's baseline
 *  is. `depth` is the tick labels' (`title.standoff` counts from there). */
export declare function titleOffset(side: AxisSide, title: {
    text: string;
    fontSize: number;
    standoff?: number;
}, axis: {
    depth: number;
    linewidth: number | undefined;
    showticklabels: boolean;
}): number;
/** The axis's margin push. plotly: axes.ts#drawOne (`ax.automargin`). */
export declare function axisMarginPush(a: AxisPushInput): MarginPush;
/**
 * The axis title's shift away from overlapping labels. plotly: titles/index.ts#draw `scootTitle`
 * (`avoid`; bounded by the figure edge). Returns the `[dx, dy]` translate.
 */
export declare function titleScoot(side: AxisSide, titleBox: Box, labels: PlacedLabel[], paper: {
    width: number;
    height: number;
}, pad?: number): [number, number];
