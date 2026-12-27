import { type RangeMode } from './autorange.js';
export type { RangeMode };
export type AxisType = 'linear' | 'log' | 'date' | 'category';
export type TickMode = 'auto' | 'linear' | 'array';
/** An axis's tick mode: `'sync'` puts an overlaying axis's ticks where its main axis's are (plotly ≥ 2.13). */
export type AxisTickMode = TickMode | 'sync';
/** plotly `exponentformat` (but the fork's `'SI extended'`): `'power'` labels are `×10<sup>p</sup>` markup. */
export type ExponentFormat = 'B' | 'SI' | 'e' | 'E' | 'power' | 'none';
/** Which tick labels get `tickprefix` / `ticksuffix` (hover labels get them unless `'none'`). */
export type ShowAffix = 'all' | 'first' | 'last' | 'none';
/** Linear and log axes: numbers. Date axes: ms since epoch (timezone-naive) or a plotly date string. */
export type AxisValue = number | string;
export interface TickAxisConfig {
    /** Default `'linear'`. */
    type?: AxisType;
    /** Axis pixel length (plotly `ax._length`). Drives auto tick count and autorange padding. */
    length: number;
    /** `'x'` → ≈80px/tick, `'y'` → ≈40px/tick (plotly `prepTicks`). Default `'x'`. */
    letter?: 'x' | 'y';
    /** Explicit range (log axes: in log10 units, as plotly's). If omitted, `extent` is autoranged. Reversed
     *  (`range[0] > range[1]`) is supported. */
    range?: [AxisValue, AxisValue];
    /** Data extent `[min, max]` (log axes: data units, positive), autoranged when `range` is absent. */
    extent?: [AxisValue, AxisValue];
    /** Whether the extent gets plotly's 5%-of-length `extrapad` (scatter y, bars' value axis). Default `true`. */
    padded?: boolean;
    /** Linear axes only (as in plotly, ignored for dates). Default `'normal'`. */
    rangemode?: RangeMode;
    /** Defaults like plotly: `'array'` if `tickvals`, `'linear'` if `dtick`, else `'auto'`. `'sync'` takes its values
     *  from `sync` (without it, `'auto'`, as plotly treats an axis that overlays none). */
    tickmode?: AxisTickMode;
    /** `tickmode: 'sync'`: the values (and minor ones) at the main axis's ticks, in this axis's linear units. Labels
     *  are formatted for `dtick`, if given, else the auto one (plotly `syncTicks`). */
    sync?: {
        values: number[];
        minor?: number[];
    };
    nticks?: number;
    /** Number (linear units / ms; log axes: log10 units), `'M<n>'` for date axes, or on log axes `'L<f>'` (every `f`
     *  in data units), `'D1'` (every digit between powers of 10) or `'D2'` (2 and 5). */
    dtick?: number | string;
    /** Log axes: log10 units, except with an `'L<f>'` dtick (data units); `'D1'` / `'D2'` ignore it (plotly's). */
    tick0?: AxisValue;
    /** d3-format (linear) or d3-time-format (date) string. */
    tickformat?: string;
    /** In data units (log axes too; non-positive ones are dropped there). */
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
    /** Tick label font size (default 12): category axes' auto tick count, and log axes' label `styles`. */
    tickfontSize?: number;
    /** Minor ticks (plotly `minor`, when it draws ticks or a grid): their values are `Ticks.minor`. */
    minor?: MinorTickConfig;
}
/** Where an axis's minor ticks go (plotly `minor`'s `tickmode`, `nticks`, `dtick`, `tick0`, `tickvals`). */
export interface MinorTickConfig {
    /** Defaults like the major ticks': `'array'` if `tickvals`, `'linear'` if `dtick`, else `'auto'`. */
    tickmode?: TickMode;
    /** `'auto'`: about this many minor ticks per major one (default 5; 0: as many as the axis's length fits). */
    nticks?: number;
    /** As the major `dtick`. */
    dtick?: number | string;
    /** As the major `tick0`; default 0 (dates: 2000-01-01, or the Sunday after with weekly `dtick`s). `'auto'`: the
     *  major ticks'. */
    tick0?: AxisValue;
    tickvals?: AxisValue[];
}
/** A tick label's font size and shift, px (plotly `tickText`'s `fontSize`, `dx`, `dy`). */
export interface TickStyle {
    size: number;
    dx: number;
    dy: number;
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
    /** Log axes: each label's size and shift. The digits between powers of 10 (`'D1'` / `'D2'`) are ¾ size, and
     *  with `'D1'` the powers of 10 move aside for the 9s. Other axes' labels are all at the tick font size, in
     *  place. */
    styles?: TickStyle[];
    /** With `TickAxisConfig.minor`: the minor ticks' values (linear space, in axis order; none where there's a
     *  major tick, unless either is `'array'`). */
    minor?: number[];
}
/** Tick rounding precision (plotly `ax._tickround`): date field letter, or # of digits. */
export type TickRound = 'y' | 'm' | 'd' | 'M' | 'S' | number | null;
/**
 * An axis's resolved tick state (plotly's `ax.dtick` / `_tickround` / `_tickexponent` / formats
 * after `prepTicks`): what `hoverLabelText` formats with. Plain data.
 */
export interface TickState {
    type: AxisType;
    /** plotly `ax._id`'s letter (log labels' shifts differ by it). */
    letter: 'x' | 'y';
    range: [number, number];
    dtick: number | string;
    tick0: number;
    tickround: TickRound;
    tickexponent: number;
    tickformat?: string;
    exponentformat: ExponentFormat;
    separatethousands: boolean;
    minexponent: number;
    tickmode: AxisTickMode;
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
 * Smallest element of sorted `arr` strictly greater than `val` (else the last element); `reverse`: the largest
 * strictly less. plotly: src/lib/search.ts#roundUp (:105).
 */
export declare function roundUp(val: number, arr: number[], reverse?: boolean): number;
/**
 * "Nice" dtick + tick0 from a rough spacing. plotly: axes.ts#autoTicks (:1403-1508), linear, log, date and
 * category branches (angular omitted).
 */
export declare function autoTicks(type: AxisType, roughDTick: number, range: [number, number], tickformat?: string, minor?: boolean): {
    dtick: number | string;
    tick0: number;
};
/** Step one tick. plotly: axes.ts#tickIncrement (:1577). */
export declare function tickIncrement(x: number, dtick: number | string, axrev: boolean): number;
/** plotly: axes.ts#expandRange (:84) — pad by 1e-4 of the span so edge ticks survive rounding. */
export declare function expandRange([r0, r1]: [number, number]): [number, number];
/**
 * First tick at or inside `r0` (the expanded range start, in axis direction).
 * plotly: axes.ts#tickFirst (:1608-1655): numeric, log (`'L<f>'`, `'D1'` / `'D2'`), and `'M<n>'` (which walks
 * from tick0 in growing month jumps until two steps straddle `r0`).
 */
export declare function tickFirst(r0: number, dtick: number | string, tick0: number, axrev: boolean): number;
/**
 * d3-format as templates apply it (`%{y:,.0f}`): plotly `lib#numberFormat` — `adjustFormat`, and the
 * minus sign is d3's own: U+2212 in d3-format 3 (the fork, and here), a hyphen in 1.4 (stock 2.x).
 */
export declare function templateNumberFormat(format: string): (n: number) => string;
/** A d3-time-format string (plus plotly's `%<n>f` / `%h`) applied to timezone-naive ms, as
 *  `hovertemplate`'s `%{x|%b %Y}` does (plotly `lib/dates.ts#formatDate` with a format). */
export declare function formatDateWith(ms: number, fmt: string): string;
/** plotly `c2l(v, true)`: on a log axis, the log10 of a data value, and what isn't positive `LOG_CLIP` range lengths
 *  below the range's middle (fills and bars from zero run off the plot); on others, the value. */
export declare function clipC2l(type: AxisType, range: readonly [number, number], v: number): number;
/** plotly `hoverLabelText` of a data value (`c2l`): on a log axis, its log10, and what isn't positive `0` or negated
 *  (`logOffScale`); on others, `hoverLabelText`. */
export declare function dataHoverLabelText(ax: TickState, v: number, hoverformat?: string): string;
export declare function hoverLabelText(ax: TickState, v: number, hoverformat?: string): string;
/**
 * Compute tick values + labels for a plotly-style axis. Mirrors plotly's `prepTicks` → `calcTicks`
 * (axes.ts :665-718, :908-1275) / `arrayTicks` (:1323) for linear, log, date and category axes; with `minor`, the minor ticks' values too.
 */
export declare function computeTicks(cfg: TickAxisConfig): Ticks;
/** `computeTicks`, plus the resolved `TickState` (for `hoverLabelText`). */
export declare function computeTicksWithState(cfg: TickAxisConfig): {
    ticks: Ticks;
    state: TickState;
};
/**
 * `syncround`: the range an overlaying axis stretches its own (`own`, autoranged) to, so that the values at its main
 * axis's ticks are round: multiples of a step of 1, 2, 2.5 or 5 × 10ⁿ, the smallest that fits `own` in. When both
 * ranges hold 0, and it's one of the main axis's ticks, the two zeros line up; otherwise the data sits as near the
 * middle as the steps allow. `null` when the main axis's ticks aren't evenly spaced (fewer than two, or a string
 * `dtick`).
 */
export declare function syncRoundRange(main: Pick<Ticks, 'values' | 'dtick' | 'range'>, own: [number, number]): {
    range: [number, number];
    step: number;
} | null;
