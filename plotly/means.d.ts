import { type MeanMode, type SeriesValues } from '../core/means.js';
import { type PlotTheme } from '../core/theme.js';
/** An x value both backends take. */
type XValue = string | number | Date | null;
/** A year's trace, as `withMeans` reads it: its points' months (`x`) and values (`y`; other than numbers, missing). */
export interface MeansTrace {
    x?: readonly unknown[];
    y?: readonly unknown[];
    hovertemplate?: string | readonly string[];
}
type Dash = 'solid' | 'dot' | 'dash' | 'longdash' | 'dashdot' | 'longdashdot';
export interface WithMeansOpts {
    mode: MeanMode;
    /** How the years are drawn: grouped bars (`layout.groupmeans` draws the means; SVG backend), or a line each (a
     *  dotted line through the means, either backend). */
    plot: 'group' | 'lines';
    /** The years before the first trace, oldest first, as values at its months: a trailing window counts them, so a
     *  range that starts later doesn't shorten the means. Grouped bars draw the last `n - 1` as hidden traces
     *  (`legendonly`, no legend item, named `prior 1` for the year before the first, …); a line's latest-`n` means reach
     *  further back where the last years have no value yet. */
    prior?: SeriesValues;
    /** The means' number format in hover text (d3-format). Default `',.1f'` */
    format?: string;
    /** What a trace is, in labels (`'5-yr avg'`). Default `'yr'` */
    unit?: string;
    /** Bars: `layout.groupmeans`' lines (default: the plot's text and paper colors). Lines: the mean line's (default:
     *  `theme.font`, width 3, dotted). */
    line?: {
        color?: string;
        width?: number;
        dash?: Dash;
        opacity?: number;
    };
    /** Bars: the wider line under each mean (`layout.groupmeans.underlay`). */
    underlay?: {
        color?: string;
        width?: number;
        opacity?: number;
    };
    /** Lines: the mean line's default color is its text color (`useTheme().theme`). Default `LIGHT_THEME` */
    theme?: PlotTheme;
    /** Lines: a legend item for the mean line. Default `false` (the hover box names it) */
    showlegend?: boolean;
}
/** A hidden year before the first shown, for trailing windows. */
export interface MeanPriorTrace {
    type: 'bar';
    name: string;
    x: XValue[];
    y: (number | null)[];
    visible: 'legendonly';
    showlegend: false;
}
/** The dotted line through the means (a line per year). */
export interface MeanLineTrace {
    type: 'scatter';
    mode: 'lines';
    name: string;
    x: XValue[];
    y: (number | null)[];
    line: {
        color: string;
        width: number;
        dash: Dash;
    };
    opacity?: number;
    showlegend: boolean;
    hovertemplate: string;
}
/** pltly's `layout.groupmeans` (SVG backend; plotly ignores it), as `withMeans` sets it. */
export interface MeansLayout {
    groupmeans?: {
        visible?: boolean;
        window?: number;
        hovertemplate?: string;
        line?: {
            color?: string;
            width?: number;
            dash?: Dash;
            opacity?: number;
        };
        underlay?: {
            color?: string;
            width?: number;
            opacity?: number;
        };
    };
}
export interface MeansFigure<T> {
    /** The years' traces (each row's hover with its trailing mean, for a window), after any hidden prior years (bars),
     *  and before the mean line (lines) */
    data: (T | MeanPriorTrace | MeanLineTrace)[];
    /** For `{ ...layout, ...means.layout }` */
    layout: MeansLayout;
}
/**
 * A by-month plot's figure with its means, for `mode`:
 * - **Grouped bars:** `'all'` sets `layout.groupmeans`, each month's mean in the hover box's title (`'avg 12.3'`); a
 *   window, `groupmeans.window`, with the `n - 1` prior years as hidden traces; `'off'`, `groupmeans.visible: false`.
 * - **Lines:** a dotted line through each month's mean (`'all'`), or the latest `n` years' there (a window: `meanLine`),
 *   named by `meanLabel` (`'5-yr avg'`); none for `'off'`.
 * - **Hover:** with a window, each year's row gets its trailing mean (`' (5-yr avg 12.3)'`, before its `<extra>`)
 *   where it has one, as per-point `hovertemplate`s (its own, else `'%{y}'`).
 */
export declare function withMeans<T extends MeansTrace>(traces: readonly T[], opts: WithMeansOpts): MeansFigure<T>;
export {};
