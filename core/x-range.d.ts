/** An x range as `onXRangeChange` gives it: `Date`s on a date axis (local time, as plotly reads `Date`s), numbers on
 *  others (on a category axis, positions: 0 is the first category). */
export type XRange = [number, number] | [Date, Date];
/** An x range as `xRange` takes it: an `XRange`, or on a date axis plotly's date strings or epoch ms (read as local
 *  time, as plotly reads them). */
export type XRangeInput = readonly [number | string | Date, number | string | Date];
/** Wall-clock ms (dates as plotly reads them) → the local `Date` showing that wall clock. */
export declare function wallClockDate(ms: number): Date;
/**
 * The x range a relayout update (plotly's `plotly_relayout`, or the SVG backend's) asks for: `'xaxis.range[0]'` /
 * `'xaxis.range[1]'` (a pan or zoom), `'xaxis.range'`, or `null` for `'xaxis.autorange': true`. `undefined` if it
 * leaves x alone. One end alone (plotly's axis-end drags) takes the other from `current`.
 */
export declare function xRangeOf(update: Readonly<Record<string, unknown>>, current?: readonly unknown[]): XRange | null | undefined;
/** Whether `next` (or `null`, autorange) is the range `current` (an `xRange`) gives already. On a date axis (`next`'s
 *  ends are `Date`s), ends compare to the ms. */
export declare function sameXRange(current: XRangeInput | null | undefined, next: XRange | null): boolean;
/** `range`'s ends as layout input: `Date`s as plotly's date strings, which both backends read as the same wall clock. */
/** A controlled x's home: the layout's own `xaxis.range` (under `xRange`), which a double-click goes back to, as it
 *  does on an axis that isn't controlled; `null` (autorange) when it has none, or autoranges. */
export declare function homeXRange(layout: {
    xaxis?: {
        range?: readonly unknown[] | null;
        autorange?: unknown;
    };
} | null | undefined): XRangeInput | null;
/** `range` as a layout's `xaxis.range` takes it: `Date`s as plotly's date strings */
export declare function layoutEnds(range: XRangeInput): [number | string, number | string];
/** A key for `range` that's the same for the same range, for memoizing on it (apps often pass a new array each
 *  render). `undefined` for `undefined`. */
export declare function xRangeKey(range: XRangeInput | null | undefined): string | undefined;
/** `layout` with its x axis showing `range` (`null`: autorange), plus `extra` on the axis; `layout` as is for
 *  `undefined`. */
export declare function withXRange<L extends object>(layout: L, range: XRangeInput | null | undefined, extra?: object): L;
