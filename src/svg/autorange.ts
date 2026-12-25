/**
 * Multi-trace autorange: plotly's "extremes" model, extracted.
 *
 * Each trace contributes `{ min, max }` lists of `{ val, pad, extrapad }` points (`findExtremes`),
 * the lists are merged per axis (`concatExtremes`), and `getAutoRange` picks the pair of extremes
 * that needs the steepest value/pixel ratio once pixel pads are applied.
 *
 * Source (tripwire rule): plotly `src/plots/cartesian/autorange.ts` — `findExtremes`,
 * `collapseMinArray`/`collapseMaxArray`/`collapseArray`, `concatExtremes`, `getAutoRange`,
 * `makePadFn`. Specialized to cartesian linear/date axes without rangebreaks, `autorangeoptions`,
 * inside tick labels, `constrain: 'domain'`, or matched axes.
 */
const { abs, max, min } = Math

/** plotly: src/constants/numerical.ts `FP_SAFE` */
const FP_SAFE = Number.MAX_VALUE * 1e-4

export interface Extreme {
  val: number
  /** Pixel padding beyond `val` (e.g. marker radius). */
  pad: number
  /** Whether this point also wants the 5%-of-length `extrapad`. */
  extrapad: boolean
  /** Internal to `getAutoRange` (a clamped end that gets no padding). */
  nopad?: boolean
}

export interface Extremes {
  min: Extreme[]
  max: Extreme[]
}

export interface FindExtremesOpts {
  /** Add plotly's 5%-of-length padding at both ends (unless an end is clamped by `tozero`). */
  padded?: boolean
  /** Include zero, tightly if possible (linear axes only, as in plotly). */
  tozero?: boolean
  /** Pixel pad per point (scalar or per-point array). */
  ppad?: number | number[]
  /** Pixel pads past the smallest / largest value, when they differ (instead of `ppad`; plotly
   *  `ppadminus` / `ppadplus`, which it swaps on y axes). */
  ppadMin?: number
  ppadMax?: number
}

export type AxisKind = 'linear' | 'log' | 'date' | 'category'

function goodNumber(v: number): boolean {
  return typeof v === 'number' && isFinite(v) && abs(v) < FP_SAFE
}

/**
 * plotly: autorange.ts#collapseArray — keep only points not superseded by another (at least as
 * extreme a value, at least as big a pad, and not trading away `extrapad`).
 */
function collapseArray(
  array: Extreme[],
  newVal: number,
  newPad: number,
  opts: { tozero: boolean, extrapad: boolean },
  atLeastAsExtreme: (a: number, b: number) => boolean,
): void {
  const { tozero, extrapad } = opts
  let includeThis = true
  for (let j = 0; j < array.length && includeThis; j++) {
    const v = array[j]
    if (atLeastAsExtreme(v.val, newVal) && v.pad >= newPad && (v.extrapad || !extrapad)) {
      includeThis = false
      break
    } else if (atLeastAsExtreme(newVal, v.val) && v.pad <= newPad && (extrapad || !v.extrapad)) {
      array.splice(j, 1)
      j--
    }
  }
  if (includeThis) {
    const clipAtZero = tozero && newVal === 0
    array.push({ val: newVal, pad: clipAtZero ? 0 : newPad, extrapad: clipAtZero ? false : extrapad })
  }
}

const lessOrEqual = (a: number, b: number) => a <= b
const greaterOrEqual = (a: number, b: number) => a >= b

export function collapseMin(array: Extreme[], val: number, pad: number, opts: { tozero: boolean, extrapad: boolean }): void {
  collapseArray(array, val, pad, opts, lessOrEqual)
}

export function collapseMax(array: Extreme[], val: number, pad: number, opts: { tozero: boolean, extrapad: boolean }): void {
  collapseArray(array, val, pad, opts, greaterOrEqual)
}

/**
 * Extremes of one trace's coordinates on one axis. plotly: autorange.ts#findExtremes (no
 * `vpad*`, log). `data` is already in linear space (ms for dates);
 * non-finite entries (plotly's `BADNUM`) are skipped.
 */
export function findExtremes(data: ArrayLike<number | undefined>, opts: FindExtremesOpts, kind: AxisKind): Extremes {
  const minArray: Extreme[] = []
  const maxArray: Extreme[] = []
  const extrapad = opts.padded ?? false
  const tozero = !!opts.tozero && kind === 'linear'
  const ppad = opts.ppad ?? 0
  const hasArrayOption = Array.isArray(ppad)
  const padAccessor = (pad: number | number[]) => Array.isArray(pad)
    ? (i: number) => max(Number(pad[i] || 0), 0)
    : (() => { const v = max(Number(pad || 0), 0); return () => v })()
  const ppadMinAt = padAccessor(opts.ppadMin ?? ppad)
  const ppadMaxAt = padAccessor(opts.ppadMax ?? ppad)

  let pts: ArrayLike<number | undefined> = data
  if (!hasArrayOption) {
    // Only the extreme data points matter when pads are uniform
    let vmin = Infinity
    let vmax = -Infinity
    for (let i = 0; i < data.length; i++) {
      const v = data[i] as number
      if (v < vmin && v > -FP_SAFE) vmin = v
      if (v > vmax && v < FP_SAFE) vmax = v
    }
    pts = [vmin, vmax]
  }
  const collapseOpts = { tozero, extrapad }
  const len = pts.length
  const addItem = (i: number) => {
    const di = pts[i]
    if (typeof di !== 'number' || !isFinite(di)) return
    let dmin = di
    let dmax = di
    if (tozero) {
      dmin = min(0, dmin)
      dmax = max(0, dmax)
    }
    if (goodNumber(dmin)) collapseMin(minArray, dmin, ppadMinAt(i), collapseOpts)
    if (goodNumber(dmax)) collapseMax(maxArray, dmax, ppadMaxAt(i), collapseOpts)
  }
  // plotly visits a few points at each end first (order affects which of two equal points survives)
  const iMax = min(6, len)
  for (let i = 0; i < iMax; i++) addItem(i)
  for (let i = len - 1; i >= iMax; i--) addItem(i)
  return { min: minArray, max: maxArray }
}

/** Merge several traces' extremes for one axis. plotly: autorange.ts#concatExtremes. */
export function concatExtremes(list: Extremes[]): Extremes {
  const minArray: Extreme[] = []
  const maxArray: Extreme[] = []
  for (const ext of list) {
    for (const d of ext.min) collapseMin(minArray, d.val, d.pad, { tozero: false, extrapad: d.extrapad })
    for (const d of ext.max) collapseMax(maxArray, d.val, d.pad, { tozero: false, extrapad: d.extrapad })
  }
  return { min: minArray, max: maxArray }
}

export type RangeMode = 'normal' | 'tozero' | 'nonnegative'

/**
 * Autorange from merged extremes. plotly: autorange.ts#getAutoRange (+ `makePadFn`: pad =
 * `pt.pad + (pt.extrapad ? 5% of length : 0)`). Returns `null` when there are no extremes (plotly
 * then keeps the axis's default range).
 */
export function getAutoRange(extremes: Extremes, length: number, rangemode: RangeMode = 'normal'): [number, number] | null {
  const minArray = extremes.min
  const maxArray = extremes.max
  if (minArray.length === 0 || maxArray.length === 0) return null
  const extrappad = 0.05 * length
  const getPad = (pt: Extreme) => pt.nopad ? 0 : pt.pad + (pt.extrapad ? extrappad : 0)

  let minmin = minArray[0].val
  let maxmax = maxArray[0].val
  for (let i = 1; i < minArray.length; i++) {
    if (minmin !== maxmax) break
    minmin = min(minmin, minArray[i].val)
  }
  for (let i = 1; i < maxArray.length; i++) {
    if (minmin !== maxmax) break
    maxmax = max(maxmax, maxArray[i].val)
  }

  const toZero = rangemode === 'tozero'
  const nonNegative = rangemode === 'nonnegative'
  // don't allow padding to reduce the data to < 10% of the length
  const minSpan = length / 10

  let mbest = 0
  let minbest: Extreme | undefined
  let maxbest: Extreme | undefined
  for (const minpt of minArray) {
    for (const maxpt of maxArray) {
      const dv = maxpt.val - minpt.val
      if (dv > 0) {
        const dp = length - getPad(minpt) - getPad(maxpt)
        if (dp > minSpan) {
          if (dv / dp > mbest) {
            minbest = minpt
            maxbest = maxpt
            mbest = dv / dp
          }
        } else if (dv / length > mbest) {
          // padding longer than the axis: at least include the unpadded values
          minbest = { val: minpt.val, pad: 0, extrapad: false, nopad: true }
          maxbest = { val: maxpt.val, pad: 0, extrapad: false, nopad: true }
          mbest = dv / length
        }
      }
    }
  }

  if (minmin === maxmax) {
    const lower = minmin - 1
    const upper = minmin + 1
    if (toZero) {
      if (minmin === 0) return [0, 1]
      const maxPad = (minmin > 0 ? maxArray : minArray).reduce((prev, pt) => max(prev, getPad(pt)), 0)
      // push a single value away from the edge by its padding, the other end clamped at 0
      // (0.5: not farther than the center)
      const rangeEnd = minmin / (1 - min(0.5, maxPad / length))
      return minmin > 0 ? [0, rangeEnd] : [rangeEnd, 0]
    }
    if (nonNegative) return [max(0, lower), max(1, upper)]
    return [lower, upper]
  }

  // (no pair: an axis with no length, e.g. margins that overran the figure; plotly would throw)
  if (!minbest || !maxbest) return [minmin, maxmax]
  let lo = minbest
  let hi = maxbest
  if (toZero) {
    if (lo.val >= 0) lo = { val: 0, pad: 0, extrapad: false, nopad: true }
    if (hi.val <= 0) hi = { val: 0, pad: 0, extrapad: false, nopad: true }
  } else if (nonNegative) {
    if (lo.val - mbest * getPad(lo) < 0) lo = { val: 0, pad: 0, extrapad: false, nopad: true }
    if (hi.val <= 0) hi = { val: 1, pad: 0, extrapad: false, nopad: true }
  }
  // in case it changed again...
  mbest = (hi.val - lo.val) / (length - getPad(lo) - getPad(hi))
  return [lo.val - mbest * getPad(lo), hi.val + mbest * getPad(hi)]
}
