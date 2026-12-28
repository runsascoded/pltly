/**
 * Means for by-month plots (a trace per year, its points the months): each month's mean over the years shown
 * (`'all'`), each year's trailing mean over a window of years (`'5'`), or none (`'off'`). The choice, its URL param and
 * labels, and the math. No DOM or plotly, so a Worker's card draws the same numbers as the page. `layout.groupmeans`
 * (`pltly/svg`) draws them over grouped bars; `withMeans` (`pltly/plotly`) builds a figure's traces and layout for a
 * mode.
 */
import type { UrlCodec } from './plot-modes'

const { min } = Math

const isNum = (v: unknown): v is number => typeof v === 'number' && isFinite(v)

/** Each position's mean over the years shown (`'all'`), each year's mean with the `n - 1` before it (`'5'`: a whole
 *  number, 2 or more), or none (`'off'`). */
export type MeanMode = 'all' | 'off' | `${number}`

/** A picker's modes, its default first: all years, then 10-, 5- and 3-year windows, then off (crashes' order). */
export const MEAN_MODES: readonly MeanMode[] = ['all', '10', '5', '3', 'off']

/** The years a mode's trailing mean spans (`'5'` → 5); `undefined` for `'all'` and `'off'`. */
export function meanWindow(mode: MeanMode): number | undefined {
  return mode === 'all' || mode === 'off' ? undefined : Number(mode)
}

const isWindow = (s: string) => /^[1-9]\d*$/.test(s) && Number(s) >= 2

/** `a` (all years), `0` (off), or the window (`5`); absent, or not one of these (`null`): the plot's default. */
export const meanParam: UrlCodec<MeanMode | null> = {
  encode: m => m === null ? undefined : m === 'all' ? 'a' : m === 'off' ? '0' : m,
  decode: s => s === undefined ? null : s === 'a' ? 'all' : s === '0' ? 'off' : isWindow(s) ? s as MeanMode : null,
}

/** The requested mode if the plot offers it, else its default, `allowed[0]`. */
export const resolveMeanMode = (requested: MeanMode | null, allowed: readonly MeanMode[]): MeanMode =>
  requested !== null && allowed.includes(requested) ? requested : allowed[0]

/** A mode's name for legends, hover text and cards: `'avg'`, `'5-yr avg'` (`unit`: what a trace is, default `'yr'`);
 *  `''` for `'off'`. */
export function meanLabel(mode: MeanMode, unit = 'yr'): string {
  const window = meanWindow(mode)
  return mode === 'off' ? '' : window === undefined ? 'avg' : `${window}-${unit} avg`
}

/** One trace's bars: positions (calc units) and values (`undefined` where missing), by point. */
export interface MeanSeries {
  pos: readonly (number | undefined)[]
  size: readonly (number | undefined)[]
}

/** A position's mean, over the `n` values there. */
export interface PositionMean<P = number> {
  pos: P
  mean: number
  n: number
}

/** Each position's mean over `series`' values there (missing ones left out), in order of first appearance; none where
 *  no series has a value. */
export function positionMeans(series: readonly MeanSeries[]): PositionMean[] {
  const sums = new Map<number, { sum: number, n: number }>()
  for (const { pos, size } of series) {
    for (let i = 0; i < min(pos.length, size.length); i++) {
      const p = pos[i]
      if (p === undefined) continue
      let e = sums.get(p)
      if (!e) sums.set(p, e = { sum: 0, n: 0 })
      const v = size[i]
      if (isNum(v)) {
        e.sum += v
        e.n++
      }
    }
  }
  return [...sums].flatMap(([pos, { sum, n }]) => n ? [{ pos, mean: sum / n, n }] : [])
}

/** Per series, per point: the mean of its value and those of the `window - 1` series before it, at its position;
 *  `undefined` where one of them has none there, or there are too few before. */
export function trailingMeans(series: readonly MeanSeries[], window: number): (number | undefined)[][] {
  const values = series.map(({ pos, size }) => {
    const at = new Map<number, number>()
    for (let i = 0; i < min(pos.length, size.length); i++) {
      const p = pos[i]
      const v = size[i]
      if (p !== undefined && isNum(v) && !at.has(p)) at.set(p, v)
    }
    return at
  })
  return series.map(({ pos }, k) => pos.map(p => {
    if (p === undefined || k + 1 < window) return undefined
    let sum = 0
    for (let j = k - window + 1; j <= k; j++) {
      const v = values[j].get(p)
      if (v === undefined) return undefined
      sum += v
    }
    return sum / window
  }))
}

/** Series' values by point, sharing positions by index (a year's 12 months); `null` / `undefined` where missing. */
export type SeriesValues = readonly (readonly (number | null | undefined)[])[]

const asSeries = (values: SeriesValues): MeanSeries[] =>
  values.map(vs => ({ pos: vs.map((_, i) => i), size: vs.map(v => isNum(v) ? v : undefined) }))

const width = (values: SeriesValues) => values.reduce((w, vs) => Math.max(w, vs.length), 0)

/**
 * Per series, per point, its mean as a mode draws it (`layout.groupmeans`): `'all'`, the position's over all `values`
 * (the same for each series); a window, the series' trailing mean (`trailingMeans`), counting `prior` (the series before
 * the first, oldest first, e.g. the years before those shown) in the windows; `null` for `'off'`, and where a value in
 * the window is missing or there are too few before.
 */
export function seriesMeans(values: SeriesValues, mode: MeanMode, prior: SeriesValues = []): (number | null)[][] {
  const window = meanWindow(mode)
  if (mode === 'off') return values.map(vs => vs.map(() => null))
  if (window === undefined) {
    const at = new Map(positionMeans(asSeries(values)).map(m => [m.pos, m.mean]))
    return values.map(vs => vs.map((_, i) => at.get(i) ?? null))
  }
  const means = trailingMeans(asSeries([...prior, ...values]), window).slice(prior.length)
  return means.map(ms => ms.map(m => m ?? null))
}

/**
 * A mode's mean as one line through the positions (a plot of a line per series): `'all'`, each position's mean over
 * `values`; a window, the mean of the latest `window` values there (`prior`, then `values`; missing ones skipped, so a
 * year still in progress doesn't cut it short); `null` for `'off'`, and where there are too few values.
 */
export function meanLine(values: SeriesValues, mode: MeanMode, prior: SeriesValues = []): (number | null)[] {
  const window = meanWindow(mode)
  const n = width(values)
  if (mode === 'off') return Array.from({ length: n }, () => null)
  if (window === undefined) {
    const at = new Map(positionMeans(asSeries(values)).map(m => [m.pos, m.mean]))
    return Array.from({ length: n }, (_, i) => at.get(i) ?? null)
  }
  const all = [...prior, ...values]
  return Array.from({ length: n }, (_, i) => {
    const latest: number[] = []
    for (let k = all.length - 1; k >= 0 && latest.length < window; k--) {
      const v = all[k][i]
      if (isNum(v)) latest.push(v)
    }
    return latest.length < window ? null : latest.reduce((a, b) => a + b, 0) / window
  })
}
