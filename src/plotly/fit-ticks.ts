/** Width-adaptive tick labels for evenly spaced axes (hours, years, months): as many as fit, unrotated. */
import { DATETIME_REGEXP, dateInputToMs, msToDateString } from '../core/dates'

const { ceil, floor } = Math

/** One way to label the axis: a tick every `step` slots from slot `start` (default 0), slot `i` labeled `label(i)`. */
export interface TickOption {
  step: number
  start?: number
  label: (i: number) => string
}

export interface FittedTicks {
  /** The ticked slots. */
  idxs: number[]
  text: string[]
}

/** Px per character of plotly's default tick font (12px Open Sans). Its digits are tabular, and "a" / "p" are as wide. */
export const TICK_CHAR_PX = 7.6

export interface FitTicksOpts {
  /** Labels' px widths; default `TICK_CHAR_PX` per character. */
  measure?: (text: string) => number
  /** Ticks closer than this read as clutter even when their labels fit. */
  minSpacing?: number
  /** Px between adjacent labels. */
  gap?: number
}

/**
 * Ticks for `n` evenly spaced slots across `width` px: the first of `options` (most to least preferred)
 * whose ticks are at least `minSpacing` apart and whose adjacent labels, centered on their ticks, keep
 * `gap` px between them. If none fits, the last one.
 */
export function fitTicks(n: number, width: number, options: TickOption[], { measure = t => t.length * TICK_CHAR_PX, minSpacing = 26, gap = 6 }: FitTicksOpts = {}): FittedTicks {
  for (const [k, { step, start = 0, label }] of options.entries()) {
    const idxs = Array.from({ length: ceil((n - start) / step) }, (_, j) => start + j * step)
    const text = idxs.map(label)
    const spacing = width / n * step
    const widths = text.map(measure)
    const fits = spacing >= minSpacing && widths.every((w, j) => j === 0 || (widths[j - 1] + w) / 2 + gap <= spacing)
    if (fits || k === options.length - 1) return { idxs, text }
  }
  throw new Error('fitTicks: no options')
}

/** Each step with full labels, then short ones: fewer ticks before shorter labels. */
export const tickLadder = (steps: number[], label: (i: number, short: boolean) => string): TickOption[] =>
  steps.flatMap(step => [false, true].map(short => ({ step, label: (i: number) => label(i, short) })))

/** Hour `h`'s (0–23) tick label: "12a", "1a" … "11p", or (`short`) "12a", "1" … "11". Midnight and noon keep
 *  their suffix either way, so a short axis still reads AM / PM. */
export function hourLabel(h: number, short = false): string {
  return `${h % 12 || 12}${short && h % 12 ? '' : h < 12 ? 'a' : 'p'}`
}

/** "12a", "1a" … "11p". */
export const HOUR_LABELS: string[] = Array.from({ length: 24 }, (_, h) => hourLabel(h))

/** Ticks for a 24-hour axis `width` px wide: every hour on wide plots, every 2nd, 3rd … on narrower ones,
 *  dropping "a" / "p" where that fits more. */
export function hourTicks(width: number, opts?: FitTicksOpts): FittedTicks {
  return fitTicks(24, width, tickLadder([1, 2, 3, 4, 6], hourLabel), opts)
}

const YEAR_STEPS = [1, 2, 5, 10, 20, 25, 50]

/**
 * Ticks for a year axis from `first` to `last`, `width` px wide and showing `span` years (default
 * `last - first + 1`, as for a range padded half a year each side): every year where they fit, else every
 * 2nd, 5th, 10th …, on round years. Labels are `'yy`. On an axis spanning two centuries, the first tick and
 * the new century's first are in full ("1980 '90 2000 '10"). No ticks if `last` is before `first`.
 */
export function yearTicks(first: number, last: number, width: number, span = last - first + 1, opts?: FitTicksOpts): { tickvals: number[], ticktext: string[] } {
  const n = last - first + 1
  if (n <= 0) return { tickvals: [], ticktext: [] }
  const century = (y: number) => floor(y / 100)
  const centuries = century(first) !== century(last)
  const options = YEAR_STEPS
    .map(step => ({ step, start: (step - first % step) % step }))
    // (a coarse step can have no round year in range)
    .filter(({ start }) => start < n)
    .map(({ step, start }): TickOption => ({
      step,
      start,
      label: i => {
        const y = first + i
        const full = centuries && (i === start || century(y) !== century(y - step))
        return full ? String(y) : `'${String(y).slice(2)}`
      },
    }))
  const { idxs, text } = fitTicks(n, width * n / span, options, opts)
  return { tickvals: idxs.map(i => first + i), ticktext: text }
}

// ---------------------------------------------------------------------------
// Default ticks: `<Plot>` fits year and date x axes whose ticks the app hasn't set (`fitTicks` prop)

/** The trace attributes `xAxisFit` reads (plotly's or the SVG schema's traces). */
export interface FitTicksTrace {
  type?: string
  x?: unknown
  xaxis?: string
  visible?: boolean | 'legendonly'
  orientation?: string
}

/** The x axis attributes `xAxisFit` reads. Any of the tick ones set means the app picked its own ticks. */
export interface FitTicksAxis {
  type?: string
  range?: unknown
  autorange?: unknown
  tickmode?: unknown
  tickvals?: unknown
  ticktext?: unknown
  dtick?: unknown
  nticks?: unknown
  hoverformat?: string
}

/** A year axis (integer x values in 1800–2200 on a linear axis) or a date axis spanning two months or more. */
export interface XAxisFit {
  kind: 'year' | 'date'
  /** Years, or wall-clock ms on a date axis: the axis' `range` if it sets one, else the data's extent, padded half
   *  a bar each side when there are bars. */
  lo: number
  hi: number
  /** The date axis' `hoverformat`, as coarse as the data (`%Y`, `%b %Y`, `%b %-d, %Y`, or with the time), unless the
   *  app set one. Year axes need none: plotly's own shows the year. */
  hoverformat?: string
  /** Changes when the axis would show other years: what a zoom on it is kept for. */
  key: string
}

/** What `<Plot>` sets on the x axis: as many labels as fit, unrotated, and the dates' hover format. */
export interface FittedAxisTicks {
  tickmode: 'array'
  tickangle: 0
  /** Years, or date strings; `TICK_NUDGE` of the range after the values they label. */
  tickvals: (number | string)[]
  ticktext: string[]
  hoverformat?: string
}

/**
 * Fitted tickvals sit this fraction of the axis' range after the values they label (0.1px on a 500px axis). plotly
 * (`axes.tickText`), and the SVG backend after it, label a hovered value within 1/10000 of the range of an array tick
 * with the tick's text: "'14" for 2014, or "Feb" for Feb 2024 once ticks thin out. Just past that, hover labels keep
 * the axis' `hoverformat`, in every hover mode and plotly version.
 */
export const TICK_NUDGE = 1 / 5000

const YEAR_MIN = 1800
const YEAR_MAX = 2200
const DAY_MS = 86_400_000
/** Average month. */
const MONTH_MS = 365.2425 / 12 * DAY_MS
/** Shorter date axes keep plotly's own ticks (days, hours). */
const MIN_DATE_SPAN = 60 * DAY_MS
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const { max, min } = Math

const tickAttrs = (ax: FitTicksAxis) => [ax.tickmode, ax.tickvals, ax.ticktext, ax.dtick, ax.nticks]

/** The axis' `range`, if it sets one (and isn't autoranged). */
function explicitRange(ax: FitTicksAxis): [unknown, unknown] | null {
  if (ax.autorange !== undefined && ax.autorange !== false) return null
  return Array.isArray(ax.range) && ax.range.length === 2 ? [ax.range[0], ax.range[1]] : null
}

const isDateLike = (v: unknown) => v instanceof Date || (typeof v === 'string' && /^\s*-?\d{4}-/.test(v) && DATETIME_REGEXP.test(v))

function toYear(v: unknown): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  return Number.isInteger(n) && n >= YEAR_MIN && n <= YEAR_MAX ? n : NaN
}

function toMs(v: unknown): number {
  try {
    return dateInputToMs(v as number | string | Date)
  } catch {
    return NaN
  }
}

/** Half the smallest gap between distinct values: a bar's half-width, as plotly pads bars' autorange. */
function halfBar(vs: number[]): number {
  const sorted = [...new Set(vs)].sort((a, b) => a - b)
  let gap = Infinity
  for (let i = 1; i < sorted.length; i++) gap = min(gap, sorted[i] - sorted[i - 1])
  return isFinite(gap) ? gap / 2 : 0
}

/** The hover format for dates `ms`: as coarse as they are (years, months, days, minutes). */
function dateHoverFormat(ms: number[]): string {
  const ds = ms.map(t => new Date(t))
  const midnight = ds.every(d => d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0)
  const firsts = midnight && ds.every(d => d.getUTCDate() === 1)
  if (firsts && ds.every(d => d.getUTCMonth() === 0)) return '%Y'
  if (firsts) return '%b %Y'
  return midnight ? '%b %-d, %Y' : '%b %-d, %Y, %H:%M'
}

/**
 * Whether `<Plot>` fits the x axis' ticks, and the span to fit: a year axis or a date axis whose ticks the app hasn't
 * set (`tickmode`, `tickvals`, `ticktext`, `dtick`, `nticks`). Null otherwise: other axis types, horizontal bars, x
 * values that aren't all years or all dates, or a date axis shorter than two months.
 */
export function xAxisFit(data: readonly FitTicksTrace[], axis: FitTicksAxis | undefined): XAxisFit | null {
  const ax = axis ?? {}
  if (tickAttrs(ax).some(v => v !== undefined)) return null
  if (ax.type !== undefined && !['-', 'linear', 'date'].includes(ax.type)) return null
  const traces = data.filter(t => (t.xaxis ?? 'x') === 'x' && (t.visible ?? true) === true)
  // horizontal bars' x are values, not positions
  if (traces.some(t => t.type === 'bar' && t.orientation === 'h')) return null
  const values = traces.flatMap(t => Array.isArray(t.x) || ArrayBuffer.isView(t.x) ? Array.from(t.x as ArrayLike<unknown>) : [])
    .filter(v => v !== null && v !== undefined && v !== '')
  if (!values.length) return null
  const bars = traces.some(t => t.type === 'bar')
  const range = explicitRange(ax)
  const date = ax.type === 'date' || (ax.type !== 'linear' && values.every(isDateLike))
  if (date) {
    const ms = values.map(toMs)
    if (!ms.every(isFinite)) return null
    const pad = bars ? halfBar(ms) : 0
    const [lo, hi] = range ? [toMs(range[0]), toMs(range[1])].sort((a, b) => a - b) : [min(...ms) - pad, max(...ms) + pad]
    if (!isFinite(lo) || !isFinite(hi) || hi - lo < MIN_DATE_SPAN) return null
    const key = `date:${min(...ms)}:${max(...ms)}`
    return ax.hoverformat ? { kind: 'date', lo, hi, key } : { kind: 'date', lo, hi, hoverformat: dateHoverFormat(ms), key }
  }
  const years = values.map(toYear)
  if (!years.every(isFinite)) return null
  const pad = bars ? halfBar(years) : 0
  const [lo, hi] = range ? [Number(range[0]), Number(range[1])].sort((a, b) => a - b) : [min(...years) - pad, max(...years) + pad]
  if (!isFinite(lo) || !isFinite(hi)) return null
  return { kind: 'year', lo, hi, key: `year:${min(...years)}:${max(...years)}` }
}

/** `'yy`, or the full year: `yearTicks`' labels. */
function yearLabel(y: number, full: boolean): string {
  return full ? String(y) : `'${String(y).slice(-2)}`
}

/**
 * Ticks on month starts across `[lo, hi]` (wall-clock ms) `width` px wide: every 1, 2, 3 or 6 months ("Jan '24",
 * "Apr", … with the year on Januaries and the first tick), else every 1, 2, 5, 10 … years on Jan 1, as `yearTicks`.
 */
export function monthTicks(lo: number, hi: number, width: number, opts?: FitTicksOpts): { tickvals: string[], ticktext: string[] } {
  const monthOf = (t: number) => { const d = new Date(t); return d.getUTCFullYear() * 12 + d.getUTCMonth() }
  const startOf = (m: number) => Date.UTC(floor(m / 12), m % 12, 1)
  const first = startOf(monthOf(lo)) < lo ? monthOf(lo) + 1 : monthOf(lo)
  const last = monthOf(hi)
  const n = last - first + 1
  if (n <= 0) return { tickvals: [], ticktext: [] }
  const year = (m: number) => floor(m / 12)
  const century = (y: number) => floor(y / 100)
  const centuries = century(year(first)) !== century(year(last))
  const aligned = (step: number) => (step - ((first % step) + step) % step) % step
  const months: TickOption[] = [1, 2, 3, 6].map(step => {
    const start = aligned(step)
    return {
      step,
      start,
      label: i => {
        const m = first + i
        return m % 12 === 0 || i === start ? `${MONTH_NAMES[m % 12]} ${yearLabel(year(m), false)}` : MONTH_NAMES[m % 12]
      },
    }
  })
  const years: TickOption[] = YEAR_STEPS.map(y => y * 12).map(step => {
    const start = aligned(step)
    return {
      step,
      start,
      label: i => {
        const y = year(first + i)
        return yearLabel(y, centuries && (i === start || century(y) !== century(y - step / 12)))
      },
    }
  })
  const options = [...months, ...years].filter(({ start = 0 }) => start < n)
  if (!options.length) return { tickvals: [], ticktext: [] }
  const { idxs, text } = fitTicks(n, width * n * MONTH_MS / (hi - lo), options, opts)
  const iso = (m: number) => `${String(year(m)).padStart(4, '0')}-${String(m % 12 + 1).padStart(2, '0')}-01`
  return { tickvals: idxs.map(i => iso(first + i)), ticktext: text }
}

/** An x value (or a range end, as plotly's `plotly_relayout` gives it) in `fit`'s units: years, or wall-clock ms. */
export function fitValue(fit: XAxisFit, v: unknown): number {
  return fit.kind === 'date' ? toMs(v) : typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
}

/** The fitted ticks for `fit` across `width` px, or over `range` (a zoom, in `fitValue`'s units). */
export function fitXTicks(fit: XAxisFit, width: number, range?: readonly [number, number] | null, opts?: FitTicksOpts): FittedAxisTicks | null {
  if (width <= 0) return null
  const [lo, hi] = range ? [min(...range), max(...range)] : [fit.lo, fit.hi]
  if (!isFinite(lo) || !isFinite(hi) || hi <= lo) return null
  // (zoomed to under two months, as unzoomed: the dates' own ticks, by day or week)
  if (fit.kind === 'date' && hi - lo < MIN_DATE_SPAN) return null
  const { tickvals, ticktext } = fit.kind === 'date'
    ? monthTicks(lo, hi, width, opts)
    : yearTicks(ceil(lo - 1e-9), floor(hi + 1e-9), width, hi - lo, opts)
  if (!tickvals.length) return null
  const nudge = (hi - lo) * TICK_NUDGE
  const nudged = tickvals.map(v => typeof v === 'number' ? v + nudge : msToDateString(dateInputToMs(v) + nudge))
  const ticks: FittedAxisTicks = { tickmode: 'array', tickangle: 0, tickvals: nudged, ticktext }
  return fit.hoverformat ? { ...ticks, hoverformat: fit.hoverformat } : ticks
}

/** `xAxisFit`, then `fitXTicks`: the x ticks `<Plot>` sets by default, or null where it leaves them to plotly. */
export function fittedXTicks(data: readonly FitTicksTrace[], axis: FitTicksAxis | undefined, width: number, opts?: FitTicksOpts): FittedAxisTicks | null {
  const fit = xAxisFit(data, axis)
  return fit && fitXTicks(fit, width, null, opts)
}
