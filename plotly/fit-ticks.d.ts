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
 * the new century's first are in full ("1980 '90 2000 '10").
 */
export declare function yearTicks(first: number, last: number, width: number, span?: number, opts?: FitTicksOpts): {
    tickvals: number[];
    ticktext: string[];
};
