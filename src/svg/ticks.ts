/**
 * Axis tick generation for the SVG backend: a plotly-subset axis config → tick values + labels.
 *
 * Pure (no DOM, no `gd`). Output is intended to equal plotly's `ax._vals` (values + label text) for
 * the same config; see `e2e/svg-tick-parity.spec.ts`.
 *
 * Provenance (the svg-backend spec's "tripwire rule"): every algorithm below names its source.
 * - d3 modules: `d3-format` (numeric `tickformat`), `d3-time-format` (`utcFormat`: date labels +
 *   date→string).
 * - plotly.js extractions, cited as `plotly: <file>#<function>`. Paths refer to the
 *   `runsascoded/plotly.js` fork (`src/**.ts`); line numbers are from stock plotly.js 2.35.3's `.js`
 *   (what the parity harness renders against), whose function bodies the fork's TS port mirrors.
 *
 * Category axes: values are category indices; labels are the category names (`formatCategory`), and
 * auto ticks step by whole categories, thinned to fit `length / bigFont(tickfont.size)` labels
 * (`prepTicks` / `autoTicks` category branches), never outside the category list (`tickFirst` /
 * `calcTicks`).
 *
 * Date values are plotly "timezone-naive" milliseconds: the wall-clock components of a date string
 * are read as if UTC (`Date.UTC(...)`), and all formatting uses d3's `utc*` variants, so output
 * never depends on the host's timezone (cf. `specs/done/date-ticks-tz-mismatch.md`).
 */
import { format as d3Format } from 'd3-format'
import { utcFormat } from 'd3-time-format'
import { findExtremes, getAutoRange, type RangeMode } from './autorange'
import { dateInputToMs, dateToMs } from '../core/dates'

export type { RangeMode }

const { abs, ceil, floor, log, log10, max, min, pow, round, LN10 } = Math

export type AxisType = 'linear' | 'log' | 'date' | 'category'
export type TickMode = 'auto' | 'linear' | 'array'
/** An axis's tick mode: `'sync'` puts an overlaying axis's ticks where its main axis's are (plotly ≥ 2.13). */
export type AxisTickMode = TickMode | 'sync'
/** plotly `exponentformat` (but the fork's `'SI extended'`): `'power'` labels are `×10<sup>p</sup>` markup. */
export type ExponentFormat = 'B' | 'SI' | 'e' | 'E' | 'power' | 'none'
/** Which tick labels get `tickprefix` / `ticksuffix` (hover labels get them unless `'none'`). */
export type ShowAffix = 'all' | 'first' | 'last' | 'none'
/** Linear and log axes: numbers. Date axes: ms since epoch (timezone-naive) or a plotly date string. */
export type AxisValue = number | string

export interface TickAxisConfig {
  /** Default `'linear'`. */
  type?: AxisType
  /** Axis pixel length (plotly `ax._length`). Drives auto tick count and autorange padding. */
  length: number
  /** `'x'` → ≈80px/tick, `'y'` → ≈40px/tick (plotly `prepTicks`). Default `'x'`. */
  letter?: 'x' | 'y'
  /** Explicit range (log axes: in log10 units, as plotly's). If omitted, `extent` is autoranged. Reversed
   *  (`range[0] > range[1]`) is supported. */
  range?: [AxisValue, AxisValue]
  /** Data extent `[min, max]` (log axes: data units, positive), autoranged when `range` is absent. */
  extent?: [AxisValue, AxisValue]
  /** Whether the extent gets plotly's 5%-of-length `extrapad` (scatter y, bars' value axis). Default `true`. */
  padded?: boolean
  /** Linear axes only (as in plotly, ignored for dates). Default `'normal'`. */
  rangemode?: RangeMode
  /** Defaults like plotly: `'array'` if `tickvals`, `'linear'` if `dtick`, else `'auto'`. `'sync'` takes its values
   *  from `sync` (without it, `'auto'`, as plotly treats an axis that overlays none). */
  tickmode?: AxisTickMode
  /** `tickmode: 'sync'`: the values (and minor ones) at the main axis's ticks, in this axis's linear units. Labels
   *  are formatted for `dtick`, if given, else the auto one (plotly `syncTicks`). */
  sync?: { values: number[], minor?: number[] }
  nticks?: number
  /** Number (linear units / ms; log axes: log10 units), `'M<n>'` for date axes, or on log axes `'L<f>'` (every `f`
   *  in data units), `'D1'` (every digit between powers of 10) or `'D2'` (2 and 5). */
  dtick?: number | string
  /** Log axes: log10 units, except with an `'L<f>'` dtick (data units); `'D1'` / `'D2'` ignore it (plotly's). */
  tick0?: AxisValue
  /** d3-format (linear) or d3-time-format (date) string. */
  tickformat?: string
  /** In data units (log axes too; non-positive ones are dropped there). */
  tickvals?: AxisValue[]
  ticktext?: string[]
  /** Default `'B'` (plotly default). */
  exponentformat?: ExponentFormat
  separatethousands?: boolean
  /** Default 3. */
  minexponent?: number
  /** Text before / after each label, except `ticktext` (plotly `tickprefix` / `ticksuffix`). */
  tickprefix?: string
  ticksuffix?: string
  /** Default: the other one's value if it's set, else `'all'` (plotly `show_dflt`). */
  showtickprefix?: ShowAffix
  showticksuffix?: ShowAffix
  /**
   * Forced minimum auto `dtick` + its `tick0` (plotly `ax._minDtick` / `ax._forceTick0`, set by
   * grouped/stacked bars on their position axis so ticks don't fall between bars).
   */
  minDtick?: { dtick: number, tick0: number }
  /** Category axes: the category names, in axis order (plotly `ax._categories`); values are indices. */
  categories?: string[]
  /** Tick label font size (default 12): category axes' auto tick count, and log axes' label `styles`. */
  tickfontSize?: number
  /** Minor ticks (plotly `minor`, when it draws ticks or a grid): their values are `Ticks.minor`. */
  minor?: MinorTickConfig
}

/** Where an axis's minor ticks go (plotly `minor`'s `tickmode`, `nticks`, `dtick`, `tick0`, `tickvals`). */
export interface MinorTickConfig {
  /** Defaults like the major ticks': `'array'` if `tickvals`, `'linear'` if `dtick`, else `'auto'`. */
  tickmode?: TickMode
  /** `'auto'`: about this many minor ticks per major one (default 5; 0: as many as the axis's length fits). */
  nticks?: number
  /** As the major `dtick`. */
  dtick?: number | string
  /** As the major `tick0`; default 0 (dates: 2000-01-01, or the Sunday after with weekly `dtick`s). `'auto'`: the
   *  major ticks'. */
  tick0?: AxisValue
  tickvals?: AxisValue[]
}

/** A tick label's font size and shift, px (plotly `tickText`'s `fontSize`, `dx`, `dy`). */
export interface TickStyle { size: number, dx: number, dy: number }

export interface Ticks {
  /** Tick positions in linear space (numbers; ms for date axes), in axis order. */
  values: number[]
  /** Labels, parallel to `values`. Multi-line labels use plotly's `<br>`. */
  labels: string[]
  /** Resolved range (after autorange), linear space. */
  range: [number, number]
  /** Resolved `dtick` (`null` in array mode). */
  dtick: number | string | null
  /** Log axes: each label's size and shift. The digits between powers of 10 (`'D1'` / `'D2'`) are ¾ size, and
   *  with `'D1'` the powers of 10 move aside for the 9s. Other axes' labels are all at the tick font size, in
   *  place. */
  styles?: TickStyle[]
  /** With `TickAxisConfig.minor`: the minor ticks' values (linear space, in axis order; none where there's a
   *  major tick, unless either is `'array'`). */
  minor?: number[]
}

// plotly: src/constants/numerical.ts
const ONEAVGYEAR = 31557600000
const ONEAVGMONTH = 2629800000
const ONEWEEK = 604800000
const ONEDAY = 86400000
const ONEHOUR = 3600000
const ONEMIN = 60000
const ONESEC = 1000
const MINUS_SIGN = '\u2212'

// plotly: src/lib/dates.ts#dateTick0 — '2000-01-01' (Saturday), '2000-01-02' (Sunday), +1 day (Monday)
const DATE_TICK0 = Date.UTC(2000, 0, 1)
const DATE_TICK0_SUNDAY = Date.UTC(2000, 0, 2)
const DATE_TICK0_MONDAY = Date.UTC(2000, 0, 3)

// plotly: src/locale-en.ts (`format.year` / `month` / `dayMonth` / `dayMonthYear`)
const EXTRA_FORMAT = { year: '%Y', month: '%b %Y', dayMonth: '%b %-d', dayMonthYear: '%b %-d, %Y' }
const SEPARATORS = '.,'

const SIPREFIXES = ['f', 'p', 'n', 'μ', 'm', '', 'k', 'M', 'G', 'T']

/** Tick rounding precision (plotly `ax._tickround`): date field letter, or # of digits. */
export type TickRound = 'y' | 'm' | 'd' | 'M' | 'S' | number | null

/**
 * An axis's resolved tick state (plotly's `ax.dtick` / `_tickround` / `_tickexponent` / formats
 * after `prepTicks`): what `hoverLabelText` formats with. Plain data.
 */
export interface TickState {
  type: AxisType
  /** plotly `ax._id`'s letter (log labels' shifts differ by it). */
  letter: 'x' | 'y'
  range: [number, number]
  dtick: number | string
  tick0: number
  tickround: TickRound
  tickexponent: number
  tickformat?: string
  exponentformat: ExponentFormat
  separatethousands: boolean
  minexponent: number
  tickmode: AxisTickMode
  tickvals?: number[]
  ticktext?: string[]
  /** Category axes: category names by index. */
  categories?: string[]
  tickprefix?: string
  ticksuffix?: string
  showtickprefix?: ShowAffix
  showticksuffix?: ShowAffix
}
type Resolved = TickState

// ---------------------------------------------------------------------------
// Value conversion

export { dateInputToMs, dateToMs } from '../core/dates'

/** An axis value → linear space. On log axes `data` values (plotly `d2l`) are log10'd (non-positive ones: `NaN`,
 *  plotly's `BADNUM`); `range` and `tick0` values are log10 units already (plotly `r2l`). */
function toLinear(v: AxisValue, type: AxisType, categories?: string[], data = false): number {
  if (type === 'date' && typeof v === 'string') return dateToMs(v)
  if (type === 'category' && typeof v === 'string') {
    // plotly: set_convert.ts `getRangePosition` / `d2l_noadd` — a category name → its index
    const i = (categories ?? []).indexOf(v)
    if (i < 0) throw new Error(`pltly/svg: unknown category ${JSON.stringify(v)}`)
    return i
  }
  const n = Number(v)
  if (!isFinite(n)) throw new Error(`pltly/svg: non-numeric axis value ${JSON.stringify(v)}`)
  return type === 'log' && data ? n > 0 ? log10p(n) : NaN : n
}

/** plotly: set_convert.ts `fromLog` (log axes' `l2c`). */
function fromLog(v: number): number {
  return pow(10, v)
}

function lpad(val: number, digits: number): string {
  return String(val + pow(10, digits)).substr(1)
}

/** plotly: src/lib/dates.ts#includeTime (:323) */
function includeTime(dateStr: string, h: number, m: number, s: number, msec10: number): string {
  if (h || m || s || msec10) {
    dateStr += ' ' + lpad(h, 2) + ':' + lpad(m, 2)
    if (s || msec10) {
      dateStr += ':' + lpad(s, 2)
      if (msec10) {
        let digits = 4
        while (msec10 % 10 === 0) {
          digits -= 1
          msec10 /= 10
        }
        dateStr += '.' + lpad(msec10, digits)
      }
    }
  }
  return dateStr
}

const fmtYMD = utcFormat('%Y-%m-%d')

/** ms → shortest plotly date string. plotly: src/lib/dates.ts#ms2DateTime (:251), `r = 0`, gregorian. */
export function msToDate(ms: number): string {
  const msecTenths = floor(mod(ms + 0.05, 1) * 10)
  const d = new Date(round(ms - msecTenths / 10))
  return includeTime(
    fmtYMD(d),
    d.getUTCHours(),
    d.getUTCMinutes(),
    d.getUTCSeconds(),
    d.getUTCMilliseconds() * 10 + msecTenths,
  )
}

/** plotly: src/lib/mod.ts#mod */
function mod(v: number, d: number): number {
  const out = v % d
  return out < 0 ? out + d : out
}

// ---------------------------------------------------------------------------
// Autorange

/**
 * Range for a single `[min, max]` extent: `getAutoRange` (see `autorange.ts`) over one min + one max
 * extreme with pad = `padded ? 5% of length : 0` (`makePadFn`'s `extrappad`).
 */
export function autoRange(
  extent: [number, number],
  length: number,
  padded: boolean = true,
  rangemode: RangeMode = 'normal',
): [number, number] {
  return getAutoRange(findExtremes(extent, { padded }, 'linear'), length, rangemode)!
}

// ---------------------------------------------------------------------------
// Tick spacing (plotly: src/plots/cartesian/axes.ts)

const roundBase10 = [2, 5, 10]
const roundBase24 = [1, 2, 3, 6, 12]
const roundBase60 = [1, 2, 5, 10, 15, 30]
const roundDays = [1, 2, 3, 7, 14]

/**
 * Smallest element of sorted `arr` strictly greater than `val` (else the last element); `reverse`: the largest
 * strictly less. plotly: src/lib/search.ts#roundUp (:105).
 */
export function roundUp(val: number, arr: number[], reverse = false): number {
  let low = 0
  let high = arr.length - 1
  let c = 0
  const dlow = reverse ? 0 : 1
  const dhigh = reverse ? 1 : 0
  const rounded = reverse ? ceil : floor
  while (low < high && c++ < 100) {
    const mid = rounded((low + high) / 2)
    if (arr[mid] <= val) low = mid + dlow
    else high = mid - dhigh
  }
  return arr[low]
}

// plotly: axes.ts — log10 of the digits 1-10 (`D1`) and of 2, 5 (`D2`), with one below 1 so reversed axes round
// down past it
const roundLog1 = [-0.046, 0, 0.301, 0.477, 0.602, 0.699, 0.778, 0.845, 0.903, 0.954, 1]
const roundLog2 = [-0.301, 0, 0.301, 0.699, 1]

/** d3 v3's `d3.round` (plotly axes.ts#d3Round). */
function d3Round(x: number, n: number): number {
  return n ? round(x * (n = pow(10, n))) / n : round(x)
}

/** plotly: axes.ts#roundDTick (:1383) */
function roundDTick(roughDTick: number, base: number, roundingSet: number[]): number {
  return base * roundUp(roughDTick / base, roundingSet)
}

/**
 * NB: `log(x) / LN10`, not `Math.log10`: they disagree at exact powers of 10
 * (`log(1000) / LN10 === 2.9999999999999996`), and plotly uses the former.
 */
function log10p(x: number): number {
  return log(x) / LN10
}

/**
 * "Nice" dtick + tick0 from a rough spacing. plotly: axes.ts#autoTicks (:1403-1508), linear, log, date and
 * category branches (angular omitted).
 */
export function autoTicks(type: AxisType, roughDTick: number, range: [number, number], tickformat?: string, minor = false): { dtick: number | string, tick0: number } {
  const getBase = (v: number) => pow(v, floor(log10p(roughDTick)))
  if (type === 'log') {
    // (log axes get more ticks than `nticks` asks for; minor ones, under the major ones, needn't)
    if (minor) roughDTick *= 1.5
    // over 0.7 decades a tick: only powers of 10
    if (roughDTick > 0.7) return { dtick: ceil(roughDTick), tick0: 0 }
    // a span under a decade: ticks evenly spaced in data units, labeled in full
    if (abs(range[1] - range[0]) < 1) {
      const nt = 1.5 * abs((range[1] - range[0]) / roughDTick)
      const rough = abs(pow(10, range[1]) - pow(10, range[0])) / nt
      return { dtick: 'L' + roundDTick(rough, pow(10, floor(log10p(rough))), roundBase10), tick0: 0 }
    }
    // the digits between powers of 10: 2 and 5, or all of them
    return { dtick: roughDTick > 0.3 ? 'D2' : 'D1', tick0: 0 }
  }
  if (type === 'date') {
    const roughX2 = 2 * roughDTick
    if (roughX2 > ONEAVGYEAR) {
      roughDTick /= ONEAVGYEAR
      return { dtick: 'M' + 12 * roundDTick(roughDTick, getBase(10), roundBase10), tick0: DATE_TICK0 }
    }
    if (roughX2 > ONEAVGMONTH) {
      roughDTick /= ONEAVGMONTH
      return { dtick: 'M' + roundDTick(roughDTick, 1, roundBase24), tick0: DATE_TICK0 }
    }
    if (roughX2 > ONEDAY) {
      // Week-ish ticks land on Sundays (Mondays if the format shows ISO/Monday-based weeks)
      const tick0 = tickformat && /%[uVW]/.test(tickformat) ? DATE_TICK0_MONDAY : DATE_TICK0_SUNDAY
      return { dtick: roundDTick(roughDTick, ONEDAY, roundDays), tick0 }
    }
    let dtick: number
    if (roughX2 > ONEHOUR) dtick = roundDTick(roughDTick, ONEHOUR, roundBase24)
    else if (roughX2 > ONEMIN) dtick = roundDTick(roughDTick, ONEMIN, roundBase60)
    else if (roughX2 > ONESEC) dtick = roundDTick(roughDTick, ONESEC, roundBase60)
    else dtick = roundDTick(roughDTick, getBase(10), roundBase10)
    return { dtick, tick0: DATE_TICK0 }
  }
  // plotly: axes.ts#autoTicks category branch — whole-category steps, at least 1
  if (type === 'category') return { dtick: ceil(max(roughDTick, 1)), tick0: 0 }
  const dtick = roundDTick(roughDTick, getBase(10), roundBase10)
  return { dtick: dtick === 0 ? 1 : dtick, tick0: 0 }
}

function isSIFormat(f: ExponentFormat): boolean {
  return f === 'SI' || f === 'B'
}

/** Past SI's prefixes (10^-15 is `f`, 10^14 `100T`), `SI` and `B` labels switch to `power`. */
function beyondSI(exponent: number): boolean {
  return exponent > 14 || exponent < -15
}

/**
 * Label precision for a given dtick. plotly: axes.ts#autoTickRound (:1510-1570).
 * `tick0` is only consulted for date axes (a non-canonical tick0 forces more date precision).
 */
function autoTickRound(
  type: AxisType,
  dtick: number | string,
  tick0: number,
  range: [number, number],
  exponentformat: ExponentFormat,
  minexponent: number,
): { tickround: TickRound, tickexponent: number } {
  if (type === 'category') return { tickround: null, tickexponent: 0 }
  // log digits (`D1` / `D2`): no rounding (labels are whole digits, or powers formatted on their own)
  if (typeof dtick === 'string' && dtick.charAt(0) === 'D') return { tickround: null, tickexponent: 0 }
  if (type === 'date') {
    const tick0str = msToDate(tick0).replace(/(^-|i)/g, '')
    const tick0len = tick0str.length
    let tickround: TickRound
    if (typeof dtick === 'string') {
      if (tick0len > 10 || tick0str.substr(5) !== '01-01') tickround = 'd'
      else tickround = (+dtick.substr(1) % 12 === 0) ? 'y' : 'm'
    } else if ((dtick >= ONEDAY && tick0len <= 10) || dtick >= ONEDAY * 15) tickround = 'd'
    else if ((dtick >= ONEMIN && tick0len <= 16) || dtick >= ONEHOUR) tickround = 'M'
    else if ((dtick >= ONESEC && tick0len <= 19) || dtick >= ONEMIN) tickround = 'S'
    else {
      const tick1len = msToDate(tick0 + dtick).replace(/^-/, '').length
      tickround = max(tick0len, tick1len) - 20
      if (tickround < 0) tickround = 4
    }
    return { tickround, tickexponent: 0 }
  }
  // linear; log with a numeric or `L<f>` dtick, rounded in data units (plotly `ax.range.map(ax.r2d)`)
  const d = typeof dtick === 'string' ? Number(dtick.slice(1)) : dtick
  const rng = type === 'log' ? range.map(fromLog) : range
  const tickround = 2 - floor(log10p(d) + 0.01)
  const maxend = max(abs(rng[0]), abs(rng[1]))
  const rangeexp = floor(log10p(maxend) + 0.01)
  let tickexponent = 0
  if (abs(rangeexp) > minexponent) {
    tickexponent = isSIFormat(exponentformat) && !beyondSI(rangeexp)
      ? 3 * round((rangeexp - 1) / 3)
      : rangeexp
  }
  return { tickround, tickexponent }
}

/**
 * Float-drift-resistant `x + delta`. plotly: src/lib/increment.ts (verbatim), kept so tick values
 * are bit-identical to plotly's, not merely close.
 */
function increment(x: number, delta: number): number {
  if (!delta) return x
  const scale = 1 / abs(delta)
  let newX = scale > 1 ? (scale * x + scale * delta) / scale : x + delta
  const lenX1 = String(newX).length
  if (lenX1 > 16) {
    const lenDt = String(delta).length
    const lenX0 = String(x).length
    if (lenX1 >= lenX0 + lenDt) {
      const s = newX.toPrecision(12)
      if (s.indexOf('e+') === -1) newX = +s
    }
  }
  return newX
}

const THREEDAYS = 3 * ONEDAY
/**
 * Shift by whole months, keeping month-ends on month-ends (1/31 → 2/29 → 3/31) via plotly's
 * shift-3-days-then-set-month trick. plotly: src/lib/dates.ts#incrementMonth (:514), gregorian.
 * (d3-time's `utcMonth.offset` is plain `setUTCMonth`: 1/31 + 1 month → 3/2.)
 */
function incrementMonth(ms: number, dMonth: number): number {
  const timeMs = mod(ms, ONEDAY)
  ms = round(ms - timeMs)
  const y = new Date(ms + THREEDAYS)
  return y.setUTCMonth(y.getUTCMonth() + dMonth) + timeMs - THREEDAYS
}

function monthsOf(dtick: string): number {
  return Number(dtick.substr(1))
}

/** Step one tick. plotly: axes.ts#tickIncrement (:1577). */
export function tickIncrement(x: number, dtick: number | string, axrev: boolean): number {
  const sign = axrev ? -1 : 1
  if (typeof dtick === 'number') return increment(x, sign * dtick)
  const tType = dtick.charAt(0)
  const dtSigned = sign * Number(dtick.slice(1))
  if (tType === 'M') return incrementMonth(x, dtSigned)
  // log, `L<f>`: the next multiple in data units
  if (tType === 'L') return log(pow(10, x) + dtSigned) / LN10
  // log, `D1` / `D2`: the next digit's log10 (the table's are only close enough to round)
  const tickset = dtick === 'D2' ? roundLog2 : roundLog1
  const x2 = x + sign * 0.01
  const frac = roundUp(mod(x2, 1), tickset, axrev)
  return floor(x2) + log(d3Round(pow(10, frac), 1)) / LN10
}

/** plotly: axes.ts#expandRange (:84) — pad by 1e-4 of the span so edge ticks survive rounding. */
export function expandRange([r0, r1]: [number, number]): [number, number] {
  const delta = (r1 - r0) * 0.0001
  return [r0 - delta, r1 + delta]
}

/**
 * First tick at or inside `r0` (the expanded range start, in axis direction).
 * plotly: axes.ts#tickFirst (:1608-1655): numeric, log (`'L<f>'`, `'D1'` / `'D2'`), and `'M<n>'` (which walks
 * from tick0 in growing month jumps until two steps straddle `r0`).
 */
export function tickFirst(r0: number, dtick: number | string, tick0: number, axrev: boolean): number {
  const sRound = axrev ? floor : ceil
  if (typeof dtick === 'number') return sRound((r0 - tick0) / dtick) * dtick + tick0
  const tType = dtick.charAt(0)
  // log: `L<f>` (`tick0` in data units), `D1` / `D2`
  if (tType === 'L') {
    const dtNum = Number(dtick.slice(1))
    return log(sRound((pow(10, r0) - tick0) / dtNum) * dtNum + tick0) / LN10
  }
  if (tType === 'D') {
    const frac = roundUp(mod(r0, 1), dtick === 'D2' ? roundLog2 : roundLog1, axrev)
    return floor(r0) + log(d3Round(pow(10, frac), 1)) / LN10
  }
  const dtNum = monthsOf(dtick)
  let t0 = tick0
  for (let cnt = 0; cnt < 10; cnt++) {
    const t1 = tickIncrement(t0, dtick, axrev)
    if ((t1 - r0) * (t0 - r0) <= 0) return axrev ? min(t0, t1) : max(t0, t1)
    const mult = (r0 - (t0 + t1) / 2) / (t1 - t0)
    const newDTick = 'M' + (abs(round(mult)) || 1) * dtNum
    t0 = tickIncrement(t0, newDTick, mult < 0 ? !axrev : axrev)
  }
  throw new Error('pltly/svg: tickFirst did not converge')
}

// ---------------------------------------------------------------------------
// Label formatting

/** plotly: src/lib/index.ts#adjustFormat (:15) — auto-`~` so e.g. `.1f`-less formats trim zeros. */
function adjustFormat(formatStr: string): string {
  if (!formatStr || /^\d[.]\df/.test(formatStr) || /[.]\d%/.test(formatStr)) return formatStr
  if (formatStr === '0.f') return '~f'
  if (/^\d%/.test(formatStr)) return '~%'
  if (/^\ds/.test(formatStr)) return '~s'
  if (!(/^[~,.0$]/.test(formatStr)) && /[&fps]/.test(formatStr)) return '~' + formatStr
  return formatStr
}

/** plotly: src/lib/index.ts#numberFormat — d3-format after `adjustFormat`; a format d3 rejects (as `adjustFormat` makes
 *  any with a sign: `+.1f` → `~+.1f`) shows the number as is (`noFormat`). */
function numberFormat(format: string): (n: number) => string {
  try {
    return d3Format(adjustFormat(format))
  } catch {
    return String
  }
}

const numFormatCache = new Map<string, (n: number) => string>()
/** d3-format, with plotly's `adjustFormat` + `−` (U+2212) minus (axes.ts#numFormat :2090). */
function d3NumFormat(tickformat: string): (n: number) => string {
  let f = numFormatCache.get(tickformat)
  if (!f) {
    const fmt = numberFormat(tickformat)
    f = (n: number) => fmt(n).replace(/-/g, MINUS_SIGN)
    numFormatCache.set(tickformat, f)
  }
  return f
}

/** plotly: src/lib/index.ts#numSeparate (:1018), default `'.,'` separators. */
function numSeparate(value: string, separatethousands: boolean): string {
  const thousandsRe = /(\d+)(\d{3})/
  const x = value.split('.')
  let x1 = x[0]
  const x2 = x.length > 1 ? SEPARATORS.charAt(0) + x[1] : ''
  if (x.length > 1 || x1.length > 4 || separatethousands) {
    while (thousandsRe.test(x1)) x1 = x1.replace(thousandsRe, '$1' + SEPARATORS.charAt(1) + '$2')
  }
  return x1 + x2
}

interface NumFormatOpts {
  /** plotly's `hover` rounding path (rounding and exponent from the value itself), which array-mode ticks without
   *  `ticktext`, and log axes' labels, also take. */
  extraPrecision?: boolean
  /** A hover label proper: prefers `hoverformat`. */
  hover?: boolean
  hoverformat?: string
  /** plotly `hideexp: 'hide'`: the mantissa without its exponent suffix. */
  hideExp?: boolean
}

/**
 * Default (no `tickformat`) numeric label. plotly: axes.ts#numFormat (:2067-2165), minus `'power'`
 * exponentformat and `showexponent` variants (all exponents shown, plotly's default).
 */
function numFormat(v: number, ax: Resolved, { extraPrecision = false, hover = false, hoverformat, hideExp = false }: NumFormatOpts = {}): string {
  const tickformat = (hover && hoverformat) || ax.tickformat
  if (tickformat) return d3NumFormat(tickformat)(v)
  let isNeg = v < 0
  let tickRound = ax.tickround as number
  let exponent = ax.tickexponent
  const exponentFormat = ax.exponentformat
  if (extraPrecision) {
    const ah = autoTickRound('linear', abs(v) || 1, 0, [0, v || 1], exponentFormat, ax.minexponent)
    tickRound = (Number(ah.tickround) || 0) + 4
    exponent = ah.tickexponent
  }
  const e = pow(10, -tickRound) / 2
  if (exponentFormat === 'none') exponent = 0
  let x = abs(v)
  let s: string
  if (x < e) {
    s = '0'
    isNeg = false
  } else {
    x += e
    if (exponent) {
      x *= pow(10, -exponent)
      tickRound += exponent
    }
    if (tickRound === 0) s = String(floor(x))
    else if (tickRound < 0) {
      s = String(round(x))
      s = s.substr(0, s.length + tickRound)
      for (let i = tickRound; i < 0; i++) s += '0'
    } else {
      s = String(x)
      const dp = s.indexOf('.') + 1
      if (dp) s = s.substr(0, dp + tickRound).replace(/\.?0+$/, '')
    }
    s = numSeparate(s, ax.separatethousands)
  }
  if (exponent && !hideExp) {
    const ef = isSIFormat(exponentFormat) && beyondSI(exponent) ? 'power' : exponentFormat
    const signed = exponent < 0 ? MINUS_SIGN + -exponent : ef === 'power' ? String(exponent) : '+' + exponent
    if (ef === 'e' || ef === 'E') s += ef + signed
    else if (ef === 'power') s += `×10<sup>${signed}</sup>`
    else if (ef === 'B' && exponent === 9) s += 'B'
    else if (isSIFormat(ef)) s += SIPREFIXES[exponent / 3 + 5]
  }
  return isNeg ? MINUS_SIGN + s : s
}

const templateFormatCache = new Map<string, (n: number) => string>()
/**
 * d3-format as templates apply it (`%{y:,.0f}`): plotly `lib#numberFormat` — `adjustFormat`, and the
 * minus sign is d3's own: U+2212 in d3-format 3 (the fork, and here), a hyphen in 1.4 (stock 2.x).
 */
export function templateNumberFormat(format: string): (n: number) => string {
  let f = templateFormatCache.get(format)
  if (!f) {
    f = numberFormat(format)
    templateFormatCache.set(format, f)
  }
  return f
}

/** A d3-time-format string (plus plotly's `%<n>f` / `%h`) applied to timezone-naive ms, as
 *  `hovertemplate`'s `%{x|%b %Y}` does (plotly `lib/dates.ts#formatDate` with a format). */
export function formatDateWith(ms: number, fmt: string): string {
  return modDateFormat(fmt, ms)
}

const timeFormatCache = new Map<string, (d: Date) => string>()
function d3TimeFormat(fmt: string): (d: Date) => string {
  let f = timeFormatCache.get(fmt)
  if (!f) {
    f = utcFormat(fmt)
    timeFormatCache.set(fmt, f)
  }
  return f
}

const quarterToHalfYear: Record<string, string> = { 1: '1', 2: '1', 3: '2', 4: '2' }

/**
 * d3-time-format `utcFormat`, plus plotly's `%<n>f` (fractional seconds) and `%h` (half-year)
 * extensions. plotly: src/lib/dates.ts#modDateFormat (:386).
 */
function modDateFormat(fmt: string, x: number): string {
  fmt = fmt.replace(/%\d?f/g, match => {
    const digits = min(+match.charAt(1) || 6, 6)
    return ((x / 1000 % 1) + 2).toFixed(digits).substr(2).replace(/0+$/, '') || '0'
  })
  const d = new Date(floor(x + 0.05))
  fmt = fmt.replace(/%h/g, () => quarterToHalfYear[d3TimeFormat('%q')(d)])
  return d3TimeFormat(fmt)(d)
}

const MAXSECONDS = [59, 59.9, 59.99, 59.999, 59.9999]
/** plotly: src/lib/dates.ts#formatTime (:418) */
function formatTime(x: number, tr: TickRound): string {
  const timePart = mod(x + 0.05, ONEDAY)
  let timeStr = lpad(floor(timePart / ONEHOUR), 2) + ':' + lpad(mod(floor(timePart / ONEMIN), 60), 2)
  if (tr !== 'M') {
    const digits = typeof tr === 'number' ? tr : 0
    const sec = min(mod(x / ONESEC, 60), MAXSECONDS[digits])
    let secStr = (100 + sec).toFixed(digits).substr(1)
    if (digits > 0) secStr = secStr.replace(/0+$/, '').replace(/[\.]$/, '')
    timeStr += ':' + secStr
  }
  return timeStr
}

/** plotly: src/lib/dates.ts#formatDate (:471) — `head\ntail` split marks the de-dupable part. */
function formatDateRaw(x: number, fmt: string | undefined, tr: TickRound): string {
  if (!fmt) {
    if (tr === 'y') fmt = EXTRA_FORMAT.year
    else if (tr === 'm') fmt = EXTRA_FORMAT.month
    else if (tr === 'd') fmt = EXTRA_FORMAT.dayMonth + '\n' + EXTRA_FORMAT.year
    else return formatTime(x, tr) + '\n' + modDateFormat(EXTRA_FORMAT.dayMonthYear, x)
  }
  return modDateFormat(fmt, x)
}

/**
 * Date tick label, including the "show the head part only when it changes" logic.
 * plotly: axes.ts#formatDate (:1809-1878) + the `_prevDateHead` bookkeeping in `calcTicks`
 * (:1202-1262), bottom-side/outside labels only.
 */
function formatDateTick(x: number, ax: Resolved, extraPrecision: boolean, state: { prevHead: string } | null, hoverformat?: string): string {
  let tr = ax.tickround
  const fmt = (!state && hoverformat) || ax.tickformat
  extraPrecision = !fmt && extraPrecision
  if (extraPrecision) {
    if (typeof tr === 'number') tr = 4
    else tr = ({ y: 'm', m: 'd', d: 'M', M: 'S', S: 4 } as Record<string, TickRound>)[tr as string]
  }
  let dateStr = formatDateRaw(x, fmt, tr)
  let headStr: string | undefined
  const splitIndex = dateStr.indexOf('\n')
  if (splitIndex !== -1) {
    headStr = dateStr.substr(splitIndex + 1)
    dateStr = dateStr.substr(0, splitIndex)
  }
  if (extraPrecision) {
    if (headStr !== undefined && (dateStr === '00:00:00' || dateStr === '00:00')) {
      dateStr = headStr
      headStr = ''
    } else if (dateStr.length === 8) {
      dateStr = dateStr.replace(/:00$/, '')
    }
  }
  if (headStr) {
    if (!state) {
      // hover (`state === null`): all on one line, head first, except "Jan 1, 2000"-style days
      if (tr === 'd') dateStr += ', ' + headStr
      else dateStr = headStr + (dateStr ? ', ' + dateStr : '')
    } else if (state.prevHead !== headStr) {
      state.prevHead = headStr
      dateStr += '<br>' + headStr
    }
  }
  return dateStr
}

/** plotly: axes.ts#formatCategory — the category at the rounded index, `''` off the list. */
function formatCategory(x: number, ax: Resolved): string {
  const c = (ax.categories ?? [])[round(x)]
  return c === undefined ? '' : String(c)
}

/**
 * `tickprefix` / `ticksuffix` around a label (plotly axes.ts#tickText): on hover unless `'none'`; on ticks for
 * `'all'`, or the first / last tick. Never on `ticktext`, nor on array-mode ticks (plotly passes `noSuffixPrefix`).
 */
function withAffixes(text: string, ax: Resolved, at: 'hover' | { first: boolean, last: boolean }): string {
  const hidden = (show: ShowAffix | undefined) =>
    at === 'hover' ? show === 'none' : show !== 'all' && !(show === 'first' && at.first) && !(show === 'last' && at.last)
  if (ax.tickprefix && !hidden(ax.showtickprefix)) text = ax.tickprefix + text
  if (ax.ticksuffix && !hidden(ax.showticksuffix)) text += ax.ticksuffix
  return text
}

/** A linear axis's label. plotly: axes.ts#formatLinear — with `showexponent: 'all'`, zero gets no exponent. */
function formatLinear(x: number, ax: Resolved, extraPrecision: boolean): string {
  return numFormat(x, ax, { extraPrecision, hideExp: abs(x / Number(ax.dtick)) < 1e-6 })
}

/**
 * A log axis's label for `x` (log10 units), with its size and shift (`size`: the tick font size). plotly:
 * axes.ts#formatLog, `minorloglabels: 'small digits'`. Powers of 10 (and numeric dticks' ticks) are numbers,
 * `<n>e±<p>` with `exponentformat: 'e'` past 10³, or `10<sup>p</sup>` at 1¼ size with `'power'`; with `'L<f>'`
 * ticks, `tickformat`, or extra precision (hover, array ticks), every label is the number; the digits between
 * powers are ¾-size digits.
 */
function formatLog(x: number, ax: Resolved, size: number, { extraPrecision = false, hover = false, hoverformat }: NumFormatOpts = {}): { text: string } & TickStyle {
  const out = { text: '', size, dx: 0, dy: 0 }
  let dtick = ax.dtick
  let dt0 = typeof dtick === 'string' ? dtick.charAt(0) : ''
  if (extraPrecision && dt0 !== 'L') {
    dtick = 'L3'
    dt0 = 'L'
  }
  if (ax.tickformat || dt0 === 'L') {
    out.text = numFormat(fromLog(x), ax, { extraPrecision, hover, hoverformat })
  } else if (typeof dtick === 'number' || (dt0 === 'D' && mod(x + 0.01, 1) < 0.1)) {
    const [mantissa, exp] = fromLog(x).toExponential(0).split('e')
    const p = +exp
    const absP = abs(p)
    const ef = ax.exponentformat
    if (ef === 'power' || (isSIFormat(ef) && beyondSI(p))) {
      // (the fork's: stock 2.x writes `10<sup>p</sup>` from `round(x)`, the same at powers of 10)
      out.text = mantissa
      if (absP > 0) out.text += 'x10'
      if (out.text === '1x10') out.text = '10'
      if (p !== 0 && p !== 1) out.text += `<sup>${p > 0 ? '' : MINUS_SIGN}${absP}</sup>`
      out.size *= 1.25
    } else if ((ef === 'e' || ef === 'E') && absP > 2) {
      out.text = mantissa + ef + (p > 0 ? '+' : MINUS_SIGN) + absP
    } else {
      // plotly's `'fakehover'`: rounded as a hover label is
      out.text = numFormat(fromLog(x), ax, { extraPrecision: true })
      if (dtick === 'D1' && ax.letter === 'y') out.dy -= out.size / 6
    }
  } else {
    out.text = String(round(fromLog(mod(x, 1))))
    out.size *= 0.75
  }
  // with every digit labeled, the powers of 10 move aside, so they don't run into the 9s before them
  if (ax.dtick === 'D1') {
    const c = out.text.charAt(0)
    if (c === '0' || c === '1') {
      if (ax.letter === 'y') {
        out.dx -= out.size / 4
      } else {
        out.dy += out.size / 2
        out.dx += (ax.range[1] > ax.range[0] ? 1 : -1) * out.size * (x < 0 ? 0.5 : 0.25)
      }
    }
  }
  return out
}

function tickLabel(x: number, ax: Resolved, extraPrecision: boolean, state: { prevHead: string }): string {
  if (ax.type === 'category') return formatCategory(x, ax)
  if (ax.type === 'date') return formatDateTick(x, ax, extraPrecision, state)
  return formatLinear(x, ax, extraPrecision)
}

/**
 * Hover label text for linear value `v` (ms on date axes, log10 units on log axes): the tick formatter with
 * `hover = true` (extra precision, one-line dates, `hoverformat` over `tickformat`). plotly: axes.ts#hoverLabelText
 * → `tickText(ax, v, 'hover')` → `formatDate` / `formatLog` / `formatLinear` → `numFormat` (hover branch). In array
 * tick mode, a value within 1/10000 of the range from a `tickval` shows its `ticktext`.
 */
/** plotly `LOG_CLIP`: where a log axis puts what isn't positive (`c2l(v, true)`), in range lengths below its middle. */
const LOG_CLIP = 10

/** plotly `c2l(v, true)`: on a log axis, the log10 of a data value, and what isn't positive `LOG_CLIP` range lengths
 *  below the range's middle (fills and bars from zero run off the plot); on others, the value. */
export function clipC2l(type: AxisType, range: readonly [number, number], v: number): number {
  if (type !== 'log') return v
  const [r0, r1] = range
  return v > 0 ? log(v) / LN10 : 0.5 * (r0 + r1 - 2 * LOG_CLIP * abs(r0 - r1))
}

/** plotly `hoverLabelText` of a data value (`c2l`): on a log axis, its log10, and what isn't positive `0` or negated
 *  (`logOffScale`); on others, `hoverLabelText`. */
export function dataHoverLabelText(ax: TickState, v: number, hoverformat?: string): string {
  if (ax.type !== 'log') return hoverLabelText(ax, v, hoverformat)
  if (v > 0) return hoverLabelText(ax, log(v) / LN10, hoverformat)
  return v === 0 ? '0' : MINUS_SIGN + hoverLabelText(ax, log(-v) / LN10, hoverformat)
}

export function hoverLabelText(ax: TickState, v: number, hoverformat?: string): string {
  if (ax.tickmode === 'array' && ax.ticktext && ax.tickvals) {
    const minDiff = abs(ax.range[1] - ax.range[0]) / 10000
    const i = ax.ticktext.findIndex((_, k) => abs(v - ax.tickvals![k]) < minDiff)
    if (i >= 0) return String(ax.ticktext[i])
  }
  const hover = { extraPrecision: true, hover: true, hoverformat }
  const text = ax.type === 'category'
    ? formatCategory(v, ax)
    : ax.type === 'date'
      ? formatDateTick(v, ax, true, null, hoverformat)
      : ax.type === 'log' ? formatLog(v, ax, 0, hover).text : numFormat(v, ax, hover)
  return withAffixes(text, ax, 'hover')
}

// ---------------------------------------------------------------------------
// Entry point

function resolveRange(cfg: TickAxisConfig, type: AxisType): [number, number] {
  if (cfg.range) return [toLinear(cfg.range[0], type, cfg.categories), toLinear(cfg.range[1], type, cfg.categories)]
  if (cfg.extent) {
    const extent: [number, number] = [toLinear(cfg.extent[0], type, cfg.categories, true), toLinear(cfg.extent[1], type, cfg.categories, true)]
    if (extent.some(isNaN)) throw new Error(`pltly/svg: a log axis's extent must be positive (${JSON.stringify(cfg.extent)})`)
    const rangemode = type === 'linear' ? cfg.rangemode : 'normal'
    return autoRange(extent, cfg.length, cfg.padded ?? true, rangemode)
  }
  throw new Error('pltly/svg: axis needs `range` or `extent`')
}

/**
 * Explicit `dtick` validation/defaults. plotly: src/plots/cartesian/clean_ticks.ts#dtick/#tick0 —
 * invalid → default (`1`, or one day for dates); date tick0 defaults to 2000-01-01, or the Sunday
 * after it when dtick is a whole number of weeks.
 */
function cleanDtick(dtick: number | string | undefined, type: AxisType): number | string {
  const dflt = type === 'date' ? ONEDAY : 1
  // (category axes: numeric dticks, in categories, as on linear axes)
  if (!dtick) return dflt
  if (typeof dtick === 'number' || /^-?[\d.]+(e[+-]?\d+)?$/i.test(dtick)) {
    const n = Number(dtick)
    if (!(n > 0)) return dflt
    return type === 'date' ? max(0.1, n) : n
  }
  if (type === 'date' && /^M\d+$/.test(dtick) && monthsOf(dtick) > 0) return dtick
  if (type === 'log' && ((/^L/.test(dtick) && Number(dtick.slice(1)) > 0) || dtick === 'D1' || dtick === 'D2')) return dtick
  return dflt
}

/**
 * Compute tick values + labels for a plotly-style axis. Mirrors plotly's `prepTicks` → `calcTicks`
 * (axes.ts :665-718, :908-1275) / `arrayTicks` (:1323) for linear, log, date and category axes; with `minor`, the minor ticks' values too.
 */
export function computeTicks(cfg: TickAxisConfig): Ticks {
  return computeTicksWithState(cfg).ticks
}

/** `computeTicks`, plus the resolved `TickState` (for `hoverLabelText`). */
export function computeTicksWithState(cfg: TickAxisConfig): { ticks: Ticks, state: TickState } {
  const type = cfg.type ?? 'linear'
  const range = resolveRange(cfg, type)
  const tickmode: AxisTickMode = cfg.tickmode === 'sync' && !cfg.sync ? 'auto' : cfg.tickmode ?? (cfg.tickvals ? 'array' : cfg.dtick ? 'linear' : 'auto')
  const exponentformat = cfg.exponentformat ?? 'B'
  const minexponent = cfg.minexponent ?? 3
  const axrev = range[1] < range[0]

  // prepTicks: dtick / tick0
  let dtick: number | string
  let tick0: number
  if (tickmode === 'linear' || (tickmode === 'sync' && cfg.dtick)) {
    dtick = cleanDtick(cfg.dtick, type)
    tick0 = linearTick0(cfg.tick0, dtick, type)
  } else {
    let nt = cfg.nticks || autoNticks(cfg, type)
    // (plotly's `prepTicks` skips this for an axis with minor ticks, unless they're `'array'` too)
    if (tickmode === 'array' && !(cfg.minor && minorMode(cfg.minor) !== 'array')) nt *= 100
    const auto = autoTicks(type, abs(range[1] - range[0]) / nt, range, cfg.tickformat)
    dtick = auto.dtick
    tick0 = auto.tick0
    // plotly: axes.ts#prepTicks — "check for a forced minimum dtick"
    const force = type === 'category' ? undefined : cfg.minDtick
    if (force && force.dtick > 0 && typeof dtick === 'number' && dtick < force.dtick * 2) {
      dtick = force.dtick
      tick0 = force.tick0
    }
  }
  if (type === 'date' && typeof dtick === 'number' && dtick < 0.1) dtick = 0.1
  const ax: Resolved = {
    type,
    letter: cfg.letter ?? 'x',
    range,
    dtick,
    tick0,
    ...autoTickRound(type, dtick, tick0, range, exponentformat, minexponent),
    tickformat: cfg.tickformat,
    exponentformat,
    separatethousands: cfg.separatethousands ?? false,
    minexponent,
    tickmode,
    tickvals: tickmode === 'array' ? (cfg.tickvals ?? []).map(v => toLinear(v, type, cfg.categories, true)) : undefined,
    ticktext: tickmode === 'array' ? cfg.ticktext : undefined,
    categories: type === 'category' ? (cfg.categories ?? []) : undefined,
    tickprefix: cfg.tickprefix,
    ticksuffix: cfg.ticksuffix,
    // plotly: show_dflt.ts — one unset `show*` defaults to the other's value
    showtickprefix: cfg.showtickprefix ?? cfg.showticksuffix ?? 'all',
    showticksuffix: cfg.showticksuffix ?? cfg.showtickprefix ?? 'all',
  }
  const state = { prevHead: '' }
  const fontSize = cfg.tickfontSize ?? 12
  const isLog = type === 'log'

  if (tickmode === 'array') {
    const [e0, e1] = expandRange(range)
    const tickMin = min(e0, e1)
    const tickMax = max(e0, e1)
    const tickvals = cfg.tickvals ?? []
    const ticktext = cfg.ticktext ?? []
    const values: number[] = []
    const labels: string[] = []
    // plotly `arrayTicks`: log labels format with an `'L<f>'` dtick (no `D1` shifts), and extra precision
    if (isLog && !(typeof ax.dtick === 'string' && ax.dtick.charAt(0) === 'L')) ax.dtick = 'L' + pow(10, floor(min(range[0], range[1])) - 1)
    tickvals.forEach((tv, i) => {
      const v = toLinear(tv, type, cfg.categories, true)
      if (v > tickMin && v < tickMax) {
        values.push(v)
        labels.push(i < ticktext.length ? String(ticktext[i]) : isLog ? formatLog(v, ax, fontSize, { extraPrecision: true }).text : tickLabel(v, ax, true, state))
      }
    })
    const styles = isLog ? values.map(() => ({ size: fontSize, dx: 0, dy: 0 })) : undefined
    // (no major ticks to fit the minor ones to, nor to make way for)
    const minor = cfg.minor && minorTickValues(cfg, cfg.minor, type, range, { dtick: ax.dtick, tick0 })
    return { ticks: { values, labels, range, dtick: null, ...styles && { styles }, ...minor && { minor } }, state: ax }
  }

  if (cfg.sync && tickmode === 'sync') return { ticks: labelled(cfg.sync.values, cfg.sync.minor), state: ax }

  const [startTick, endTickIn] = expandRange(range)
  let endTick = endTickIn
  let x0 = tickFirst(startTick, dtick, tick0, axrev)
  if (type === 'category') {
    // plotly: axes.ts#tickFirst / #calcTicks — no ticks outside the category list
    const nCat = ax.categories!.length
    x0 = min(max(x0, 0), nCat - 1)
    endTick = axrev ? max(-0.5, endTick) : min(nCat - 0.5, endTick)
  }
  const values: number[] = []
  const visible = (x0 < startTick) === axrev
  if (visible) {
    const maxTicks = max(1000, cfg.length)
    let prevX: number | null = null
    for (let x = x0; axrev ? x >= endTick : x <= endTick; x = tickIncrement(x, dtick, axrev)) {
      if (values.length > maxTicks || x === prevX) break
      prevX = x
      values.push(x)
    }
  }
  let minor: number[] | undefined
  if (cfg.minor) {
    // (plotly's major pass quits when no tick is in range, before the minor one)
    minor = visible ? minorTickValues(cfg, cfg.minor, type, range, { dtick, tick0, tmin: x0 }) : []
    if (minorMode(cfg.minor) === 'array') {
      // plotly `arrayTicks` sets the axis's `'L<f>'` dtick, which the major labels then format with
      if (visible && isLog && !(typeof dtick === 'string' && dtick.charAt(0) === 'L')) ax.dtick = 'L' + pow(10, floor(min(range[0], range[1])) - 1)
    } else {
      // none where there's a major tick (plotly adds `10e6` to drop digits that differ)
      minor = minor.filter(v => !values.some(u => 10e6 + u === 10e6 + v))
    }
  }
  return { ticks: labelled(values, minor), state: ax }

  function labelled(values: number[], minor: number[] | undefined): Ticks {
    const at = (i: number) => ({ first: i === 0, last: i === values.length - 1 })
    if (isLog) {
      // plotly `calcTicks`' `simpleLabel`: the digits between powers of 10 get no prefix / suffix
      const isDLog = typeof dtick === 'string' && dtick.charAt(0) === 'D'
      const texts = values.map(v => formatLog(v, ax, fontSize))
      const labels = texts.map(({ text }, i) => isDLog && values[i] !== (values[i] | 0) ? text : withAffixes(text, ax, at(i)))
      const styles = texts.map(({ size, dx, dy }) => ({ size, dx, dy }))
      return { values, labels, range, dtick, styles, ...minor && { minor } }
    }
    const labels = values.map((v, i) => withAffixes(tickLabel(v, ax, false, state), ax, at(i)))
    return { values, labels, range, dtick, ...minor && { minor } }
  }
}

/** A nice step: 1, 2, 2.5 or 5 × 10ⁿ. */
const NICE = [1, 2, 2.5, 5]

/**
 * `syncround`: the range an overlaying axis stretches its own (`own`, autoranged) to, so that the values at its main
 * axis's ticks are round: multiples of a step of 1, 2, 2.5 or 5 × 10ⁿ, the smallest that fits `own` in. When both
 * ranges hold 0, and it's one of the main axis's ticks, the two zeros line up; otherwise the data sits as near the
 * middle as the steps allow. `null` when the main axis's ticks aren't evenly spaced (fewer than two, or a string
 * `dtick`).
 */
export function syncRoundRange(main: Pick<Ticks, 'values' | 'dtick' | 'range'>, own: [number, number]): { range: [number, number], step: number } | null {
  const { values, dtick, range: [r0, r1] } = main
  if (typeof dtick !== 'number' || !(dtick > 0) || values.length < 2 || r0 === r1) return null
  const flip = r1 < r0
  // In tick-index units: ticks at integers, the main axis's range is [u0, u1]
  const T0 = values[0]
  const [u0, u1] = [(r0 - T0) / dtick, (r1 - T0) / dtick].map(u => flip ? -u : u)
  const [A0, A1] = own[0] <= own[1] ? own : [own[1], own[0]]
  const uZero = -T0 / dtick * (flip ? -1 : 1)
  // (a zero at the main axis's end only takes data on that side of it)
  const zeroTick = abs(uZero - round(uZero)) < 1e-9 && u0 <= uZero && uZero <= u1 && A0 <= 0 && 0 <= A1 && (u0 < uZero || A0 === 0) && (uZero < u1 || A1 === 0)
  const ofs = (s: number): number | null => {
    // Values s * (u + m), m an integer: need s * (u0 + m) <= A0 and s * (u1 + m) >= A1
    const lo = ceil(A1 / s - u1 - 1e-9)
    const hi = floor(A0 / s - u0 + 1e-9)
    if (zeroTick) {
      const m = -round(uZero)
      return lo <= m && m <= hi ? m : null
    }
    if (lo > hi) return null
    return min(max(round((A0 + A1) / 2 / s - (u0 + u1) / 2), lo), hi)
  }
  const span = A1 - A0
  let exp = floor(log10(span > 0 ? span / (u1 - u0) : max(abs(A0), 1)))
  for (let tries = 0; tries < 40; tries++, exp++) {
    for (const n of NICE) {
      const s = n * pow(10, exp)
      const m = ofs(s)
      if (m === null) continue
      // (not reversed, even along a reversed main axis)
      return { range: [s * (u0 + m), s * (u1 + m)], step: s }
    }
  }
  return null
}

/** plotly: axes.ts#prepTicks — the auto tick count: about one per 80px (x) or 40px (y), 5 to 10; category axes,
 *  one label per `bigFont(tickfont.size)` px. */
function autoNticks(cfg: TickAxisConfig, type: AxisType): number {
  if (type === 'category') return cfg.length / round(1.2 * (cfg.tickfontSize || 12))
  const minPx = (cfg.letter ?? 'x') === 'y' ? 40 : 80
  return min(max(cfg.length / minPx, 4), 9) + 1
}

/** plotly: clean_ticks.ts#tick0 — a `'linear'` tick mode's `tick0`: default 0, and on date axes 2000-01-01 (the
 *  Sunday after, with weekly `dtick`s). */
function linearTick0(tick0: AxisValue | undefined, dtick: number | string, type: AxisType): number {
  if (tick0 !== undefined) return toLinear(tick0, type)
  if (type === 'date') return typeof dtick === 'number' && dtick % ONEWEEK === 0 ? DATE_TICK0_SUNDAY : DATE_TICK0
  return 0
}

/** plotly: tick_value_defaults.ts — `minor.tickmode`; `'array'` without `tickvals` is `'auto'`. */
function minorMode(m: MinorTickConfig): TickMode {
  const mode = m.tickmode ?? (m.tickvals ? 'array' : m.dtick ? 'linear' : 'auto')
  return mode === 'array' && !m.tickvals ? 'auto' : mode
}

/**
 * Minor tick values, before dropping those at major ticks. plotly: axes.ts#calcTicks' minor pass, with
 * `prepMinorTicks` and `arrayTicks`. `'auto'` aims for `nticks` (default 5) in one major interval (the range's first
 * fifth, under `'array'` major ticks), then fits the dtick to the major one's (`fitMinorDtick`); its `tick0` is the
 * major ticks'.
 */
function minorTickValues(
  cfg: TickAxisConfig,
  m: MinorTickConfig,
  type: AxisType,
  range: [number, number],
  major: { dtick: number | string, tick0: number, tmin?: number },
): number[] {
  const [startTick, endTick] = expandRange(range)
  const mode = minorMode(m)
  if (mode === 'array') {
    const lo = min(startTick, endTick)
    const hi = max(startTick, endTick)
    return (m.tickvals ?? []).map(v => toLinear(v, type, cfg.categories, true)).filter(v => v > lo && v < hi)
  }
  let dtick: number | string
  let tick0: number
  if (mode === 'linear') {
    dtick = cleanDtick(m.dtick, type)
    tick0 = dtick === 'D1' || dtick === 'D2' ? major.tick0 : linearTick0(m.tick0, dtick, type)
  } else {
    const { tmin } = major
    const mockRange: [number, number] = tmin !== undefined
      ? [tmin, tickIncrement(tmin, major.dtick, true) * 0.99 + tmin * 0.01]
      : [range[0], 0.8 * range[0] + 0.2 * range[1]]
    const nt = (m.nticks ?? 5) || autoNticks(cfg, type)
    dtick = autoTicks(type, abs(mockRange[1] - mockRange[0]) / nt, mockRange, cfg.tickformat, true).dtick
    const force = type === 'category' ? undefined : cfg.minDtick
    if (force && force.dtick > 0 && typeof dtick === 'number' && dtick < force.dtick * 2) dtick = force.dtick
    if (type === 'date' && typeof dtick === 'number' && dtick < 0.1) dtick = 0.1
    if (tmin !== undefined) dtick = fitMinorDtick(major.dtick, dtick, !!m.nticks)
    tick0 = major.tick0
  }
  const axrev = range[1] < range[0]
  let x0 = tickFirst(startTick, dtick, tick0, axrev)
  if (type === 'category') x0 = min(max(x0, 0), (cfg.categories ?? []).length - 1)
  const values: number[] = []
  // (plotly caps the major ticks' count, but not these)
  const maxTicks = max(1000, cfg.length)
  let prevX: number | null = null
  for (let x = x0; axrev ? x >= endTick : x <= endTick; x = tickIncrement(x, dtick, axrev)) {
    if (values.length > maxTicks || x === prevX) break
    prevX = x
    values.push(x)
  }
  return values
}

const isMultiple = (bigger: number, smaller: number) => abs((bigger / smaller + 0.5) % 1 - 0.5) < 0.001
const isClose = (a: number, b: number) => abs(a / b - 1) < 0.001

/**
 * An auto minor dtick, fitted to the major one. plotly: axes.ts#prepMinorTicks — numbers that don't divide the major
 * dtick fall back to it (or half of it, for 2.5×); weeks get days; months under months (quarters under years); digits
 * (`'D1'`) under log axes' powers of 10, and no `'D2'` under steps of more than one.
 */
function fitMinorDtick(major: number | string, minor: number | string, nticksGiven: boolean): number | string {
  const majorNum = typeof major === 'number' ? major : Number(major.slice(1))
  const minorNum = typeof minor === 'number' ? minor : Number(minor.slice(1))
  if (typeof major === 'number' && typeof minor === 'number') {
    if (!isMultiple(majorNum, minorNum)) {
      if (majorNum === 2 * ONEWEEK && minorNum === 3 * ONEDAY) return ONEWEEK
      // every day of the week
      if (majorNum === ONEWEEK && !nticksGiven) return ONEDAY
      if (isClose(majorNum / minorNum, 2.5)) return majorNum / 2
      return majorNum
    }
    return majorNum === 2 * ONEWEEK && minorNum === 2 * ONEDAY ? ONEWEEK : minor
  }
  if (typeof major === 'string' && major.charAt(0) === 'M') {
    if (typeof minor === 'number') return 'M1'
    if (!isMultiple(majorNum, minorNum)) return major
    return majorNum >= 12 && minorNum === 2 ? 'M3' : minor
  }
  if (typeof minor === 'string' && minor.charAt(0) === 'L') {
    if (typeof major === 'string' && major.charAt(0) === 'L') {
      // (plotly halves the string `ax.dtick`, getting `NaN`)
      return isMultiple(majorNum, minorNum) ? minor : isClose(majorNum / minorNum, 2.5) ? `L${majorNum / 2}` : major
    }
    return 'D1'
  }
  return minor === 'D2' && typeof major === 'number' && major > 1 ? 1 : minor
}
