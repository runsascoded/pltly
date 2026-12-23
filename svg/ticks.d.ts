import { type RangeMode } from './autorange.js';
export type { RangeMode };
export type AxisType = 'linear' | 'date' | 'category';
export type TickMode = 'auto' | 'linear' | 'array';
/** plotly `exponentformat` subset (`'power'` emits `<sup>` markup; not supported here). */
export type ExponentFormat = 'B' | 'SI' | 'e' | 'E' | 'none';
/** Which tick labels get `tickprefix` / `ticksuffix` (hover labels get them unless `'none'`). */
export type ShowAffix = 'all' | 'first' | 'last' | 'none';
/** Linear axes: numbers. Date axes: ms since epoch (timezone-naive) or a plotly date string. */
export type AxisValue = number | string;
export interface TickAxisConfig {
    /** Default `'linear'`. */
    type?: AxisType;
    /** Axis pixel length (plotly `ax._length`). Drives auto tick count and autorange padding. */
    length: number;
    /** `'x'` → ≈80px/tick, `'y'` → ≈40px/tick (plotly `prepTicks`). Default `'x'`. */
    letter?: 'x' | 'y';
    /** Explicit range. If omitted, `extent` is autoranged. Reversed (`range[0] > range[1]`) is supported. */
    range?: [AxisValue, AxisValue];
    /** Data extent `[min, max]`, autoranged when `range` is absent. */
    extent?: [AxisValue, AxisValue];
    /** Whether the extent gets plotly's 5%-of-length `extrapad` (scatter y, bars' value axis). Default `true`. */
    padded?: boolean;
    /** Linear axes only (as in plotly, ignored for dates). Default `'normal'`. */
    rangemode?: RangeMode;
    /** Defaults like plotly: `'array'` if `tickvals`, `'linear'` if `dtick`, else `'auto'`. */
    tickmode?: TickMode;
    nticks?: number;
    /** Number (linear units / ms), or `'M<n>'` for date axes. */
    dtick?: number | string;
    tick0?: AxisValue;
    /** d3-format (linear) or d3-time-format (date) string. */
    tickformat?: string;
    tickvals?: AxisValue[];
    ticktext?: string[];
    /** Default `'B'` (plotly default). */
    exponentformat?: ExponentFormat;
    separatethousands?: boolean;
    /** Default 3. */
    minexponent?: number;
    /** Text before / after each label, except `ticktext` (plotly `tickprefix` / `ticksuffix`). */
    tickprefix?: string;
    ticksuffix?: string;
    /** Default: the other one's value if it's set, else `'all'` (plotly `show_dflt`). */
    showtickprefix?: ShowAffix;
    showticksuffix?: ShowAffix;
    /**
     * Forced minimum auto `dtick` + its `tick0` (plotly `ax._minDtick` / `ax._forceTick0`, set by
     * grouped/stacked bars on their position axis so ticks don't fall between bars).
     */
    minDtick?: {
        dtick: number;
        tick0: number;
    };
    /** Category axes: the category names, in axis order (plotly `ax._categories`); values are indices. */
    categories?: string[];
    /** Category axes: tick label font size, which sets the auto tick count (default 12). */
    tickfontSize?: number;
}
export interface Ticks {
    /** Tick positions in linear space (numbers; ms for date axes), in axis order. */
    values: number[];
    /** Labels, parallel to `values`. Multi-line labels use plotly's `<br>`. */
    labels: string[];
    /** Resolved range (after autorange), linear space. */
    range: [number, number];
    /** Resolved `dtick` (`null` in array mode). */
    dtick: number | string | null;
}
/** Tick rounding precision (plotly `ax._tickround`): date field letter, or # of digits. */
export type TickRound = 'y' | 'm' | 'd' | 'M' | 'S' | number | null;
/**
 * An axis's resolved tick state (plotly's `ax.dtick` / `_tickround` / `_tickexponent` / formats
 * after `prepTicks`): what `hoverLabelText` formats with. Plain data.
 */
export interface TickState {
    type: AxisType;
    range: [number, number];
    dtick: number | string;
    tick0: number;
    tickround: TickRound;
    tickexponent: number;
    tickformat?: string;
    exponentformat: ExponentFormat;
    separatethousands: boolean;
    minexponent: number;
    tickmode: TickMode;
    tickvals?: number[];
    ticktext?: string[];
    /** Category axes: category names by index. */
    categories?: string[];
    tickprefix?: string;
    ticksuffix?: string;
    showtickprefix?: ShowAffix;
    showticksuffix?: ShowAffix;
}
export { dateInputToMs, dateToMs } from '../core/dates.js';
/** ms → shortest plotly date string. plotly: src/lib/dates.ts#ms2DateTime (:251), `r = 0`, gregorian. */
export declare function msToDate(ms: number): string;
/**
 * Range for a single `[min, max]` extent: `getAutoRange` (see `autorange.ts`) over one min + one max
 * extreme with pad = `padded ? 5% of length : 0` (`makePadFn`'s `extrappad`).
 */
export declare function autoRange(extent: [number, number], length: number, padded?: boolean, rangemode?: RangeMode): [number, number];
/**
 * d3-format as templates apply it (`%{y:,.0f}`): plotly `lib#numberFormat` — `adjustFormat`, and the
 * minus sign is d3's own: U+2212 in d3-format 3 (the fork, and here), a hyphen in 1.4 (stock 2.x).
 */
export declare function templateNumberFormat(format: string): (n: number) => string;
/** A d3-time-format string (plus plotly's `%<n>f` / `%h`) applied to timezone-naive ms, as
 *  `hovertemplate`'s `%{x|%b %Y}` does (plotly `lib/dates.ts#formatDate` with a format). */
export declare function formatDateWith(ms: number, fmt: string): string;
/**
 * Hover label text for linear value `v` (ms on date axes): the tick formatter with `hover = true`
 * (extra precision, one-line dates, `hoverformat` over `tickformat`). plotly: axes.ts#hoverLabelText
 * → `tickText(ax, v, 'hover')` → `formatDate` / `formatLinear` → `numFormat` (hover branch). In array
 * tick mode, a value within 1/10000 of the range from a `tickval` shows its `ticktext`.
 */
export declare function hoverLabelText(ax: TickState, v: number, hoverformat?: string): string;
/**
 * Compute tick values + labels for a plotly-style axis. Mirrors plotly's `prepTicks` → `calcTicks`
 * (axes.ts :665-718, :908-1275) / `arrayTicks` (:1323) for linear + date axes, major ticks only.
 */
export declare function computeTicks(cfg: TickAxisConfig): Ticks;
/** `computeTicks`, plus the resolved `TickState` (for `hoverLabelText`). */
export declare function computeTicksWithState(cfg: TickAxisConfig): {
    ticks: Ticks;
    state: TickState;
};
