/**
 * plotly's `dragmode: 'pan'`: dragging the plot area shifts the ranges of the axes without `fixedrange`, and
 * `onRelayout` gets the new ranges at the end, keyed and formatted as plotly's (`'xaxis.range[0]'`, …; date
 * axes as date strings). Pure; `<SvgPlot>` does the dragging.
 */
import type { AxisId, Layout } from './schema.js';
import type { AxisType } from './ticks.js';
/** plotly's `config.doubleClick`, on the plot area: `'reset'` goes back to the layout's ranges (autoranging axes it
 *  gives none), `'autosize'` autoranges, and `'reset+autosize'` (the default) resets after a pan and autoranges
 *  otherwise. */
export type DoubleClick = false | 'reset' | 'autosize' | 'reset+autosize';
/** The axes a drag on the plot area pans: those the layout has, without `fixedrange`. */
export declare function panAxes(layout: Layout): AxisId[];
/** `range` after a drag of `px` along an axis `length` px long: the data moves with the pointer, so dragging right
 *  (x) shows lower values, and dragging down (y) higher ones. */
export declare function panRange(range: readonly [number, number], id: AxisId, px: number, length: number): [number, number];
/** plotly's `Lib.ms2DateTime(ms)` (full precision, Gregorian): `'YYYY-MM-DD'`, then ` HH:MM`, `:SS` and up to 4
 *  fraction digits (tenths of ms), each only when it or a later part isn't zero. */
export declare function ms2DateTime(ms: number): string;
/** plotly's `plotly_relayout` update for panned `ranges`: `{ 'xaxis.range[0]': …, 'xaxis.range[1]': … }` per axis. */
export declare function relayoutUpdate(ranges: Partial<Record<AxisId, readonly [number, number]>>, types: Record<AxisId, AxisType>): Record<string, number | string>;
