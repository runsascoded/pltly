import { type AxisKind, type Extremes } from './autorange.js';
import { rotateBox, type LabelRotation } from './axisLabels.js';
import { type LoneLabel } from './hoverLabels.js';
import type { MeasureText } from './legend.js';
import type { PlotSize } from './margins.js';
import { type AnnotationLayout, type AxisId, type HoverLabel, type XAxisId, type YAxisId } from './schema.js';
import { type PositionRef, type ToCalc } from './shapes.js';
import { type TextBox } from './text.js';
interface Font {
    family: string;
    size: number;
    color: string;
}
/** One axis's share of an annotation's placement. Pixels run right / down. */
interface Placement {
    ref: PositionRef;
    /** In calc units, or plot-area fraction for `'paper'`. */
    v: number;
    shift: number;
    /** Extent of the text box, as rotated. */
    size: number;
    /** From the position (or the line's far end) to the text box's center, without `shift`. */
    textShift: number;
    /** The line's text end: pixels from the position, or a position of its own on the axis. */
    tail: {
        ref: 'pixel' | 'axis';
        v: number;
    } | null;
}
export interface ResolvedAnnotation {
    /** Index in `layout.annotations`. */
    i: number;
    x: Placement;
    y: Placement;
    opacity: number;
    box: TextBox;
    /** Outer size of the text box, before rotation. */
    width: number;
    height: number;
    /** Degrees, clockwise about the box's center. */
    angle: number;
    align: 'left' | 'center' | 'right';
    font: Font;
    bg: string;
    border: {
        color: string;
        width: number;
        pad: number;
    };
    /** `drawn: false`: a head (`arrowhead` other than 0) on a transparent arrow, which nothing of shows (plotly hides
     *  one shorter than its head with dashes); it only pads the autoranges. */
    arrow: {
        color: string;
        width: number;
        size: number;
        standoff: number;
        drawn: boolean;
    } | null;
    captureEvents: boolean;
    hovertext: string;
    hoverlabel: NonNullable<AnnotationLayout['hoverlabel']> | undefined;
}
export interface AnnotationScene {
    i: number;
    /** The text box's top left corner; `bg` and `text` are relative to it. */
    x: number;
    y: number;
    /** Turns the text box. */
    rotate: LabelRotation | null;
    opacity: number;
    bg: {
        x: number;
        y: number;
        width: number;
        height: number;
        fill: string;
        stroke: string;
        strokeWidth: number;
    };
    text: {
        lines: string[];
        x: number;
        y: number;
        anchor: 'start' | 'middle' | 'end';
        font: Font;
    };
    /** From the text box's edge to the labeled point. */
    arrow: {
        x1: number;
        y1: number;
        x2: number;
        y2: number;
        color: string;
        width: number;
    } | null;
    /** Takes pointer events (`captureevents`, on by default with `hovertext`). */
    captureEvents: boolean;
    /** The `hovertext` label. */
    hover: LoneLabel | null;
}
/** plotly's attribute defaults, for what's unset (`fullAnnotation` in events). */
export declare const ANNOTATION_DEFAULTS: {
    readonly visible: true;
    readonly text: "";
    readonly textangle: 0;
    readonly opacity: 1;
    readonly align: "center";
    readonly bgcolor: "rgba(0,0,0,0)";
    readonly bordercolor: "rgba(0,0,0,0)";
    readonly borderpad: 1;
    readonly borderwidth: 1;
    readonly showarrow: true;
    readonly xanchor: "auto";
    readonly yanchor: "auto";
    readonly xshift: 0;
    readonly yshift: 0;
};
export declare function resolveAnnotations(annotations: readonly AnnotationLayout[], opts: {
    toCalc: Record<AxisId, ToCalc>;
    dfltXRef: XAxisId;
    dfltYRef: YAxisId;
    font: Font;
    dfltLineColor: string;
    measure: MeasureText;
}): ResolvedAnnotation[];
/** What the annotations on axis `id` add to its autorange: their text boxes and line ends. */
export declare function annotationExtremes(annotations: readonly ResolvedAnnotation[], id: AxisId, kind: AxisKind): Extremes[];
/** An axis as drawn: calc units → absolute pixels, and its range (`Mapped` in `scene.ts`). */
export interface DrawnAxis {
    abs: (v: number) => number;
    range: readonly [number, number];
}
export declare function layoutAnnotations(annotations: readonly ResolvedAnnotation[], opts: {
    axes: Record<AxisId, DrawnAxis>;
    gs: PlotSize;
    size: {
        width: number;
        height: number;
    };
    hoverlabel: HoverLabel | undefined;
    measure: MeasureText;
    /** `layout.annotationoverlap: 'hide'`: each annotation's `priority` (by index), and `others` that take part
     *  (stack totals; bar labels, with `layout.bartextpriority`): their boxes and priorities (`unless`: by index in
     *  `others`). `othersKept`: which box each of those keeps (`keepClear`). */
    hideOverlaps?: {
        priority: (i: number) => number;
        others?: readonly Overlapping[];
    };
}): {
    annotations: AnnotationScene[];
    othersKept: (number | null)[];
};
type Footprint = ReturnType<typeof rotateBox>;
/** Something `annotationoverlap: 'hide'` weighs against the annotations: its box, and priority; smaller boxes it
 *  could shrink to, before it gives way (bar labels, with `bartextminsize`), largest first; and `unless`, an earlier
 *  item (by index) that stands in for it, which it's weighed after, and gives way to when that one's kept (a stack's
 *  only segment's label, to the stack's total). */
export interface Overlapping {
    box: Footprint;
    priority: number;
    smaller?: readonly Footprint[];
    unless?: number;
}
export {};
