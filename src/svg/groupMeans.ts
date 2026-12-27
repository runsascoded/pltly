/**
 * Group means (pltly's `layout.groupmeans`; plotly has none): a flat line across each position's group of bars, at
 * the mean of their values (a month's over the years, each year a trace).
 *
 * Pure: the means of a figure's data (`groupMeans`, for a table or a subtitle), and the lines over its bars' layout
 * (`groupMeanCalc`, which `layoutScene` draws as `scene.groupMeans`).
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
  /** Its values count (not `groupmean: false`). */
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

/** The lines over a group of bars: at each position, a flat line from the first bar's start to the last's end
 *  (every drawn bar's, those left out of the mean too, and the slots of missing values), at the mean of the drawn
 *  bars' values there. */
export function groupMeanCalc(traces: readonly GroupMeanTrace[]): GroupMeanCalc {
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
  const hover = new Map(drawn.map(({ trace, bars }) => {
    const flat: (number | undefined)[] = []
    for (const d of bars) flat[d.i] = d.p === undefined ? undefined : means.get(d.p)
    return [trace, { flat, row: flat }]
  }))
  return { segments, hover }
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

/** `layout.groupmeans` over a figure: each group of bars' lines, and the means hover shows, by trace. */
export interface FigureGroupMeans {
  groups: { xaxis: XAxisId, yaxis: YAxisId, orientation: 'v' | 'h', segments: MeanSegment[] }[]
  hover: GroupMeanCalc['hover']
}
