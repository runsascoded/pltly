import type { MeasureText } from '../core/measure.js';
export interface PieSlice {
    label: string;
    value: number;
    color?: string;
}
export interface PieFont {
    family: string;
    size: number;
    weight?: 'bold';
}
export interface Wedge {
    /** Index in the slices given. */
    index: number;
    label: string;
    value: number;
    /** Share of the total. */
    frac: number;
    color: string;
    /** Start and end, radians clockwise from 12 o'clock (`a0 < a1`). */
    a0: number;
    a1: number;
}
export interface WedgeOpts {
    /** Largest first (default `true`); else in the order given. */
    sort?: boolean;
    /** Where the first wedge starts, degrees clockwise from 12 o'clock. Default 0. */
    rotation?: number;
    /** Default `'clockwise'`. */
    direction?: 'clockwise' | 'counterclockwise';
    /** By slice index (so a slice keeps its color however they're sorted). Default plotly's colorway. */
    colors?: readonly string[];
}
/** The slices with positive values, as wedges around the circle. */
export declare function pieWedges(slices: readonly PieSlice[], { sort, rotation, direction, colors }?: WedgeOpts): Wedge[];
/** The point at radius `r` and clock angle `a`, from the center. */
export declare function polar(r: number, a: number): [number, number];
/** A wedge's outline, centered on the origin: a slice of a pie (`r0` 0) or a donut. A wedge all the way round is a
 *  disc, or a ring. */
export declare function wedgePath(r0: number, r: number, a0: number, a1: number): string;
/** How much of the largest pie's radius to draw one with `total` at, so pies' areas compare as their totals do. */
export declare function areaScale(total: number, maxTotal: number): number;
export type LabelPosition = 'auto' | 'inside' | 'outside' | 'none';
export interface PieLabel {
    /** Index in the layout's `wedges`. */
    wedge: number;
    lines: string[];
    inside: boolean;
    /** The middle of the text block, from the pie's center. */
    x: number;
    y: number;
    anchor: 'start' | 'middle' | 'end';
    /** The widest line, and the lines' height. */
    width: number;
    height: number;
    /** Outside labels: from the wedge's edge, out, then across to the text. */
    leader?: [number, number][];
}
export type LegendPosition = 'auto' | 'right' | 'below' | 'none';
export interface PieLegendRow {
    /** Index in the layout's `wedges`. */
    wedge: number;
    /** The row's middle. */
    y: number;
    value: string;
    pct: string;
}
export interface PieLegend {
    /** Its box. */
    x: number;
    y: number;
    width: number;
    height: number;
    rowHeight: number;
    /** Where each column's text goes: the swatch's left edge, the label's start, and the value's and percent's ends. */
    swatch: number;
    label: number;
    value: number;
    pct: number;
    rows: PieLegendRow[];
}
export interface PieLayoutOpts extends Omit<WedgeOpts, 'rotation'> {
    /** Where the first wedge starts, degrees clockwise from 12 o'clock. Default `'auto'`: where the wedges labeled
     *  outside center on 3 o'clock, so their labels fan out up and down beside them (else 0). */
    rotation?: number | 'auto';
    width: number;
    height: number;
    font: PieFont;
    measure: MeasureText;
    /** The hole's radius, as a fraction of the pie's (a donut). Default 0. */
    hole?: number;
    /** Default `'auto'`: inside a wedge if it fits, else outside. */
    labels?: LabelPosition;
    /** A wedge's label inside it. Default its percent. */
    insideText?: (w: Wedge) => string[];
    /** A wedge's label outside it. Default its name and percent, on a line (just its percent with a legend). */
    outsideText?: (w: Wedge) => string[];
    /** Default `'none'`. `'auto'`: on the right if that leaves the pie as much room as below would, else below. */
    legend?: LegendPosition;
    /** A slice's value in the legend. Default `fmtNum`. */
    legendValue?: (w: Wedge) => string;
    /** The fraction of the radius that fits to draw at (`areaScale` to compare pies' totals). Default 1. */
    scale?: number;
    /** Space kept clear inside the box's edges, px (and room for the active wedge to pull out). Default 8. */
    padding?: number;
}
export interface PieLayout {
    width: number;
    height: number;
    /** The pie's center, and its radius and hole's. */
    cx: number;
    cy: number;
    r: number;
    r0: number;
    total: number;
    wedges: Wedge[];
    labels: PieLabel[];
    legend: PieLegend | null;
    font: PieFont;
    lineHeight: number;
}
export declare const LINE_HEIGHT = 1.2;
export declare const SWATCH = 10;
/** Lays out a pie (and its labels and legend) in a `width` × `height` box. */
export declare function pieLayout(slices: readonly PieSlice[], opts: PieLayoutOpts): PieLayout;
/** A wedge's middle angle. */
export declare const midAngle: (w: Wedge) => number;
