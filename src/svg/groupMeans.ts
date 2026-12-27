/**
 * Group means (pltly's `layout.groupmeans`; plotly has none): a flat line across each position's group of bars, at
 * the mean of their values (a month's over the years, each year a trace); or with a `window`, each trace's mean with
 * the traces before it, as a point over its bar, joined across the traces (a trailing n-year mean).
 *
 * Pure: the means of a figure's data (`groupMeans`, `trailingGroupMeans`, for a table or a subtitle), and the lines
 * over its bars' layout (`groupMeanCalc`, which `layoutScene` draws as `scene.groupMeans`).
 */
import { barOrientation, type BarDatum } from './bars'
import type { Datum, Trace, XAxisId, YAxisId } from './schema'

const { max, min } = Math

const isNum = (v: unknown): v is number => typeof v === 'number' && isFinite(v)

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

/** A line segment: along the position axis (`p0` → `p1`, calc units) and the value axis (`s0` → `s1`, data units). */
export interface MeanSegment {
  p0: number
  s0: number
  p1: number
  s1: number
}

/** One trace of a group of bars (a pair of axes, one orientation), for `groupMeanCalc`. */
export interface GroupMeanTrace {
  /** Its index in the figure's data. */
  trace: number
  /** Its bars as laid out (`barCrossTraceCalc`); `null` if it isn't drawn (`legendonly`). */
  bars: readonly BarDatum[] | null
  /** Its values count, in the means and windows (not `groupmean: false`). */
  inMean: boolean
  series: MeanSeries
}

/** What `layout.groupmeans` draws over one group of bars, and what hover shows. */
export interface GroupMeanCalc {
  /** The lines, in paint order. */
  segments: MeanSegment[]
  /** By drawn trace (its index in the data), by point: the mean at the point's position (`flat`), and the one its
   *  hover row shows (`row`, `%{groupmean}` in its `hovertemplate`). */
  hover: Map<number, { flat: (number | undefined)[], row: (number | undefined)[] }>
}

/**
 * The lines over a group of bars. Without `window`: at each position, a flat line from the first bar's start to the
 * last's end (every drawn bar's, those left out of the mean too, and the slots of missing values), at the mean of the
 * drawn bars' values there. With it: each drawn trace's `trailingMeans` (over the traces in the means, drawn or not),
 * a point over each of its bars, joined to the next drawn one's at that position; a missing point breaks the line.
 */
export function groupMeanCalc(traces: readonly GroupMeanTrace[], window?: number): GroupMeanCalc {
  const drawn = traces.filter((t): t is GroupMeanTrace & { bars: readonly BarDatum[] } => t.bars !== null)
  const means = new Map(positionMeans(drawn.filter(t => t.inMean).map(t => t.series)).map(m => [m.pos, m.mean]))
  const spans = new Map<number, [number, number]>()
  for (const { bars } of drawn) {
    for (const d of bars) {
      if (d.p === undefined) continue
      const span = spans.get(d.p)
      spans.set(d.p, span ? [min(span[0], d.p0), max(span[1], d.p1)] : [d.p0, d.p1])
    }
  }
  const segments = [...means].flatMap(([p, mean]): MeanSegment[] => {
    const span = spans.get(p)
    return span ? [{ p0: span[0], s0: mean, p1: span[1], s1: mean }] : []
  })
  const flats = new Map(drawn.map(({ trace, bars }) => {
    const flat: (number | undefined)[] = []
    for (const d of bars) flat[d.i] = d.p === undefined ? undefined : means.get(d.p)
    return [trace, flat]
  }))
  if (window === undefined) return { segments, hover: new Map([...flats].map(([trace, flat]) => [trace, { flat, row: flat }])) }

  const counted = traces.filter(t => t.inMean)
  const trailing = trailingMeans(counted.map(t => t.series), window)
  const shown = counted.flatMap((t, k) => t.bars ? [{ trace: t.trace, bars: t.bars, means: trailing[k] }] : [])
  const joined: MeanSegment[] = []
  for (let j = 1; j < shown.length; j++) {
    const prev = new Map<number, BarDatum>()
    for (const d of shown[j - 1].bars) if (d.p !== undefined && !prev.has(d.p)) prev.set(d.p, d)
    for (const d of shown[j].bars) {
      const a = d.p === undefined ? undefined : prev.get(d.p)
      const [m0, m1] = [a && shown[j - 1].means[a.i], shown[j].means[d.i]]
      if (a && m0 !== undefined && m1 !== undefined) joined.push({ p0: a.center, s0: m0, p1: d.center, s1: m1 })
    }
  }
  const rows = new Map(shown.map(({ trace, means }) => [trace, means]))
  return {
    segments: joined,
    hover: new Map([...flats].map(([trace, flat]) => [trace, { flat, row: rows.get(trace) ?? [] }])),
  }
}

// ---------------------------------------------------------------------------
// The means of a figure's data

/** Which bars: those on these axes, in this orientation. */
export interface GroupMeansOpts {
  /** Default `'x'`. */
  xaxis?: XAxisId
  /** Default `'y'`. */
  yaxis?: YAxisId
  /** Default `'v'`. */
  orientation?: 'v' | 'h'
}

/** A value as a number: plotly's numbers, and numeric strings. */
function numberOf(v: Datum | undefined): number | undefined {
  if (isNum(v)) return v
  if (typeof v === 'string' && v.trim() !== '' && isFinite(Number(v))) return Number(v)
  return undefined
}

/** Positions by key (a date's time, else the value's string, as a category axis matches them), each as first given. */
class Positions {
  private keys = new Map<string | number, number>()
  values: Datum[] = []
  index(v: Datum | undefined): number | undefined {
    if (v === null || v === undefined || v === '') return undefined
    const key = v instanceof Date ? v.getTime() : String(v)
    let k = this.keys.get(key)
    if (k === undefined) {
      this.keys.set(key, k = this.values.length)
      this.values.push(v)
    }
    return k
  }
}

/** The bar traces the means are over (`type: 'bar'`, not `visible: false`), with their series. */
function meanTraces(data: readonly Trace[], opts: GroupMeansOpts, positions: Positions) {
  const { xaxis = 'x', yaxis = 'y', orientation = 'v' } = opts
  return data.flatMap((t, trace) => {
    if (t.type !== 'bar' || t.visible === false || (t.xaxis ?? 'x') !== xaxis || (t.yaxis ?? 'y') !== yaxis || barOrientation(t) !== orientation) return []
    const [pos, size] = orientation === 'v' ? [t.x ?? [], t.y ?? []] : [t.y ?? [], t.x ?? []]
    const series: MeanSeries = { pos: pos.map(v => positions.index(v)), size: size.map(numberOf) }
    return [{ trace, drawn: t.visible !== 'legendonly', inMean: t.groupmean !== false, series }]
  })
}

/**
 * Each position's mean, as `layout.groupmeans` draws it: over the values of the drawn bar traces there (not
 * `legendonly`, not `groupmean: false`; missing values left out), in order of first appearance, each position as
 * first given; none where there are no values.
 */
export function groupMeans(data: readonly Trace[], opts: GroupMeansOpts = {}): PositionMean<Datum>[] {
  const positions = new Positions()
  const traces = meanTraces(data, opts, positions).filter(t => t.drawn && t.inMean)
  return positionMeans(traces.map(t => t.series)).map(m => ({ ...m, pos: positions.values[m.pos] }))
}

/**
 * Per bar trace that counts (not `visible: false` or `groupmean: false`; `legendonly` ones too), in data order, by
 * point: its value's mean with those of the `window - 1` such traces before it, as `layout.groupmeans` with `window`
 * draws them; `null` where one of them has no value there, or there are too few before.
 */
export function trailingGroupMeans(data: readonly Trace[], window: number, opts: GroupMeansOpts = {}): { trace: number, means: (number | null)[] }[] {
  const traces = meanTraces(data, opts, new Positions()).filter(t => t.inMean)
  const means = trailingMeans(traces.map(t => t.series), window)
  return traces.map((t, k) => ({ trace: t.trace, means: means[k].map(m => m ?? null) }))
}

/** `layout.groupmeans` over a figure: each group of bars' lines, and the means hover shows, by trace. */
export interface FigureGroupMeans {
  groups: { xaxis: XAxisId, yaxis: YAxisId, orientation: 'v' | 'h', segments: MeanSegment[] }[]
  hover: GroupMeanCalc['hover']
}
