import type { Annotations, LayoutAxis, PlotData } from 'plotly.js';
import type { LabelMode, PctOf, PlotMode, ValueMode } from '../core/plot-modes.js';
/** One series over a plot's x values; `null` where it has no value. */
export interface PlotSeries {
    name: string;
    color: string;
    values: (number | null)[];
}
export interface SeriesTracesOpts {
    mode: PlotMode;
    value: ValueMode;
    pctOf?: PctOf;
    /** After the count in hover labels, e.g. " vehicles". */
    unit?: string;
    /** Bars' value labels (see `labelModes`). Those above bars need `plotWidth` and `plotHeight`. */
    labels?: LabelMode;
    /** The plot area's px size, to place labels: across their bar where they fit, else rotated, else none, with
     *  room over the tallest bar for those above. */
    plotWidth?: number;
    plotHeight?: number;
    /** The layout's `bargap`, if it sets one (plotly's default: 0.2). */
    bargap?: number;
}
export interface SeriesTraces {
    traces: Partial<PlotData>[];
    barmode: 'stack' | 'group';
    /** Tick format, and range where labels need room. */
    yaxis: Partial<LayoutAxis>;
    /** `layout.uniformtext` (missing from `@types/plotly.js`), for labels inside bars. */
    uniformtext?: {
        mode: 'hide';
        minsize: number;
    };
    /** Stacks' totals. */
    annotations?: Partial<Annotations>[];
}
/** Each value as a fraction of its base (`pctOf`). `null` stays `null`; a zero base gives 0. */
export declare function seriesFractions(series: readonly PlotSeries[], pctOf: PctOf): (number | null)[][];
/**
 * Traces for `series` over `x`, as stacked / grouped bars or lines, showing counts or %; hover labels show
 * both. Spread the rest into the layout: `barmode`, the y axis's format and range, and, for value labels,
 * `uniformtext` and `annotations`.
 */
export declare function seriesTraces(x: (number | string)[], series: readonly PlotSeries[], { mode, value, pctOf, unit, labels, plotWidth, plotHeight, bargap, }: SeriesTracesOpts): SeriesTraces;
