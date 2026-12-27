/**
 * The choices a bar / line plot offers (how series are drawn, counts or %, value labels, what a
 * legend click does), with URL codecs. No DOM or plotly, so a Worker can import it.
 */
/** A URL param's codec, shaped like use-prms's `Param`. `encode` gives `undefined` for the default. */
export interface UrlCodec<T> {
    encode: (value: T) => string | undefined;
    decode: (encoded: string | undefined) => T;
}
/** Lines, stacked bars, or grouped bars. */
export type PlotMode = 'lines' | 'stack' | 'group';
/** `l` / `s` / `g`; absent (`null`): the plot's default. */
export declare const modeParam: UrlCodec<PlotMode | null>;
/** The requested mode if the plot offers it, else its default, `allowed[0]`. */
export declare const resolveMode: (requested: PlotMode | null, allowed: readonly PlotMode[]) => PlotMode;
/** Counts, or percentages. */
export type ValueMode = 'n' | 'pct';
/** What a % is of: each x's total over the series (shares, which stack to 100%), or each series' own peak. */
export type PctOf = 'total' | 'peak';
/** `p` for %; absent: counts. */
export declare const valueParam: UrlCodec<ValueMode>;
/** Bars' value labels: none, inside each bar (where they fit), or above (each bar, or each stack's total). */
export type LabelMode = 'off' | 'in' | 'out';
/** `0` / `i` / `o`; absent (`null`): the plot mode's default (`labelModes(…)[0]`). */
export declare const labelParam: UrlCodec<LabelMode | null>;
/**
 * The value labels a plot offers, its default first. Lines: none. Grouped bars: above each bar first.
 * Stacked bars: inside the segments first, or above as each stack's total, unless every stack is 100%.
 */
export declare function labelModes(mode: PlotMode, value: ValueMode, pctOf?: PctOf): LabelMode[];
/** Why a plot can't draw a label mode: lines have none, every stack is 100% (no total to show above), or its bars are too
 *  narrow for them (`seriesTraces`' `unfit`). */
export type LabelOff = 'lines' | 'total' | 'narrow';
/** A label toggle's option: `off` says why it's disabled, if it is. */
export interface LabelOption {
    mode: LabelMode;
    off?: LabelOff;
}
/** Label modes in a toggle's order. */
export declare const LABEL_MODES: readonly LabelMode[];
/**
 * A label toggle's options: always all three, in `LABEL_MODES` order, each the plot can't draw saying why. A toggle
 * should disable those (with a tooltip from `off`) rather than drop them, so its width doesn't change with the plot's
 * mode or value. `unfit`: the modes that don't fit at this size (`seriesTraces`' `unfit`; it returns these options too,
 * as `labelOptions`).
 */
export declare function labelOptions(mode: PlotMode, value: ValueMode, pctOf?: PctOf, unfit?: readonly LabelMode[]): LabelOption[];
/** The requested labels if the plot offers them, else its default; `'off'` if it offers none. */
export declare const resolveLabels: (requested: LabelMode | null, allowed: readonly LabelMode[]) => LabelMode;
/**
 * Which bars get a value label: none, each x's highest across the series (with its series' name), or every bar's,
 * giving way where they overlap. For bars side by side, where the series share each x; `barLabels` (`pltly/plotly`)
 * fills in their traces. Beside `LabelMode` (where labels go), for plots that pick which.
 */
export type LabelCoverage = 'none' | 'highs' | 'all';
/** `0` / `h` / `a`; absent (`null`): the plot's default (`labelCoverages(…)[0]`). */
export declare const labelCoverageParam: UrlCodec<LabelCoverage | null>;
/** Label coverages in a toggle's order. */
export declare const LABEL_COVERAGES: readonly LabelCoverage[];
/** The label coverages a plot offers, its default first: grouped bars `highs`, then `all`; others only `none` (lines
 *  have no labels; stacked bars, `LabelMode`'s inside / above). */
export declare function labelCoverages(mode: PlotMode): LabelCoverage[];
/** Why a plot can't draw a label coverage: lines have no value labels; a stack's bars don't stand side by side. */
export type LabelCoverageOff = 'lines' | 'stack';
/** A coverage toggle's option: `off` says why it's disabled, if it is. */
export interface LabelCoverageOption {
    coverage: LabelCoverage;
    off?: LabelCoverageOff;
}
/** A coverage toggle's options: always all three, in `LABEL_COVERAGES` order, those the plot can't draw saying why
 *  (as `labelOptions`). */
export declare function labelCoverageOptions(mode: PlotMode): LabelCoverageOption[];
/** The requested coverage if the plot offers it, else its default. */
export declare const resolveLabelCoverage: (requested: LabelCoverage | null, allowed: readonly LabelCoverage[]) => LabelCoverage;
/** What clicking a legend item does to the other series: hide them (`'solo'`), or fade them. In `<Plot>`:
 *  `soloMode={m === 'solo' ? 'hide' : 'fade'} fadeOpacity={FADE_OPACITY}`. */
export type LegendMode = 'solo' | 'highlight';
/** `h` for highlight; absent: solo. */
export declare const legendModeParam: UrlCodec<LegendMode>;
/** Faded series' opacity under `'highlight'`. */
export declare const FADE_OPACITY = 0.4;
