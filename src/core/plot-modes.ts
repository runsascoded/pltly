/**
 * The choices a bar / line plot offers (how series are drawn, counts or %, value labels, what a
 * legend click does), with URL codecs. No DOM or plotly, so a Worker can import it.
 */

/** A URL param's codec, shaped like use-prms's `Param`. `encode` gives `undefined` for the default. */
export interface UrlCodec<T> {
  encode: (value: T) => string | undefined
  decode: (encoded: string | undefined) => T
}

function codec<T extends string, D extends T | null>(init: D, codes: Record<T, string>): UrlCodec<T | D> {
  const values = new Map(Object.entries(codes).map(([v, c]) => [c as string, v as T]))
  return {
    encode: v => v === init || v === null ? undefined : codes[v as T],
    decode: s => (s === undefined ? undefined : values.get(s)) ?? init,
  }
}

/** The requested option if the plot offers it, else its default, `allowed[0]`. */
const resolve = <T>(requested: T | null, allowed: readonly T[]): T =>
  requested !== null && allowed.includes(requested) ? requested : allowed[0]

/** Lines, stacked bars, or grouped bars. */
export type PlotMode = 'lines' | 'stack' | 'group'

/** `l` / `s` / `g`; absent (`null`): the plot's default. */
export const modeParam: UrlCodec<PlotMode | null> = codec(null, { lines: 'l', stack: 's', group: 'g' })

/** The requested mode if the plot offers it, else its default, `allowed[0]`. */
export const resolveMode = (requested: PlotMode | null, allowed: readonly PlotMode[]): PlotMode => resolve(requested, allowed)

/** Counts, or percentages. */
export type ValueMode = 'n' | 'pct'

/** What a % is of: each x's total over the series (shares, which stack to 100%), or each series' own peak. */
export type PctOf = 'total' | 'peak'

/** `p` for %; absent: counts. */
export const valueParam: UrlCodec<ValueMode> = codec('n', { n: 'n', pct: 'p' })

/** Bars' value labels: none, inside each bar (where they fit), or above (each bar, or each stack's total). */
export type LabelMode = 'off' | 'in' | 'out'

/** `0` / `i` / `o`; absent (`null`): the plot mode's default (`labelModes(…)[0]`). */
export const labelParam: UrlCodec<LabelMode | null> = codec(null, { off: '0', in: 'i', out: 'o' })

/**
 * The value labels a plot offers, its default first. Lines: none. Grouped bars: above each bar first.
 * Stacked bars: inside the segments first, or above as each stack's total, unless every stack is 100%.
 */
export function labelModes(mode: PlotMode, value: ValueMode, pctOf: PctOf = 'total'): LabelMode[] {
  if (mode === 'lines') return []
  if (mode === 'group') return ['out', 'in', 'off']
  return value === 'pct' && pctOf === 'total' ? ['in', 'off'] : ['in', 'out', 'off']
}

/** The requested labels if the plot offers them, else its default; `'off'` if it offers none. */
export const resolveLabels = (requested: LabelMode | null, allowed: readonly LabelMode[]): LabelMode =>
  allowed.length ? resolve(requested, allowed) : 'off'

/** What clicking a legend item does to the other series: hide them (`'solo'`), or fade them. In `<Plot>`:
 *  `soloMode={m === 'solo' ? 'hide' : 'fade'} fadeOpacity={FADE_OPACITY}`. */
export type LegendMode = 'solo' | 'highlight'

/** `h` for highlight; absent: solo. */
export const legendModeParam: UrlCodec<LegendMode> = codec('solo', { solo: 's', highlight: 'h' })

/** Faded series' opacity under `'highlight'`. */
export const FADE_OPACITY = 0.4
