/**
 * Group means (pltly's `layout.groupmeans`; plotly has none): a flat line across each position's group of bars, at
 * the mean of their values (a month's over the years, each year a trace); or with a `window`, each trace's mean with
 * the traces before it, as a point over its bar, joined across the traces (a trailing n-year mean).
 *
 * Pure: the means of a figure's data (`groupMeans`, `trailingGroupMeans`, for a table or a subtitle), and the lines
 * over its bars' layout (`groupMeanCalc`, which `layoutScene` draws as `scene.groupMeans`).
 */
import { type BarDatum } from './bars.js';
import type { Datum, Trace, XAxisId, YAxisId } from './schema.js';
/** One trace's bars: positions (calc units) and values (`undefined` where missing), by point. */
export interface MeanSeries {
    pos: readonly (number | undefined)[];
    size: readonly (number | undefined)[];
}
/** A position's mean, over the `n` values there. */
export interface PositionMean<P = number> {
    pos: P;
    mean: number;
    n: number;
}
/** Each position's mean over `series`' values there (missing ones left out), in order of first appearance; none where
 *  no series has a value. */
export declare function positionMeans(series: readonly MeanSeries[]): PositionMean[];
/** Per series, per point: the mean of its value and those of the `window - 1` series before it, at its position;
 *  `undefined` where one of them has none there, or there are too few before. */
export declare function trailingMeans(series: readonly MeanSeries[], window: number): (number | undefined)[][];
/** A line segment: along the position axis (`p0` → `p1`, calc units) and the value axis (`s0` → `s1`, data units). */
export interface MeanSegment {
    p0: number;
    s0: number;
    p1: number;
    s1: number;
}
/** One trace of a group of bars (a pair of axes, one orientation), for `groupMeanCalc`. */
export interface GroupMeanTrace {
    /** Its index in the figure's data. */
    trace: number;
    /** Its bars as laid out (`barCrossTraceCalc`); `null` if it isn't drawn (`legendonly`). */
    bars: readonly BarDatum[] | null;
    /** Its values count, in the means and windows (not `groupmean: false`). */
    inMean: boolean;
    series: MeanSeries;
}
/** What `layout.groupmeans` draws over one group of bars, and what hover shows. */
export interface GroupMeanCalc {
    /** The lines, in paint order. */
    segments: MeanSegment[];
    /** By drawn trace (its index in the data), by point: the mean at the point's position (`flat`), and the one its
     *  hover row shows (`row`, `%{groupmean}` in its `hovertemplate`). */
    hover: Map<number, {
        flat: (number | undefined)[];
        row: (number | undefined)[];
    }>;
}
/**
 * The lines over a group of bars. Without `window`: at each position, a flat line from the first bar's start to the
 * last's end (every drawn bar's, those left out of the mean too, and the slots of missing values), at the mean of the
 * drawn bars' values there. With it: each drawn trace's `trailingMeans` (over the traces in the means, drawn or not),
 * a point over each of its bars, joined to the next drawn one's at that position; a missing point breaks the line.
 */
export declare function groupMeanCalc(traces: readonly GroupMeanTrace[], window?: number): GroupMeanCalc;
/** Which bars: those on these axes, in this orientation. */
export interface GroupMeansOpts {
    /** Default `'x'`. */
    xaxis?: XAxisId;
    /** Default `'y'`. */
    yaxis?: YAxisId;
    /** Default `'v'`. */
    orientation?: 'v' | 'h';
}
/**
 * Each position's mean, as `layout.groupmeans` draws it: over the values of the drawn bar traces there (not
 * `legendonly`, not `groupmean: false`; missing values left out), in order of first appearance, each position as
 * first given; none where there are no values.
 */
export declare function groupMeans(data: readonly Trace[], opts?: GroupMeansOpts): PositionMean<Datum>[];
/**
 * Per bar trace that counts (not `visible: false` or `groupmean: false`; `legendonly` ones too), in data order, by
 * point: its value's mean with those of the `window - 1` such traces before it, as `layout.groupmeans` with `window`
 * draws them; `null` where one of them has no value there, or there are too few before.
 */
export declare function trailingGroupMeans(data: readonly Trace[], window: number, opts?: GroupMeansOpts): {
    trace: number;
    means: (number | null)[];
}[];
/** `layout.groupmeans` over a figure: each group of bars' lines, and the means hover shows, by trace. */
export interface FigureGroupMeans {
    groups: {
        xaxis: XAxisId;
        yaxis: YAxisId;
        orientation: 'v' | 'h';
        segments: MeanSegment[];
    }[];
    hover: GroupMeanCalc['hover'];
}
