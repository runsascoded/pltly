/**
 * Bar positioning: grouping, stacking, widths/offsets, and the extremes bars contribute to autorange.
 *
 * Source (tripwire rule): plotly `src/traces/bar/cross_trace_calc.ts` (`setGroupPositions`,
 * `initBase`, `setGroupPositionsIn{Overlay,Group,StackOrRelative}Mode`, `setOffsetAndWidth`,
 * `applyAttributes`, `setBarCenterAndWidth`, `updatePositionAxis`, `setBaseAndTop`, `stackBars`,
 * `unhideBarsWithinTrace`, `collectExtents`' p0/p1/s0/s1), `src/traces/bar/sieve.ts` (near-verbatim),
 * `src/lib/search.ts#distinctVals`, `src/plots/cartesian/axes.ts#minDtick`. Semantics follow the
 * `runsascoded/plotly.js` fork (3.3.1), which differs from stock 2.35.3 in one place noted inline.
 *
 * Not covered (callers reject these attributes): `base`, `offsetgroup`/`alignmentgroup`,
 * category position axes, histogram/funnel/waterfall/barpolar, `cornerradius`.
 */
import { findExtremes, type AxisKind, type Extremes } from './autorange'
import type { BarTrace } from './schema'

const { abs, log, min, round, LN10 } = Math

export type BarMode = 'group' | 'stack' | 'overlay' | 'relative'

export interface BarInput {
  orientation: 'v' | 'h'
  /** Position-axis values (linear space; ms for dates); `undefined` = missing. */
  pos: (number | undefined)[]
  /** Size-axis values (data units, also on a log axis, as plotly stacks them); `undefined` = missing. */
  size: (number | undefined)[]
  /** Data-unit bar width (plotly `trace.width`). */
  width?: number | number[]
  /** Data-unit offset of the bar's start from its position (plotly `trace.offset`). */
  offset?: number | number[]
  /** Where each bar starts on the size axis (plotly `trace.base`, linear); `undefined` where not given or
   *  not a value, which starts at zero. Given at all, the trace isn't stacked. */
  base?: (number | undefined)[]
  /** The trace's slot among the offset groups of its alignment group (plotly `_offsetIndex`), and how many
   *  there are (`offsetGroups`; `0`, in `group` mode, when no trace sets an `offsetgroup`). Default: one
   *  group, except in `group` mode. */
  offsetIndex?: number
  offsetGroups?: number
  /** A one-bin histogram's bin width (plotly `width1`): the position spacing, when there's no other. */
  width1?: number
}

export interface BarLayoutOpts {
  mode: BarMode
  gap: number
  groupgap: number
  /** `barnorm`: the bars at each position add up to this. */
  total?: 1 | 100
}

/** One bar after cross-trace calc (plotly calcdata item after `collectExtents`). */
export interface BarDatum {
  /** Index into the trace's data arrays. */
  i: number
  /** Position (plotly `p`); `undefined` if missing. */
  p: number | undefined
  /** Size (plotly `s`); `undefined` if missing. */
  s: number | undefined
  /** Position-axis span `[p0, p1]` and size-axis span `[s0, s1]`, data units. */
  p0: number
  p1: number
  s0: number
  s1: number
  /** Bar width (plotly `w`) and base (`b`), data units. */
  w: number
  b: number
  /** Bar center along the position axis (plotly `di[posLetter]` after `setBarCenterAndWidth`). */
  center: number
  /** Nothing is stacked beyond this bar (plotly `_outmost`; always, unless stacking). */
  outmost: boolean
}

export interface BarTraceResult {
  bars: BarDatum[]
  posExtremes: Extremes
  sizeExtremes: Extremes
  /** plotly `t.bardelta` (min distinct position spacing) and `t.bargroupwidth`, used by hover. */
  bardelta: number
  bargroupwidth: number
}

/**
 * Per-axis forced-min-dtick state (plotly `ax._minDtick` / `ax._forceTick0`): `undefined` = nothing
 * yet, `0` = cancelled (e.g. by any scatter trace on the axis, `scatter/calc.ts#calcAxisExpansion`).
 */
export interface TickForcing {
  minDtick?: number
  forceTick0?: number
}

/** plotly: axes.ts#minDtick (verbatim logic). */
export function minDtick(ax: TickForcing, newDiff: number, newFirst: number, allow: boolean): void {
  if (!allow) {
    ax.minDtick = 0
  } else if (ax.minDtick === undefined) {
    ax.minDtick = newDiff
    ax.forceTick0 = newFirst
  } else if (ax.minDtick) {
    if ((ax.minDtick / newDiff + 1e-6) % 1 < 2e-6 &&
      (((newFirst - ax.forceTick0!) / newDiff % 1) + 1.000001) % 1 < 2e-6) {
      ax.minDtick = newDiff
      ax.forceTick0 = newFirst
    } else if ((newDiff / ax.minDtick + 1e-6) % 1 > 2e-6 ||
      (((newFirst - ax.forceTick0!) / ax.minDtick % 1) + 1.000001) % 1 > 2e-6) {
      ax.minDtick = 0
    }
  }
}

/** plotly: src/lib/search.ts#distinctVals */
export function distinctVals(valsIn: number[]): { vals: number[], minDiff: number } {
  const vals = valsIn.slice().sort((a, b) => a - b)
  const last = vals.length - 1
  let minDiff = (vals[last] - vals[0]) || 1
  const errDiff = minDiff / (last || 1) / 10000
  const newVals: number[] = []
  let preV: number | undefined
  for (let i = 0; i <= last; i++) {
    const v = vals[i]
    if (preV === undefined) {
      newVals.push(v)
      preV = v
    } else if (v - preV > errDiff) {
      minDiff = min(minDiff, v - preV)
      newVals.push(v)
      preV = v
    }
  }
  return { vals: newVals, minDiff }
}

/** Working calcdata item (plotly's `cd[j]` fields used by cross_trace_calc). */
interface Calc {
  i: number
  p: number | undefined
  s: number | undefined
  b: number
  hasB: boolean
  w: number
  outmost: boolean
}

interface TraceCalc {
  input: BarInput
  cd: Calc[]
  /** plotly `cd[0].t` */
  t: { barwidth: number | number[], poffset: number | number[], offsetindex: number, bardelta: number, bargroupwidth: number }
  posExtremes?: Extremes
  sizeExtremes?: Extremes
}

/** plotly: src/traces/bar/sieve.ts — bins bar values by position (+ sign) for stacking. */
class Sieve {
  traces: TraceCalc[]
  sepNegVal: boolean
  overlapNoMerge: boolean
  positions: number[]
  distinctPositions: number[]
  minDiff: number
  binWidth: number
  bins: Record<string, number> = {}

  constructor(traces: TraceCalc[], opts: { sepNegVal: boolean, overlapNoMerge: boolean, posKind: AxisKind }) {
    this.traces = traces
    this.sepNegVal = opts.sepNegVal
    this.overlapNoMerge = opts.overlapNoMerge
    const positions: number[] = []
    // one-bin histograms' widths (plotly `width1`)
    let width1 = Infinity
    for (const tr of traces) {
      for (const bar of tr.cd) if (bar.p !== undefined) positions.push(bar.p)
      if (tr.cd.length && tr.input.width1) width1 = min(tr.input.width1, width1)
    }
    this.positions = positions
    const dv = distinctVals(positions)
    this.distinctPositions = dv.vals
    // plotly: sieve.ts — categories are always one unit apart
    this.minDiff = opts.posKind === 'category' ? 1 : dv.vals.length === 1 && width1 !== Infinity ? width1 : min(dv.minDiff, width1)
    this.binWidth = this.minDiff
  }

  put(position: number, group: number, value: number): number {
    const label = this.getLabel(position, group, value)
    const oldValue = this.bins[label] || 0
    this.bins[label] = oldValue + value
    return oldValue
  }

  get(position: number, group: number, value: number): number {
    return this.bins[this.getLabel(position, group, value)] || 0
  }

  getLabel(position: number, group: number, value: number): string {
    const prefix = (value < 0 && this.sepNegVal) ? 'v' : '^'
    const label = this.overlapNoMerge ? position : round(position / this.binWidth)
    return prefix + label + 'g' + group
  }
}

const isNum = (v: unknown): v is number => typeof v === 'number' && isFinite(v)

/** A bar trace's orientation (plotly's default: horizontal with `x` but no `y`). */
export function barOrientation(t: Pick<BarTrace, 'orientation' | 'x' | 'y'>): 'v' | 'h' {
  return t.orientation ?? (t.x && !t.y ? 'h' : 'v')
}

/**
 * Cross-trace bar calc for the (visible) bar traces of one orientation on one pair of axes.
 * plotly: cross_trace_calc.ts#setGroupPositions. `group` mode leaves traces with an `offset` out of the
 * group, `stack` / `relative` those with a `base` out of the stack: they're laid out as in `overlay`.
 *
 * `posForcing` is the position axis's forced-min-dtick state, updated in place.
 */
export function barCrossTraceCalc(
  inputs: BarInput[],
  opts: BarLayoutOpts,
  posKind: AxisKind,
  sizeKind: AxisKind,
  posForcing: TickForcing,
): BarTraceResult[] {
  if (!inputs.length) return []
  const traces: TraceCalc[] = inputs.map(input => {
    const n = min(input.pos.length, input.size.length)
    const cd: Calc[] = []
    // plotly: #initBase
    for (let i = 0; i < n; i++) {
      const b = input.base?.[i]
      cd.push({ i, p: input.pos[i], s: input.size[i], b: b ?? 0, hasB: b !== undefined, w: 0, outmost: true })
    }
    return { input, cd, t: { barwidth: 0, poffset: 0, offsetindex: 0, bardelta: 0, bargroupwidth: 0 } }
  })

  // plotly: #setGroupPositionsInOverlayMode (also for the traces left out of a group or stack; plotly
  // has no `barnorm` in `overlay` mode)
  const overlay = (trs: TraceCalc[]) => {
    const total = opts.mode === 'overlay' ? undefined : opts.total
    for (const tr of trs) {
      const sieve = new Sieve([tr], { sepNegVal: false, overlapNoMerge: !total, posKind })
      setOffsetAndWidth(sieve, opts, posKind, posForcing)
      if (total) {
        sieveBars(sieve)
        normalizeBars(sieve, total, opts.mode, sizeKind)
      } else {
        setBaseAndTop(sieve, sizeKind)
      }
    }
  }
  switch (opts.mode) {
    case 'overlay':
      overlay(traces)
      break
    case 'group': {
      const included = traces.filter(tr => tr.input.offset === undefined)
      if (included.length) {
        const sieve = new Sieve(included, { sepNegVal: false, overlapNoMerge: !opts.total, posKind })
        setOffsetAndWidth(sieve, opts, posKind, posForcing)
        unhideBarsWithinTrace(sieve, posKind)
        if (opts.total) {
          sieveBars(sieve)
          normalizeBars(sieve, opts.total, opts.mode, sizeKind)
        } else {
          setBaseAndTop(sieve, sizeKind)
        }
      }
      overlay(traces.filter(tr => tr.input.offset !== undefined))
      break
    }
    case 'stack':
    case 'relative': {
      const included = traces.filter(tr => tr.input.base === undefined)
      if (included.length) {
        const sieve = new Sieve(included, { sepNegVal: opts.mode === 'relative', overlapNoMerge: false, posKind })
        setOffsetAndWidth(sieve, opts, posKind, posForcing)
        stackBars(sieve, sizeKind)
        if (opts.total) normalizeBars(sieve, opts.total, opts.mode, sizeKind)
      }
      overlay(traces.filter(tr => tr.input.base !== undefined))
      break
    }
  }

  // plotly: cross_trace_calc.ts#collectExtents — final bar spans
  return traces.map(tr => {
    const { poffset } = tr.t
    const bars = tr.cd.map(di => {
      const p0 = di.p! + (Array.isArray(poffset) ? poffset[di.i] : poffset)
      return { i: di.i, p: di.p, s: di.s, p0, p1: p0 + di.w, s0: di.b, s1: di.b + di.s!, w: di.w, b: di.b, center: p0 + di.w / 2, outmost: di.outmost }
    })
    return { bars, posExtremes: tr.posExtremes!, sizeExtremes: tr.sizeExtremes!, bardelta: tr.t.bardelta, bargroupwidth: tr.t.bargroupwidth }
  })
}

/**
 * plotly: cross_trace_calc.ts#setOffsetAndWidth. With offset groups, each takes an equal share of the
 * group width; without (`group` mode, no `offsetgroup` set), traces split it when positions overlap.
 * In other modes, the fork's `grouping_defaults` puts traces without an `offsetgroup` in group `''`.
 */
function setOffsetAndWidth(sieve: Sieve, opts: BarLayoutOpts, posKind: AxisKind, posForcing: TickForcing): void {
  const traces = sieve.traces
  const nTraces = traces.length
  const minDiff = sieve.minDiff
  // no overlapping positions → full width even in group mode
  const overlap = sieve.positions.length !== sieve.distinctPositions.length
  const barGroupWidth = minDiff * (1 - opts.gap)

  traces.forEach((tr, i) => {
    const nOffsetGroups = tr.input.offsetGroups ?? (opts.mode === 'group' ? 0 : 1)
    const offsetIndex = tr.input.offsetIndex ?? 0
    const barWidthPlusGap = nOffsetGroups ? barGroupWidth / nOffsetGroups : overlap ? barGroupWidth / nTraces : barGroupWidth
    const barWidth = barWidthPlusGap * (1 - (opts.groupgap || 0))
    const offsetFromCenter = nOffsetGroups
      ? ((2 * offsetIndex + 1 - nOffsetGroups) * barWidthPlusGap - barWidth) / 2
      : overlap ? ((2 * i + 1 - nTraces) * barWidthPlusGap - barWidth) / 2 : -barWidth / 2
    tr.t.barwidth = barWidth
    tr.t.offsetindex = offsetIndex
    tr.t.poffset = offsetFromCenter
    tr.t.bargroupwidth = barGroupWidth
    tr.t.bardelta = minDiff
  })

  // stack bars that only differ by rounding
  sieve.binWidth = (traces[0].t.barwidth as number) / 100

  applyAttributes(sieve)
  setBarCenterAndWidth(sieve)
  // NB: stock plotly 2.35.3 passes `allow = overlap` only in group mode (so stacked bars never force
  // a min dtick); the fork (3.3.1) passes it in every mode. We follow the fork.
  updatePositionAxis(sieve, overlap, posKind, posForcing)
}

/** plotly: cross_trace_calc.ts#applyAttributes — per-trace `offset` / `width` overrides. */
function applyAttributes(sieve: Sieve): void {
  for (const tr of sieve.traces) {
    const { offset, width } = tr.input
    const t = tr.t
    const n = tr.cd.length
    const initialPoffset = t.poffset as number
    if (Array.isArray(offset)) {
      const newPoffset = offset.slice(0, n).map(v => isNum(v) ? v : initialPoffset)
      for (let j = newPoffset.length; j < n; j++) newPoffset.push(initialPoffset)
      t.poffset = newPoffset
    } else if (offset !== undefined) {
      t.poffset = offset
    }
    const initialBarwidth = t.barwidth as number
    if (Array.isArray(width)) {
      const newBarwidth = width.slice(0, n).map(v => isNum(v) ? v : initialBarwidth)
      for (let j = newBarwidth.length; j < n; j++) newBarwidth.push(initialBarwidth)
      t.barwidth = newBarwidth
      if (offset === undefined) {
        t.poffset = newBarwidth.map(w => initialPoffset + (initialBarwidth - w) / 2)
      }
    } else if (width !== undefined) {
      t.barwidth = width
      if (offset === undefined) t.poffset = initialPoffset + (initialBarwidth - width) / 2
    }
  }
}

/** plotly: cross_trace_calc.ts#setBarCenterAndWidth — stores each bar's width (`w`). */
function setBarCenterAndWidth(sieve: Sieve): void {
  for (const tr of sieve.traces) {
    const { barwidth } = tr.t
    tr.cd.forEach((bar, j) => { bar.w = Array.isArray(barwidth) ? barwidth[j] : barwidth })
  }
}

/** plotly: cross_trace_calc.ts#updatePositionAxis — position-axis extremes (unpadded). */
function updatePositionAxis(sieve: Sieve, allowMinDtick: boolean, posKind: AxisKind, posForcing: TickForcing): void {
  const minDiff = sieve.minDiff
  const vpad = minDiff / 2
  // plotly: axes.ts#minDtick — never on category axes
  minDtick(posForcing, minDiff, sieve.distinctPositions[0], allowMinDtick && posKind !== 'category')
  for (const tr of sieve.traces) {
    const pts: (number | undefined)[] = []
    for (const bar of tr.cd) {
      pts.push(bar.p === undefined ? undefined : bar.p - vpad, bar.p === undefined ? undefined : bar.p + vpad)
    }
    const { width, offset } = tr.input
    if (width || offset) {
      const { poffset, barwidth } = tr.t
      tr.cd.forEach((bar, j) => {
        if (bar.p === undefined) return
        const l = bar.p + (Array.isArray(poffset) ? poffset[j] : poffset)
        pts.push(l, l + (Array.isArray(barwidth) ? barwidth[j] : barwidth))
      })
    }
    tr.posExtremes = findExtremes(pts, { padded: false }, posKind)
  }
}

/** Size-axis extremes over data-unit values: on a log axis, their log10s (plotly `findExtremes` reads them with
 *  `c2l`, so the axis leaves out what isn't positive, and `tozero` doesn't apply). */
function sizeExtremes(pts: (number | undefined)[], opts: { tozero: boolean, padded: boolean }, sizeKind: AxisKind): Extremes {
  const l = sizeKind === 'log' ? pts.map(v => isNum(v) && v > 0 ? log(v) / LN10 : undefined) : pts
  return findExtremes(l, opts, sizeKind)
}

/** plotly: cross_trace_calc.ts#setBaseAndTop — size-axis extremes: tops (padded) + zero. */
function setBaseAndTop(sieve: Sieve, sizeKind: AxisKind): void {
  for (const tr of sieve.traces) {
    const pts: (number | undefined)[] = []
    let tozero = false
    for (const bar of tr.cd) {
      pts.push(isNum(bar.s) ? bar.b + bar.s : undefined)
      if (bar.hasB) pts.push(bar.b)
      if (!bar.hasB || !bar.b) tozero = true
    }
    tr.sizeExtremes = sizeExtremes(pts, { tozero, padded: true }, sizeKind)
  }
}

/** plotly: cross_trace_calc.ts#stackBars — cumulative bases via the sieve; `tozero: true` always. */
function stackBars(sieve: Sieve, sizeKind: AxisKind): void {
  for (const tr of sieve.traces) {
    const offsetIndex = tr.t.offsetindex
    const pts: number[] = []
    for (const bar of tr.cd) {
      if (!isNum(bar.s)) continue
      const value = bar.s + bar.b
      // (a missing position still stacks, into a `NaN` bin, and counts toward the extremes, as in plotly)
      const base = sieve.put(bar.p as number, offsetIndex, value)
      bar.b = base
      pts.push(base + value)
    }
    tr.sizeExtremes = sizeExtremes(pts, { tozero: true, padded: true }, sizeKind)
  }
  // plotly: #setGroupPositionsInStackOrRelativeMode
  for (const tr of sieve.traces) {
    for (const bar of tr.cd) {
      bar.outmost = isNum(bar.s) && bar.b + bar.s === sieve.get(bar.p as number, tr.t.offsetindex, bar.s)
    }
  }
}

/** plotly: cross_trace_calc.ts#sieveBars */
function sieveBars(sieve: Sieve): void {
  for (const tr of sieve.traces) {
    for (const bar of tr.cd) if (isNum(bar.s)) sieve.put(bar.p as number, tr.t.offsetindex, bar.b + bar.s)
  }
}

/** plotly: cross_trace_calc.ts#normalizeBars — bars as shares of their position's sum. The axis is
 *  padded only past the full stack. */
function normalizeBars(sieve: Sieve, total: number, mode: BarMode, sizeKind: AxisKind): void {
  const tiny = total / 1e9
  const most = mode === 'stack' ? total : 0
  for (const tr of sieve.traces) {
    const pts: number[] = []
    let tozero = false
    let padded = false
    for (const bar of tr.cd) {
      if (!isNum(bar.s)) continue
      const scale = abs(total / sieve.get(bar.p as number, tr.t.offsetindex, bar.s))
      bar.b *= scale
      bar.s *= scale
      const top = bar.b + bar.s
      pts.push(top)
      padded ||= isNum(top) && (top < -tiny || top > most + tiny)
      if (bar.hasB) {
        pts.push(bar.b)
        padded ||= bar.b < -tiny || bar.b > most + tiny
      }
      if (!bar.hasB || !bar.b) tozero = true
    }
    tr.sizeExtremes = sizeExtremes(pts, { tozero, padded }, sizeKind)
  }
}

/**
 * plotly: cross_trace_calc.ts#unhideBarsWithinTrace — in group mode, bars of one trace sharing a
 * position are relative-stacked so none is hidden.
 */
function unhideBarsWithinTrace(sieve: Sieve, posKind: AxisKind): void {
  for (const tr of sieve.traces) {
    if (tr.input.base !== undefined) continue
    const inTraceSieve = new Sieve([tr], { sepNegVal: true, overlapNoMerge: true, posKind })
    for (const bar of tr.cd) {
      if (bar.p === undefined) continue
      // (a missing size poisons its bin with `NaN`, as in plotly)
      const base = inTraceSieve.put(bar.p, tr.t.offsetindex, bar.b + (bar.s as number))
      if (base) bar.b = base
    }
  }
}
