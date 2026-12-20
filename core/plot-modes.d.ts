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
/** The requested labels if the plot offers them, else its default; `'off'` if it offers none. */
export declare const resolveLabels: (requested: LabelMode | null, allowed: readonly LabelMode[]) => LabelMode;
/** What clicking a legend item does to the other series: hide them (`'solo'`), or fade them. In `<Plot>`:
 *  `soloMode={m === 'solo' ? 'hide' : 'fade'} fadeOpacity={FADE_OPACITY}`. */
export type LegendMode = 'solo' | 'highlight';
/** `h` for highlight; absent: solo. */
export declare const legendModeParam: UrlCodec<LegendMode>;
/** Faded series' opacity under `'highlight'`. */
export declare const FADE_OPACITY = 0.4;
