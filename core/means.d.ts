/**
 * Means for by-month plots (a trace per year, its points the months): each month's mean over the years shown
 * (`'all'`), each year's trailing mean over a window of years (`'5'`), or none (`'off'`). The choice, its URL param and
 * labels, and the math. No DOM or plotly, so a Worker's card draws the same numbers as the page. `layout.groupmeans`
 * (`pltly/svg`) draws them over grouped bars; `withMeans` (`pltly/plotly`) builds a figure's traces and layout for a
 * mode.
 */
import type { UrlCodec } from './plot-modes.js';
/** Each position's mean over the years shown (`'all'`), each year's mean with the `n - 1` before it (`'5'`: a whole
 *  number, 2 or more), or none (`'off'`). */
export type MeanMode = 'all' | 'off' | `${number}`;
/** A picker's modes, its default first: all years, then 10-, 5- and 3-year windows, then off (crashes' order). */
export declare const MEAN_MODES: readonly MeanMode[];
/** The years a mode's trailing mean spans (`'5'` → 5); `undefined` for `'all'` and `'off'`. */
export declare function meanWindow(mode: MeanMode): number | undefined;
/** `a` (all years), `0` (off), or the window (`5`); absent, or not one of these (`null`): the plot's default. */
export declare const meanParam: UrlCodec<MeanMode | null>;
/** The requested mode if the plot offers it, else its default, `allowed[0]`. */
export declare const resolveMeanMode: (requested: MeanMode | null, allowed: readonly MeanMode[]) => MeanMode;
/** A mode's name for legends, hover text and cards: `'avg'`, `'5-yr avg'` (`unit`: what a trace is, default `'yr'`);
 *  `''` for `'off'`. */
export declare function meanLabel(mode: MeanMode, unit?: string): string;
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
/** Series' values by point, sharing positions by index (a year's 12 months); `null` / `undefined` where missing. */
export type SeriesValues = readonly (readonly (number | null | undefined)[])[];
/**
 * Per series, per point, its mean as a mode draws it (`layout.groupmeans`): `'all'`, the position's over all `values`
 * (the same for each series); a window, the series' trailing mean (`trailingMeans`), counting `prior` (the series before
 * the first, oldest first, e.g. the years before those shown) in the windows; `null` for `'off'`, and where a value in
 * the window is missing or there are too few before.
 */
export declare function seriesMeans(values: SeriesValues, mode: MeanMode, prior?: SeriesValues): (number | null)[][];
/**
 * A mode's mean as one line through the positions (a plot of a line per series): `'all'`, each position's mean over
 * `values`; a window, the mean of the latest `window` values there (`prior`, then `values`; missing ones skipped, so a
 * year still in progress doesn't cut it short); `null` for `'off'`, and where there are too few values.
 */
export declare function meanLine(values: SeriesValues, mode: MeanMode, prior?: SeriesValues): (number | null)[];
