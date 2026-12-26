/**
 * Histograms (`type: 'histogram'`): plotly's bins, on a linear position axis, which the scene then draws as bars.
 *
 * Ported from plotly.js (MIT):
 * - `src/traces/histogram/cross_trace_defaults.ts`: which histograms share bins, and the first of their `xbins` /
 *   `nbinsx` that counts;
 * - `src/traces/histogram/calc.ts`: `calcAllAutoBins` (bins fitted to the data across a group, then aligned per
 *   trace), `handleSingleValueOverlays`, the binning, `cdf`;
 * - `bin_functions.ts`, `norm_functions.ts`, `average.ts` (`histfunc`, `histnorm`);
 * - `bin_label_vals.ts` (hover spans rounded to the data's precision, numeric part);
 * - `src/plots/cartesian/axes.ts#autoBin` and `autoShiftNumericBins`.
 *
 * Not ported: date, category and log position axes (the scene reports them), month-sized bins, 2-D histograms.
 */
import { type BarMode } from './bars.js';
import type { HistogramTrace } from './schema.js';
export type HistFunc = 'count' | 'sum' | 'avg' | 'min' | 'max';
export type HistNorm = '' | 'percent' | 'probability' | 'density' | 'probability density';
export interface HistogramInput {
    /** The trace's index in `data`. */
    index: number;
    trace: HistogramTrace;
    orientation: 'v' | 'h';
    /** The trace's axes (`'x' + yaxis`): histograms share bins per pair of axes and orientation. */
    axes: string;
    /** The position axis (`'x'`, or the y axis for `'h'`). */
    posAxis: string;
    /** Positions, data units (`undefined`: not a number). */
    pos: (number | undefined)[];
    /** What `histfunc` aggregates (the other coordinate), unless it's `'count'`. */
    counter?: (number | undefined)[];
    /** `visible: true`; `'legendonly'` traces aren't binned, but still count toward their group's automatic bins (so
     *  toggling one in the legend leaves the others' bins alone). */
    shown: boolean;
}
export interface HistogramResult {
    /** The bins from the first nonempty one to the last (plotly drops empty ones at the ends, so autorange leaves them
     *  out): centers (plotly `p`), values (`s`), and the indices of the data in each (`pts`). */
    p: number[];
    s: number[];
    pts: number[][];
    /** Hover spans (plotly `ph0` / `ph1`): the bin's edges, rounded to the data's precision, or the bin's one value
     *  when all its data share it; absent for cumulative histograms. */
    ph?: [number, number][];
    /** With one bin: its width (plotly `width1`, which bars can't infer from neighbors). */
    width1?: number;
}
interface BinSpec {
    start: number;
    end: number;
    size: number;
}
/** Every shown histogram's bins, by trace index. */
export declare function binHistograms(inputs: HistogramInput[], barmode: BarMode): Map<number, HistogramResult>;
/**
 * Bins fitted to `data`: `nbins` of them, or `size` apart, or else (plotly's "totally auto") about twice the standard
 * deviation over the count's 0.4th power, but no smaller than the data's smallest step; rounded to a "nice" tick
 * spacing, starting on one, then shifted half a bin when the data sit on the edges. `null` without data.
 * plotly: axes.ts#autoBin (numeric).
 */
export declare function autoBin(data: (number | undefined)[], nbins: number, size?: number): (BinSpec & {
    dataSpan: number;
}) | null;
export {};
