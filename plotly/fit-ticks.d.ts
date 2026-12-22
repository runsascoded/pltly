/** One way to label the axis: a tick every `step` slots from slot `start` (default 0), slot `i` labeled `label(i)`. */
export interface TickOption {
    step: number;
    start?: number;
    label: (i: number) => string;
}
export interface FittedTicks {
    /** The ticked slots. */
    idxs: number[];
    text: string[];
}
/** Px per character of plotly's default tick font (12px Open Sans). Its digits are tabular, and "a" / "p" are as wide. */
export declare const TICK_CHAR_PX = 7.6;
export interface FitTicksOpts {
    /** Labels' px widths; default `TICK_CHAR_PX` per character. */
    measure?: (text: string) => number;
    /** Ticks closer than this read as clutter even when their labels fit. */
    minSpacing?: number;
    /** Px between adjacent labels. */
    gap?: number;
}
/**
 * Ticks for `n` evenly spaced slots across `width` px: the first of `options` (most to least preferred)
 * whose ticks are at least `minSpacing` apart and whose adjacent labels, centered on their ticks, keep
 * `gap` px between them. If none fits, the last one.
 */
export declare function fitTicks(n: number, width: number, options: TickOption[], { measure, minSpacing, gap }?: FitTicksOpts): FittedTicks;
/** Each step with full labels, then short ones: fewer ticks before shorter labels. */
export declare const tickLadder: (steps: number[], label: (i: number, short: boolean) => string) => TickOption[];
/** Hour `h`'s (0–23) tick label: "12a", "1a" … "11p", or (`short`) "12a", "1" … "11". Midnight and noon keep
 *  their suffix either way, so a short axis still reads AM / PM. */
export declare function hourLabel(h: number, short?: boolean): string;
/** "12a", "1a" … "11p". */
export declare const HOUR_LABELS: string[];
/** Ticks for a 24-hour axis `width` px wide: every hour on wide plots, every 2nd, 3rd … on narrower ones,
 *  dropping "a" / "p" where that fits more. */
export declare function hourTicks(width: number, opts?: FitTicksOpts): FittedTicks;
/**
 * Ticks for a year axis from `first` to `last`, `width` px wide and showing `span` years (default
 * `last - first + 1`, as for a range padded half a year each side): every year where they fit, else every
 * 2nd, 5th, 10th …, on round years. Labels are `'yy`. On an axis spanning two centuries, the first tick and
 * the new century's first are in full ("1980 '90 2000 '10"). No ticks if `last` is before `first`.
 */
export declare function yearTicks(first: number, last: number, width: number, span?: number, opts?: FitTicksOpts): {
    tickvals: number[];
    ticktext: string[];
};
/** The trace attributes `xAxisFit` reads (plotly's or the SVG schema's traces). */
export interface FitTicksTrace {
    type?: string;
    x?: unknown;
    xaxis?: string;
    visible?: boolean | 'legendonly';
    orientation?: string;
}
/** The x axis attributes `xAxisFit` reads. Any of the tick ones set means the app picked its own ticks. */
export interface FitTicksAxis {
    type?: string;
    range?: unknown;
    autorange?: unknown;
    tickmode?: unknown;
    tickvals?: unknown;
    ticktext?: unknown;
    dtick?: unknown;
    nticks?: unknown;
    hoverformat?: string;
}
/** A year axis (integer x values in 1800–2200 on a linear axis) or a date axis spanning two months or more. */
export interface XAxisFit {
    kind: 'year' | 'date';
    /** Years, or wall-clock ms on a date axis: the axis' `range` if it sets one, else the data's extent, padded half
     *  a bar each side when there are bars. */
    lo: number;
    hi: number;
    /** The date axis' `hoverformat`, as coarse as the data (`%Y`, `%b %Y`, `%b %-d, %Y`, or with the time), unless the
     *  app set one. Year axes need none: plotly's own shows the year. */
    hoverformat?: string;
    /** Changes when the axis would show other years: what a zoom on it is kept for. */
    key: string;
}
/** What `<Plot>` sets on the x axis: as many labels as fit, unrotated, and the dates' hover format. */
export interface FittedAxisTicks {
    tickmode: 'array';
    tickangle: 0;
    /** Years, or date strings; `TICK_NUDGE` of the range after the values they label. */
    tickvals: (number | string)[];
    ticktext: string[];
    hoverformat?: string;
}
/**
 * Fitted tickvals sit this fraction of the axis' range after the values they label (0.1px on a 500px axis). plotly
 * (`axes.tickText`), and the SVG backend after it, label a hovered value within 1/10000 of the range of an array tick
 * with the tick's text: "'14" for 2014, or "Feb" for Feb 2024 once ticks thin out. Just past that, hover labels keep
 * the axis' `hoverformat`, in every hover mode and plotly version.
 */
export declare const TICK_NUDGE: number;
/**
 * Whether `<Plot>` fits the x axis' ticks, and the span to fit: a year axis or a date axis whose ticks the app hasn't
 * set (`tickmode`, `tickvals`, `ticktext`, `dtick`, `nticks`). Null otherwise: other axis types, horizontal bars, x
 * values that aren't all years or all dates, or a date axis shorter than two months.
 */
export declare function xAxisFit(data: readonly FitTicksTrace[], axis: FitTicksAxis | undefined): XAxisFit | null;
/**
 * Ticks on month starts across `[lo, hi]` (wall-clock ms) `width` px wide: every 1, 2, 3 or 6 months ("Jan '24",
 * "Apr", … with the year on Januaries and the first tick), else every 1, 2, 5, 10 … years on Jan 1, as `yearTicks`.
 */
export declare function monthTicks(lo: number, hi: number, width: number, opts?: FitTicksOpts): {
    tickvals: string[];
    ticktext: string[];
};
/** An x value (or a range end, as plotly's `plotly_relayout` gives it) in `fit`'s units: years, or wall-clock ms. */
export declare function fitValue(fit: XAxisFit, v: unknown): number;
/** The fitted ticks for `fit` across `width` px, or over `range` (a zoom, in `fitValue`'s units). */
export declare function fitXTicks(fit: XAxisFit, width: number, range?: readonly [number, number] | null, opts?: FitTicksOpts): FittedAxisTicks | null;
/** `xAxisFit`, then `fitXTicks`: the x ticks `<Plot>` sets by default, or null where it leaves them to plotly. */
export declare function fittedXTicks(data: readonly FitTicksTrace[], axis: FitTicksAxis | undefined, width: number, opts?: FitTicksOpts): FittedAxisTicks | null;
