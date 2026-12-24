import { type NoteColorOverrides, type NoteX, type PointNote, type RangeNote } from '../core/notes.js';
/**
 * What one data point stands for, which sets where a band's edges fall. `'year'`: an axis of years (numbers), year
 * `y` spanning `y ± ½`. `'month'` / `'day'`: a date axis with a point at the start of each, spanning halfway to the
 * points either side; a finer date falls in it proportionally (a closure's first and last days, on monthly bars).
 */
export type NotePeriod = 'year' | 'month' | 'day';
/** A note's band (`'rect'`) or line, for `layout.shapes` (either backend). */
export interface NoteShape {
    type: 'rect' | 'line';
    name: string;
    xref: 'x';
    yref: 'paper';
    x0: number | string;
    x1: number | string;
    y0: number;
    y1: number;
    layer: 'below';
    fillcolor?: string;
    line: {
        width: number;
        color?: string;
        dash?: 'dot';
    };
}
/** A note's marker, for `layout.annotations` (either backend). */
export interface NoteAnnotation {
    name: string;
    xref: 'x';
    yref: 'paper';
    x: number | string;
    y: number;
    xanchor: 'left' | 'center' | 'right';
    yanchor: 'top';
    xshift?: number;
    text: string;
    font: {
        size: number;
        color: string;
    };
    bordercolor?: string;
    borderwidth?: number;
    borderpad?: number;
    showarrow: false;
    hovertext: string;
    captureevents: true;
}
export interface NoteLayersOpts<N> {
    /** Where band edges fall (`NotePeriod`). Default: none, x's as they are (a band from `x0` to `x1`, on any axis;
     *  date strings are read as instants). */
    period?: NotePeriod;
    /** `'glyph'` (default): the severity's ⓘ / ⚑ / ⚠ at the band's top right; `'number'`: the note's `number`, boxed,
     *  at its top center. */
    marker?: 'glyph' | 'number';
    /** A note's number (`marker: 'number'`); default its place in `notes`, from 1. Give one that holds across plots
     *  (e.g. its place in all the app's notes) for one list below to serve several. */
    number?: (note: N, i: number) => number;
    /** A marker's hover text; default `'<title> (<dates>)'`. */
    hovertext?: (note: N) => string;
    /** The axis's visible range (`layout.xaxis.range`'s values): bands are clipped to it (so a marker centers on the
     *  visible part), and dropped when wholly outside. */
    xRange?: readonly [number | string | Date, number | string | Date];
    /** Colors for a dark page. */
    dark?: boolean;
    colors?: NoteColorOverrides;
}
/** Shapes (bands, lines) and annotations (markers) that draw `notes` on a plot: add them to its layout's (or use
 *  `withNotes`). Bands sit below the data. */
export declare function noteLayers<N extends RangeNote | PointNote>(notes: readonly N[], opts?: NoteLayersOpts<N>): {
    shapes: NoteShape[];
    annotations: NoteAnnotation[];
};
/** `layout` with `notes`' layers: bands before its own shapes (so below them), markers after its annotations. Clips
 *  to `layout.xaxis.range` unless `opts.xRange` says otherwise. (`L extends object`: a layout literal with none of
 *  `LayoutWithLayers`' fields, e.g. `{ height: 300 }`, would fail its weak-type check.) */
export declare function withNotes<L extends object, N extends RangeNote | PointNote>(layout: L, notes: readonly N[], opts?: NoteLayersOpts<N>): L;
/** A hidden trace for the x-unified hover box (either backend). */
export interface NoteHoverTrace {
    type: 'scatter';
    mode: 'markers';
    name: string;
    x: NoteX[];
    y: number[];
    text: string[];
    marker: {
        opacity: 0;
    };
    showlegend: false;
    hovertemplate: string;
}
export interface NoteHoverTraceOpts<N> {
    /** The hover line for the notes covering an x; default each one's glyph, title and dates. */
    text?: (notes: N[]) => string;
    /** The trace's y (it draws nothing, but counts toward the y axis's autorange); default 0. */
    y?: number;
    /** Default `'notes'`. */
    name?: string;
}
/**
 * A hidden trace that adds, at each of `xs` a note covers, a line about it to the x-unified hover box: where a noted
 * stretch has no data to hover (a closed station's empty months), or to say what a hovered point is part of. `xs`:
 * the plot's x's, as its data has them. `null` if no note covers any.
 */
export declare function noteHoverTrace<N extends RangeNote | PointNote>(notes: readonly N[], xs: readonly NoteX[], opts?: NoteHoverTraceOpts<N>): NoteHoverTrace | null;
