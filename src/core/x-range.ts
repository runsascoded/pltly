/**
 * A controlled x range (`xRange` / `onXRangeChange`, on both backends): what an app passes, and the range a pan, zoom
 * or double-click asks for, read from plotly's `plotly_relayout` update (or the SVG backend's, which is the same).
 */
import { dateInputToMs, dateToMs, ms2DateTime } from './dates'

const { round } = Math

/** An x range as `onXRangeChange` gives it: `Date`s on a date axis (local time, as plotly reads `Date`s), numbers on
 *  others (on a category axis, positions: 0 is the first category). */
export type XRange = [number, number] | [Date, Date]

/** An x range as `xRange` takes it: an `XRange`, or on a date axis plotly's date strings or epoch ms (read as local
 *  time, as plotly reads them). */
export type XRangeInput = readonly [number | string | Date, number | string | Date]

/** Wall-clock ms (dates as plotly reads them) → the local `Date` showing that wall clock. */
export function wallClockDate(ms: number): Date {
  const u = new Date(ms)
  const d = new Date(0)
  d.setFullYear(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate())
  d.setHours(u.getUTCHours(), u.getUTCMinutes(), u.getUTCSeconds(), u.getUTCMilliseconds())
  return d
}

/** A range end as a relayout update gives it (date strings on date axes) → `XRange`'s. */
const rangeEnd = (v: unknown): number | Date => typeof v === 'string' ? wallClockDate(dateToMs(v)) : Number(v)

/**
 * The x range a relayout update (plotly's `plotly_relayout`, or the SVG backend's) asks for: `'xaxis.range[0]'` /
 * `'xaxis.range[1]'` (a pan or zoom), `'xaxis.range'`, or `null` for `'xaxis.autorange': true`. `undefined` if it
 * leaves x alone. One end alone (plotly's axis-end drags) takes the other from `current`.
 */
export function xRangeOf(update: Readonly<Record<string, unknown>>, current?: readonly unknown[]): XRange | null | undefined {
  const whole = update['xaxis.range']
  let [a, b] = Array.isArray(whole) ? whole : [update['xaxis.range[0]'], update['xaxis.range[1]']]
  if (a === undefined && b === undefined) return update['xaxis.autorange'] === true ? null : undefined
  a ??= current?.[0]
  b ??= current?.[1]
  if (a === undefined || b === undefined) return undefined
  return [rangeEnd(a), rangeEnd(b)] as XRange
}

/** Whether `next` (or `null`, autorange) is the range `current` (an `xRange`) gives already. On a date axis (`next`'s
 *  ends are `Date`s), ends compare to the ms. */
export function sameXRange(current: XRangeInput | null | undefined, next: XRange | null): boolean {
  if (current === undefined) return false
  if (current === null || next === null) return current === next
  const date = next[0] instanceof Date
  return [0, 1].every(i => date
    ? round(dateInputToMs(current[i])) === round(dateInputToMs(next[i]))
    : Number(current[i]) === next[i])
}

/** `range`'s ends as layout input: `Date`s as plotly's date strings, which both backends read as the same wall clock. */
/** A controlled x's home: the layout's own `xaxis.range` (under `xRange`), which a double-click goes back to, as it
 *  does on an axis that isn't controlled; `null` (autorange) when it has none, or autoranges. */
export function homeXRange(layout: { xaxis?: { range?: readonly unknown[] | null, autorange?: unknown } } | null | undefined): XRangeInput | null {
  const { range, autorange } = layout?.xaxis ?? {}
  if (autorange === true || !range || range.length !== 2) return null
  const end = (v: unknown) => typeof v === 'string' || v instanceof Date || (typeof v === 'number' && isFinite(v))
  return end(range[0]) && end(range[1]) ? range as XRangeInput : null
}

/** `range` as a layout's `xaxis.range` takes it: `Date`s as plotly's date strings */
export function layoutEnds(range: XRangeInput): [number | string, number | string] {
  const end = (v: number | string | Date) => v instanceof Date ? ms2DateTime(dateInputToMs(v)) : v
  return [end(range[0]), end(range[1])]
}

/** A key for `range` that's the same for the same range, for memoizing on it (apps often pass a new array each
 *  render). `undefined` for `undefined`. */
export function xRangeKey(range: XRangeInput | null | undefined): string | undefined {
  return range === undefined ? undefined : JSON.stringify(range && layoutEnds(range))
}

/** `layout` with its x axis showing `range` (`null`: autorange), plus `extra` on the axis; `layout` as is for
 *  `undefined`. */
export function withXRange<L extends object>(layout: L, range: XRangeInput | null | undefined, extra?: object): L {
  if (range === undefined) return layout
  const xaxis = (layout as { xaxis?: object }).xaxis
  const set = range === null ? { range: undefined, autorange: true } : { range: layoutEnds(range), autorange: false }
  return { ...layout, xaxis: { ...xaxis, ...set, ...extra } }
}
