import type { Annotations, LayoutAxis, PlotData } from 'plotly.js';
import { type LabelMode, type LabelOption, type PctOf, type PlotMode, type ValueMode } from '../core/plot-modes.js';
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
    /** The plot area's px size, to fit labels to their bars. Inside: across the bar, else turned 90°, else none. Above:
     *  across, else turned, else only those that clear the other bars and labels, tallest first; with room over the
     *  tallest bar. */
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
    /** The labels drawn: those asked for, or where none of those fit, the plot's next option that does (see
     *  `labelModes`). `'off'` for lines. */
    labels: LabelMode;
    /** The plot's options that can't show a label at this size. */
    unfit: LabelMode[];
    /** A label toggle's options: all three, each this plot can't draw saying why (see `labelOptions`). */
    labelOptions: LabelOption[];
}
/** Each value as a fraction of its base (`pctOf`). `null` stays `null`; a zero base gives 0. */
export declare function seriesFractions(series: readonly PlotSeries[], pctOf: PctOf): (number | null)[][];
/**
 * Traces for `series` over `x`, as stacked / grouped bars or lines, showing counts or %; hover labels show
 * both. Spread `yaxis` into the layout's, and pass it `barmode` and, for value labels, `uniformtext` and
 * `annotations`. `labels` and `unfit` say which labels were drawn, and which couldn't be; `labelOptions`, a label
 * toggle's buttons.
 */
export declare function seriesTraces(x: (number | string)[], series: readonly PlotSeries[], { mode, value, pctOf, unit, labels: requested, plotWidth, plotHeight, bargap, }: SeriesTracesOpts): SeriesTraces;
