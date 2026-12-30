/**
 * Hover hit-testing (pure): which points a pointer position hovers, per plotly's rules, plus the
 * spike points. `layoutScene` builds the `HoverModel` (`scene.hover`); `hoverPoints` runs per
 * pointer move without touching the rest of the scene. Label text and geometry are
 * `hoverLabels.ts`.
 *
 * Provenance (tripwire rule; paths in the `runsascoded/plotly.js` fork's `src/`):
 * - `components/fx/hover.ts#_hover`: pointer → data values (`p2c`), trace search order
 *   (`zorder`-sorted calcdata minus `hoverinfo: 'skip'`), per-trace distance cap
 *   (`min(distance, hoverdistance)`), `closest` pruning, `sortHoverData` + `orderRangePoints` (bars
 *   last), compare mode for `x`/unified (winning point, re-search at its coordinates, the `insert`
 *   dedupe), spike point selection (`selectClosestPoint`, `fillSpikePoint`, `spikeOnWinning`), the
 *   spike-only search when nothing hovers, `hoverChanged`.
 * - `components/fx/hover.ts#cleanPoint`: per-point `hoverinfo`/`hoverlabel` fields, `posref`,
 *   clamping to the plot area, axis hover labels (`Axes.hoverLabelText` → `ticks.ts#hoverLabelText`),
 *   `hoverinfo` flag filtering.
 * - `components/fx/helpers.ts`: `getClosest` (last index wins ties: `<=`), `inbox`, `quadrature`,
 *   `getDistanceFunction`, `makeEventData`.
 * - `traces/scatter/hover.ts#hoverPoints` (points only; no fills), `get_trace_color.ts`.
 * - `traces/bar/hover.ts#hoverOnBars` + `getTraceColor`, `bar/event_data.ts`.
 * - `traces/heatmap/hover.ts` (the cell under the pointer, at the most distance any point may be, so a real point
 *   wins), `helpers.ts#appendArrayPointValue` (a cell's `[row, column]`).
 * - defaults: `components/fx/layout_attributes.ts` (`hoverdistance` 20, `spikedistance` -1),
 *   `lib/coerce.ts#coerceHoverinfo` (a lone trace's default drops `name`).
 *
 * Efficiency: plotly's `getClosest` scans every point on every move. For scatter traces whose
 * valid x values are non-decreasing, `x`/unified search is a binary search plus a scan over tied
 * distances, and `closest` expands outward from the insertion point until `|dx| - radius` exceeds
 * the best distance: same winner (including plotly's last-index tie-break), O(log n + k).
 */
import { clipC2l, dataHoverLabelText, dateToMs, hoverLabelText, msToDate, type AxisType, type TickState } from './ticks'
import type { AxisSide } from './axisLabels'
import type { AxisId, Datum, Trace, XAxisId, YAxisId } from './schema'
import type { CrossStyle } from './cross'
import type { LegendTraceInput } from './legend'
import type { HeatmapCalc } from './heatmap'
import type { CellRef, PointRef } from '../interaction/cells'
import { mix, parseColor, toRgbString } from '../core/color'

const { abs, max, min, sqrt } = Math

export type HoverMode = 'x' | 'closest' | 'x unified' | 'y unified'

export interface SpikeSettings {
  /** `toaxis`, `across`, `marker`, `+`-joined. */
  mode: string
  thickness: number
  color?: string
  dash: string
  snap: 'data' | 'cursor' | 'hovered data'
}

/** One axis, as hover sees it (plotly `ax` fields `_offset`, `_length`, `_m`, `_b`, ...). */
export interface HoverAxis {
  letter: 'x' | 'y'
  side: AxisSide
  /** The axis it's drawn along (plotly `anchor`). */
  anchor: AxisId
  type: AxisType
  offset: number
  length: number
  /** Where its `'across'` spikes run (plotly `_counterDomainMin` / `Max`, as px): over every panel `x` crosses, or
   *  `x`'s domain. */
  across: [number, number]
  /** plotly `setScale`: `l2p(v) = round2(b + m·v)`, `p2l(px) = (px - b) / m`. */
  m: number
  b: number
  range: [number, number]
  ticks: TickState
  hoverformat?: string
  /** `unifiedhovertitle.text`: the unified box's title template. */
  unifiedHoverTitle?: string
  /** Absolute position of the axis line (plotly `_mainLinePosition`). */
  mainLinePosition: number
  /** Axis-wide `color` (unified hover's default spike color). */
  color: string
  spikes: SpikeSettings | null
}

/** Trace-level `hoverlabel` (after plotly's defaults: layout `hoverlabel` inherited). */
export interface TraceHoverLabel {
  bgcolor?: string
  bordercolor?: string
  font: { family?: string, size?: number, color?: string }
  namelength: number
  align: 'left' | 'right' | 'auto'
}

interface HoverTraceBase {
  index: number
  xaxis: XAxisId
  yaxis: YAxisId
  /** plotly `trace.name` (unnamed traces: `trace <i>`). */
  name: string
  /** Resolved `hoverinfo` (`'all'`, `'none'`, or `+`-joined flags). */
  hoverinfo: string
  /** The trace's, or its points' (plotly: `arrayOk`) */
  hovertemplate?: string | readonly string[]
  /** Per-point or scalar hover text: `hovertext`, else `text` (plotly `fillText`). */
  hovertext?: Datum | Datum[]
  text?: Datum | Datum[]
  customdata?: readonly unknown[]
  hoverlabel: TraceHoverLabel
  xhoverformat?: string
  yhoverformat?: string
  /** The trace as passed in (event `data`). */
  input: Trace
  /** Legend inputs (unified hover rows are a legend: symbol, group, rank). */
  legend: LegendTraceInput
}

export interface HoverScatterTrace extends HoverTraceBase {
  kind: 'scatter'
  /** Linear-space values (ms on date axes); `undefined` where either coordinate is invalid. */
  x: (number | undefined)[]
  y: (number | undefined)[]
  hasMarkers: boolean
  /** plotly `di.mrc` (drawn marker radius), `0` without markers; a bubble trace's, per point. */
  mrc: number | number[]
  /** `getTraceColor` result; per point (by index) with `line.segments`, each in its segment's color. */
  color: string | string[]
  /** Valid x values are non-decreasing in data order (enables binary search). */
  sortedX: boolean
  /** Stacked: each point's index in the data (`x` / `y` are in x order, and the stack's tops; `null` for a point
   *  the stack added at another trace's x), and the value its label shows (the trace's own, plotly
   *  `di.sNorm || di.s`). */
  stack?: { i: (number | null)[], s: number[] }
  /** On a log axis, the data as given (`x` / `y` are its log10): events report it (plotly keeps log axes' calcdata
   *  in data units). */
  xData?: (number | undefined)[]
  yData?: (number | undefined)[]
  /** `scattergl`: hovered as plotly's WebGL scatter is (`glHover`); `tree`, past its `TOO_MANY_POINTS`. */
  gl?: { tree: boolean }
}

export interface HoverBar {
  i: number
  /** Position (plotly `di.p`), center (`di[posLetter]`), width (`w`), base (`b`), size (`s`). */
  p: number | undefined
  center: number
  w: number
  b: number
  s: number | undefined
}

export interface HoverBarTrace extends HoverTraceBase {
  kind: 'bar'
  orientation: 'v' | 'h'
  bars: HoverBar[]
  /** plotly `t.bardelta`, `t.bargroupwidth`. */
  bardelta: number
  bargroupwidth: number
  /** plotly `t.extents`: position key → `[p0, p1]` over every bar trace at that position. */
  extents: Map<string, [number, number]>
  extentKey: (p: number) => string
  /** `marker.color` (per point for arrays), `marker.line`. */
  color: string | string[]
  lineColor: string
  lineWidth: number
  /** The trace sets a `base`: its hover value is where a bar ends, not its size. */
  hasBase: boolean
  /** A histogram's bins, by bar: hover spans (plotly `ph0` / `ph1`; not for cumulative ones), and the data in each. */
  histogram?: { ph?: [number, number][], pts: number[][] }
  /** `layout.groupmeans` (pltly), by point: the mean at its position (`flat`: the unified title's), and its row's
   *  (`row`: its event's `groupmean`, `%{groupmean}` in its `hovertemplate`). */
  groupmean?: { flat: readonly (number | undefined)[], row: readonly (number | undefined)[] }
}

export interface HoverHeatmapTrace extends HoverTraceBase {
  kind: 'heatmap'
  /** The cells (calcdata units: the data on log axes, ms on date axes). */
  calc: HeatmapCalc
  /** The cell at a point, `[row, column]` (the `heatmap` module's `heatmapCell`). */
  cell: (calc: HeatmapCalc, xval: number, yval: number) => [number, number] | null
  /** `zsmooth` (`'fast'`): labels point at the cell's center, not its box. */
  zsmooth: boolean
  hoverongaps: boolean
  /** `hovercross` (pltly's), resolved (`crossStyle`) */
  cross?: CrossStyle
  /** The color range: z labels are formatted as on an axis over it (plotly's dummy axis). */
  zrange: [number, number]
  zhoverformat?: string
  /** Per cell, `[row][column]`. */
  cellText?: Datum[][]
  cellHovertext?: Datum[][]
  /** plotly's `Color.defaultLine`. */
  color: string
}

export type HoverTrace = HoverScatterTrace | HoverBarTrace | HoverHeatmapTrace

export interface HoverModel {
  hovermode: HoverMode | false
  /** plotly `hoverdistance` / `spikedistance` (`-1` → `Infinity`). */
  hoverdistance: number
  spikedistance: number
  xaxis: HoverAxis
  /** `null` when nothing is on it. */
  xaxis2: HoverAxis | null
  yaxis: HoverAxis
  /** `yaxis`'s `offset` and `length` when it's `overlaying`, else its own panel's. */
  yaxis2: HoverAxis | null
  /** The axes in use, by panel (plotly subplot): its x axis, and its y axes, the first its main one. */
  subplots: { xaxis: XAxisId, yaxes: YAxisId[] }[]
  /** plotly `hoversubplots`: which panels a hover searches besides the one under the pointer. */
  hoversubplots: 'single' | 'overlaying' | 'axis'
  /** Visible, non-`skip` traces, in search order. */
  traces: HoverTrace[]
  /** Layout `hoverlabel` (after defaults; see `hoverLabels.ts`). */
  hoverlabel: { bgcolor?: string, bordercolor?: string, font: { family?: string, size?: number, color?: string }, namelength: number, align: 'left' | 'right' | 'auto' }
  /** `combine(plot_bgcolor, paper_bgcolor)`, concrete (plotly's `bgColor` for labels/spikes). */
  bgColor: string
  /** Whether the page shows through the plot and paper (neither is opaque), so `bgColor` (white) is plotly's guess */
  seeThrough?: boolean
  /** Paper size (plotly's `outerContainer` box). */
  width: number
  height: number
  /** Unified hover's mock legend: traceorder, font/bg/border defaults (see `hoverLabels.ts`). */
  legendTraceorder: string
  legendFont: { family: string, size: number, color: string }
  legendBgcolor: string
  legendBordercolor: string
  /** `layout.groupmeans.hovertemplate` (pltly): a unified box's title gets it where the position has a mean. */
  groupMeanHovertemplate?: string
}

/** An axis by id. */
export const axisById = (model: HoverModel, id: AxisId): HoverAxis =>
  id === 'x2' ? model.xaxis2! : id === 'y2' ? model.yaxis2! : id === 'x' ? model.xaxis : model.yaxis
/** A y axis by id. */
export const yAxisById = (model: HoverModel, id: YAxisId): HoverAxis => axisById(model, id)

/** The x axis a trace is on. */
export const xAxisOf = (model: HoverModel, t: HoverTrace): HoverAxis => axisById(model, t.xaxis)
/** The y axis a trace is on. */
export const yAxisOf = (model: HoverModel, t: HoverTrace): HoverAxis => axisById(model, t.yaxis)

/** A trace's subplot (plotly's id: `xy`, `x2y`, …). */
const subplotOf = (t: HoverTrace) => `${t.xaxis}${t.yaxis}`

/** A hovered point (plotly's `hoverData` item after `cleanPoint`). */
export interface HoverPoint {
  trace: HoverTrace
  /** Point index in the trace's data (plotly `index` / `pointNumber`); `null` for a point a stack added at another
   *  trace's x. */
  index: number | null
  /** Label anchor box, pixels relative to the axes' offsets, clamped to the plot (plotly `x0`...). */
  x0: number
  x1: number
  y0: number
  y1: number
  /** Where the point is drawn (scatter: its center; bars: the position × the bar's end), pixels
   *  relative to the axes' offsets; unlike the box, not clamped. */
  xAnchor: number
  yAnchor: number
  distance: number
  spikeDistance: number
  /** Spike position overrides (bars: the position, not the bar center). */
  xSpike?: number
  ySpike?: number
  posref: number
  color: string | string[]
  xLabelVal?: number
  yLabelVal?: number
  /** Axis hover texts; removed (`undefined`) when `hoverinfo` omits them. */
  xLabel?: string
  yLabel?: string
  /** A heatmap cell's value (`undefined` in a gap), and its text (removed when `hoverinfo` omits `z`). */
  zLabelVal?: number
  zLabel?: string
  /** A heatmap cell's `[row, column]` (plotly's `pointNumber`); `index` is then `row × columns + column`. */
  cell?: [number, number]
  /** Data values as events report them (plotly `xVal` / `yVal`: `c2d`, date strings on date axes). */
  xVal?: number | string
  yVal?: number | string
  name?: string
  text?: string
  hoverinfo: string
  hovertemplate?: string
  // plotly cleanPoint's `hoverlabel` fields
  bgcolor?: string
  borderColor?: string
  fontFamily?: string
  fontSize?: number
  fontColor?: string
  nameLength: number
  textAlign: 'left' | 'right' | 'auto'
}

export interface SpikePoint {
  axes: 'x' | 'y'
  /** Pixel position relative to the axis offsets. */
  x: number
  y: number
  spikeDistance: number
  curveNumber: number
  xaxis: XAxisId
  yaxis: YAxisId
  pointNumber: number | null
  color: string | string[]
}

export interface HoverResult {
  mode: HoverMode
  /** Final `hoverData`, in plotly's order. Empty when only spikes show. */
  points: HoverPoint[]
  /** plotly `spikePoints`: `hLinePoint` (to the y axis) and `vLinePoint` (to the x axis). */
  hLinePoint: SpikePoint | null
  vLinePoint: SpikePoint | null
  /** Pointer, absolute SVG pixels (plotly `evt.pointerX/Y`, for `spikesnap: 'cursor'`). */
  pointer: { x: number, y: number }
  /** The pointer on the x axis, plotly `xvals` (`p2c`: ms on date axes, the data on log axes). */
  xval: number
  /** The same on `yaxis`. */
  yval: number
}

// ---------------------------------------------------------------------------
// Axis helpers

/** plotly: set_convert.ts `_l2p` — rounded to 2 decimals. */
export function l2p(ax: HoverAxis, v: number): number {
  return Math.round((ax.b + ax.m * v) * 100) / 100
}

function p2l(ax: HoverAxis, px: number): number {
  return (px - ax.b) / ax.m
}

/** plotly `ax.c2d`: linear values as numbers, dates as date strings, category indices as names (on log axes,
 *  events report the data itself: `xData` / `yData`). */
export function c2d(ax: HoverAxis, v: number): number | string {
  if (ax.type === 'category') return (ax.ticks.categories ?? [])[Math.round(v)]
  return ax.type === 'date' ? msToDate(v) : l2c(ax, v)
}

/** plotly `ax.l2c`: a log axis's log10 values back to data (`10^v`); other axes' are the same. */
function l2c(ax: HoverAxis, v: number): number {
  return ax.type === 'log' ? 10 ** v : v
}

const isNum = (v: unknown): v is number => typeof v === 'number' && isFinite(v)

/** plotly: fx/helpers.ts#inbox */
function inbox(v0: number, v1: number, passVal: number): number {
  return v0 * v1 < 0 || v0 === 0 ? passVal : Infinity
}

// ---------------------------------------------------------------------------
// Per-trace hover (plotly `trace._module.hoverPoints`)

interface PointData {
  distance: number
  maxHoverDistance: number
  maxSpikeDistance: number
}

/** Raw point before `cleanPoint`. */
interface RawPoint {
  trace: HoverTrace
  index: number | null
  distance: number
  spikeDistance: number
  x0: number
  x1: number
  y0: number
  y1: number
  xLabelVal: number
  yLabelVal: number
  /** The data, on a log axis (`HoverScatterTrace.xData`). */
  xData?: number
  yData?: number
  /** Axis hover texts, when not `xLabelVal`'s (plotly sets `pointData.xLabel` first: a histogram's bin range, a log
   *  axis's zero). */
  xLabel?: string
  yLabel?: string
  xSpike?: number
  ySpike?: number
  color: string | string[]
  text?: string
  zLabelVal?: number
  zLabel?: string
  cell?: [number, number]
}

type Mode1 = 'x' | 'y' | 'closest'

/** plotly: lib#fillText — per-point `hovertext`, else `text`; `0` counts. */
function fillText(t: HoverTrace, i: number | null): string | undefined {
  const pick = (v: Datum | Datum[] | undefined) => {
    const x = Array.isArray(v) ? (i === null ? undefined : v[i]) : v
    return x || x === 0 ? String(x) : undefined
  }
  return pick(t.hovertext) ?? pick(t.text)
}

/**
 * Index of the closest point, plotly's `getClosest` semantics: the minimum of `dist` over `idx`,
 * ties to the larger index, only if `≤ cap`.
 */
function scanClosest(n: number, dist: (i: number) => number, cap: number): { index: number, distance: number } | null {
  let index = -1
  let distance = cap
  for (let i = 0; i < n; i++) {
    const d = dist(i)
    if (d <= distance) {
      index = i
      distance = d
    }
  }
  return index < 0 ? null : { index, distance }
}

/** First index `k` in `[0, n)` with `x[k] >= v` among valid entries (invalid ones skipped by the
 *  caller's `valid` walk); `n` if none. Assumes valid values non-decreasing. */
function lowerBound(x: (number | undefined)[], v: number): number {
  let lo = 0
  let hi = x.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    // an invalid entry sorts with its nearest valid neighbor to the left
    let k = mid
    while (k >= lo && x[k] === undefined) k--
    if (k < lo || x[k]! < v) lo = mid + 1
    else hi = mid
  }
  return lo
}

function scatterHover(t: HoverScatterTrace, xa: HoverAxis, ya: HoverAxis, xval: number, yval: number, mode: Mode1, pd: PointData): RawPoint | null {
  if (t.gl) return glHover(t, xa, ya, xval, yval, mode, pd)
  const xpx = l2p(xa, xval)
  const ypx = l2p(ya, yval)
  const n = t.x.length
  // plotly: scatter/hover.ts — dx/dy with a "kink" so the marker interior always wins
  // a point a stack added has no marker (plotly's inserted `di` has no `mrc`)
  const mrc = (i: number) => t.stack && t.stack.i[i] === null ? 0 : typeof t.mrc === 'number' ? t.mrc : t.mrc[i] ?? 0
  const kinked = (raw: number, i: number) => {
    const rad1 = max(3, mrc(i))
    const kink = 1 - 1 / rad1
    return raw < rad1 ? kink * raw / rad1 : raw - rad1 + kink
  }
  const dxRaw = (i: number) => abs(l2p(xa, t.x[i]!) - xpx)
  const dx = (i: number) => kinked(dxRaw(i), i)
  const dy = (i: number) => kinked(abs(l2p(ya, t.y[i]!) - ypx), i)
  const minRad = t.hasMarkers ? 3 : 0.5
  // (the sorted search's reach: the largest radius)
  const radC = max(minRad, typeof t.mrc === 'number' ? t.mrc : t.mrc.reduce((a, b) => max(a, b), 0))
  const dxy = (i: number) => {
    const rad = max(minRad, mrc(i))
    const ddx = l2p(xa, t.x[i]!) - xpx
    const ddy = l2p(ya, t.y[i]!) - ypx
    return max(sqrt(ddx * ddx + ddy * ddy) - rad, 1 - minRad / rad)
  }
  const valid = (i: number) => t.x[i] !== undefined
  let found: { index: number, distance: number } | null
  if (mode === 'y' || !t.sortedX) {
    const f = mode === 'x' ? dx : mode === 'y' ? dy : dxy
    found = scanClosest(n, i => valid(i) ? f(i) : NaN, pd.distance)
  } else if (mode === 'x') {
    found = sortedClosestX(t.x, xval, dx, pd.distance)
  } else {
    found = sortedClosestXY(t.x, xval, dxRaw, radC, dxy, pd.distance)
  }
  if (!found) return null
  const i = found.index
  const xc = l2p(xa, t.x[i]!)
  const yc = l2p(ya, t.y[i]!)
  const rad = mrc(i) || 1
  const di = t.stack ? t.stack.i[i] : i
  return {
    trace: t,
    index: di,
    distance: found.distance,
    spikeDistance: dxy(i),
    x0: xc - rad,
    x1: xc + rad,
    y0: yc - rad,
    y1: yc + rad,
    xLabelVal: t.x[i]!,
    yLabelVal: t.stack ? t.stack.s[i] : t.y[i]!,
    ...t.xData && { xData: t.xData[i] },
    ...t.yData && { yData: t.yData[i] },
    color: t.color,
    text: fillText(t, di),
  }
}

/**
 * plotly: scattergl/hover.ts — the distance to a point's center, with no marker "kink": in `x` mode along x (ties to
 * the first point), else (`closest`, and `y`) straight (ties to the last), under `pd.distance`. Labels sit 1px either
 * side of the point (`di.mrc` is unset). With a tree (`TOO_MANY_POINTS`), `x` mode only searches the y range shown.
 */
function glHover(t: HoverScatterTrace, xa: HoverAxis, ya: HoverAxis, xval: number, yval: number, mode: Mode1, pd: PointData): RawPoint | null {
  const xpx = l2p(xa, xval)
  const ypx = l2p(ya, yval)
  const n = t.x.length
  let index = -1
  let distance = pd.distance
  let dxy = 0
  if (mode === 'x') {
    const [y0, y1] = [min(...ya.range), max(...ya.range)]
    for (let i = 0; i < n; i++) {
      const x = t.x[i]
      const y = t.y[i]
      if (x === undefined || y === undefined || (t.gl!.tree && !(y >= y0 && y <= y1))) continue
      const dx = abs(l2p(xa, x) - xpx)
      if (dx < distance) {
        distance = dx
        const dy = l2p(ya, y) - ypx
        dxy = sqrt(dx * dx + dy * dy)
        index = i
      }
    }
  } else {
    for (let i = n - 1; i >= 0; i--) {
      const x = t.x[i]
      const y = t.y[i]
      if (x === undefined || y === undefined) continue
      const dx = l2p(xa, x) - xpx
      const dy = l2p(ya, y) - ypx
      const d = sqrt(dx * dx + dy * dy)
      if (d < distance) {
        distance = dxy = d
        index = i
      }
    }
  }
  if (index < 0) return null
  const xc = l2p(xa, t.x[index]!)
  const yc = l2p(ya, t.y[index]!)
  return {
    trace: t,
    index,
    distance,
    spikeDistance: dxy,
    x0: xc - 1,
    x1: xc + 1,
    y0: yc - 1,
    y1: yc + 1,
    xLabelVal: t.x[index]!,
    yLabelVal: t.y[index]!,
    ...t.xData && { xData: t.xData[index] },
    ...t.yData && { yData: t.yData[index] },
    color: t.color,
    text: fillText(t, index),
  }
}

/**
 * `getClosest` for a monotone-in-|x - xval| distance over sorted valid x: the minimum sits at the
 * insertion point's neighbors; ties (duplicates, equal rounded pixels, equidistant neighbors) go to
 * the largest index, as plotly's `<=` scan gives.
 */
function sortedClosestX(x: (number | undefined)[], xval: number, dist: (i: number) => number, cap: number): { index: number, distance: number } | null {
  const n = x.length
  const j = lowerBound(x, xval)
  const prevValid = (k: number) => { while (k >= 0 && x[k] === undefined) k--; return k }
  const nextValid = (k: number) => { while (k < n && x[k] === undefined) k++; return k }
  const l = prevValid(j - 1)
  const r = nextValid(j)
  const dl = l >= 0 ? dist(l) : Infinity
  const dr = r < n ? dist(r) : Infinity
  const d = min(dl, dr)
  if (!(d <= cap)) return null
  if (dr === d) {
    // run right while tied
    let k = r
    for (let k2 = nextValid(r + 1); k2 < n && dist(k2) === d; k2 = nextValid(k2 + 1)) k = k2
    return { index: k, distance: d }
  }
  return { index: l, distance: d }
}

/** `getClosest` with plotly's `dxy`, pruned by `|dx| - rad` (a lower bound of `dxy`). */
function sortedClosestXY(
  x: (number | undefined)[],
  xval: number,
  dxRaw: (i: number) => number,
  rad: number,
  dist: (i: number) => number,
  cap: number,
): { index: number, distance: number } | null {
  const n = x.length
  const j = lowerBound(x, xval)
  let best = cap
  let index = -1
  const consider = (k: number) => {
    const d = dist(k)
    if (d < best || (d === best && k > index)) {
      best = d
      index = k
    }
  }
  for (let k = j; k < n; k++) {
    if (x[k] === undefined) continue
    if (dxRaw(k) - rad > best) break
    consider(k)
  }
  for (let k = j - 1; k >= 0; k--) {
    if (x[k] === undefined) continue
    if (dxRaw(k) - rad > best) break
    consider(k)
  }
  return index < 0 ? null : { index, distance: best }
}

/** plotly: bar/hover.ts#getTraceColor */
function barTraceColor(t: HoverBarTrace): string | string[] {
  return t.color
}

function barHover(t: HoverBarTrace, xa: HoverAxis, ya: HoverAxis, xval: number, yval: number, mode: Mode1, pd: PointData, finiteRange: boolean): RawPoint | null {
  const isClosest = mode === 'closest'
  const isH = t.orientation === 'h'
  const [pa, sa] = isH ? [ya, xa] : [xa, ya]
  // bars' sizes are data units (on a log axis too, as plotly's), and so is what the pointer's compared with
  const [posVal, sizeVal] = isH ? [yval, l2c(sa, xval)] : [xval, l2c(sa, yval)]
  const thisBarMinPos = (d: HoverBar) => d.center - d.w / 2
  const thisBarMaxPos = (d: HoverBar) => d.center + d.w / 2
  let minPos = isClosest ? thisBarMinPos : (d: HoverBar) => min(thisBarMinPos(d), d.p! - t.bardelta / 2)
  let maxPos = isClosest ? thisBarMaxPos : (d: HoverBar) => max(thisBarMaxPos(d), d.p! + t.bardelta / 2)
  const pRangeCalc = abs(pa.range[1] - pa.range[0])
  const posInbox = (lo: number, hi: number, maxDistance: number) => {
    if (finiteRange) maxDistance = 0
    return inbox(lo - posVal, hi - posVal, maxDistance + min(1, abs(hi - lo) / pRangeCalc) - 1)
  }
  const top = (d: HoverBar) => d.b + (d.s as number)
  const positionFn = (d: HoverBar) => posInbox(minPos(d), maxPos(d), pd.maxHoverDistance)
  const thisBarPositionFn = (d: HoverBar) => posInbox(thisBarMinPos(d), thisBarMaxPos(d), pd.maxSpikeDistance)
  const sizeFn = (d: HoverBar) => {
    const s = top(d)
    return inbox(d.b - sizeVal, s - sizeVal, pd.maxHoverDistance + (s - sizeVal) / (s - d.b) - 1)
  }
  const thisBarSizeFn = (d: HoverBar) => {
    const s = top(d)
    return inbox(d.b - sizeVal, s - sizeVal, pd.maxSpikeDistance + (s - sizeVal) / (s - d.b) - 1)
  }
  const [dxf, dyf] = isH ? [sizeFn, positionFn] : [positionFn, sizeFn]
  const distfn = mode === 'closest' ? (d: HoverBar) => (dxf(d) + dyf(d)) / 2 : mode === 'x' ? dxf : dyf
  const found = scanClosest(t.bars.length, k => distfn(t.bars[k]), pd.distance)
  if (!found) return null
  const di = t.bars[found.index]
  if (di.p === undefined) return null
  if (!isClosest) {
    minPos = d => min(thisBarMinPos(d), d.p! - t.bargroupwidth / 2)
    maxPos = d => max(thisBarMaxPos(d), d.p! + t.bargroupwidth / 2)
  }
  const sizePx = l2p(sa, clipC2l(sa.type, sa.range, top(di)))
  const extent = t.extents.get(t.extentKey(di.p))!
  const pos0 = l2p(pa, isClosest ? minPos(di) : extent[0])
  const pos1 = l2p(pa, isClosest ? maxPos(di) : extent[1])
  const spikeDistance = (thisBarSizeFn(di) + thisBarPositionFn(di)) / 2
  const posSpike = l2p(pa, di.p)
  // plotly: bar/hover.ts — `trace.base ? di.b + di.s : di.s`
  const value = t.hasBase ? di.b + (di.s as number) : di.s as number
  const valueL = clipC2l(sa.type, sa.range, value)
  // a log axis's label for a data value (zero, which has no log10, included)
  const logged = sa.type === 'log'
    ? { label: dataHoverLabelText(sa.ticks, value, (isH ? t.xhoverformat : t.yhoverformat) || sa.hoverformat), data: value }
    : null
  // plotly: histogram/hover.ts — the bin's span (`hoverLabelText` of `[ph0, ph1]`), or its one value
  const ph = t.histogram?.ph?.[di.i]
  const posFormat = (isH ? t.yhoverformat : t.xhoverformat) || pa.hoverformat
  const posLabel = ph && (ph[1] !== ph[0]
    ? `${hoverLabelText(pa.ticks, ph[0], posFormat)} - ${hoverLabelText(pa.ticks, ph[1], posFormat)}`
    : hoverLabelText(pa.ticks, ph[0], posFormat))
  return {
    trace: t,
    index: di.i,
    distance: found.distance,
    spikeDistance,
    ...(isH
      ? { x0: sizePx, x1: sizePx, y0: pos0, y1: pos1, xLabelVal: valueL, yLabelVal: di.p, ySpike: posSpike, ...logged && { xLabel: logged.label, xData: logged.data }, ...posLabel !== undefined && { yLabel: posLabel } }
      : { x0: pos0, x1: pos1, y0: sizePx, y1: sizePx, xLabelVal: di.p, yLabelVal: valueL, xSpike: posSpike, ...logged && { yLabel: logged.label, yData: logged.data }, ...posLabel !== undefined && { xLabel: posLabel } }),
    color: barTraceColor(t),
    text: fillText(t, di.i),
  }
}

/** plotly: heatmap/hover.ts — the cell under the pointer (in any hover mode), labeled at its value's position (its
 *  center, or `x` / `y` where they give centers) with `x: …<br>y: …<br>z: …`. */
function heatmapHover(t: HoverHeatmapTrace, xa: HoverAxis, ya: HoverAxis, xval: number, yval: number, pd: PointData): RawPoint | null {
  const { x, y, z, xc, yc } = t.calc
  const cell = t.cell(t.calc, l2c(xa, xval), l2c(ya, yval))
  if (!cell) return null
  const [ny, nx] = cell
  let { x0, x1, y0, y1 } = cellPx(t, xa, ya, cell)
  let xl = xc ? xc[nx] : (x[nx] + x[nx + 1]) / 2
  let yl = yc ? yc[ny] : (y[ny] + y[ny + 1]) / 2
  if (xa.type === 'category') xl = x[nx]
  if (ya.type === 'category') yl = y[ny]
  if (t.zsmooth) {
    x0 = x1 = c2p(xa, xl)
    y0 = y1 = c2p(ya, yl)
  }
  const zVal = z[ny]?.[nx]
  if (zVal === undefined && !t.hoverongaps) return null
  const at = (grid: Datum[][] | undefined) => Array.isArray(grid) && Array.isArray(grid[ny]) ? grid[ny][nx] : undefined
  const v = Array.isArray(t.cellHovertext) && Array.isArray(t.cellHovertext[ny]) ? at(t.cellHovertext) : at(t.cellText)
  const n = max(0, ...z.map(r => r.length))
  // plotly's dummy z axis: linear, over the color range
  const zAxis: TickState = {
    type: 'linear', letter: 'y', range: t.zrange, dtick: 1, tick0: 0, tickround: 0, tickexponent: 0,
    exponentformat: 'B', separatethousands: false, minexponent: 3, tickmode: 'auto',
  }
  return {
    trace: t,
    index: ny * n + nx,
    cell: [ny, nx],
    distance: pd.maxHoverDistance,
    spikeDistance: pd.maxSpikeDistance,
    x0,
    x1,
    y0,
    y1,
    xLabelVal: c2l(xa, xl),
    yLabelVal: c2l(ya, yl),
    ...xa.type === 'log' && { xData: xl },
    ...ya.type === 'log' && { yData: yl },
    color: t.color,
    text: v || v === 0 ? String(v) : undefined,
    zLabelVal: zVal,
    zLabel: hoverLabelText(zAxis, zVal ?? NaN, t.zhoverformat),
  }
}

/** Calcdata → px along an axis (log axes: calcdata is the data) */
const c2l = (ax: HoverAxis, v: number) => ax.type === 'log' ? (v > 0 ? Math.log10(v) : NaN) : v
const c2p = (ax: HoverAxis, v: number) => l2p(ax, c2l(ax, v))

/** A heatmap cell's bounds, px from its axes' starts */
function cellPx(t: HoverHeatmapTrace, xa: HoverAxis, ya: HoverAxis, [ny, nx]: readonly [number, number]) {
  const { x, y } = t.calc
  return { x0: c2p(xa, x[nx]), x1: c2p(xa, x[nx + 1]), y0: c2p(ya, y[ny]), y1: c2p(ya, y[ny + 1]) }
}

// ---------------------------------------------------------------------------
// Heatmap cells: the outlines' boxes, and the keyboard's steps

export interface CellBox { x: number, y: number, width: number, height: number }

/** A cell's trace, when it's a heatmap's (with cells: not `zsmooth`) and has that cell */
function cellTrace(model: HoverModel, ref: CellRef): HoverHeatmapTrace | null {
  const t = model.traces.find(t => t.index === ref.trace)
  if (t?.kind !== 'heatmap' || t.zsmooth) return null
  const [ny, nx] = ref.cell
  return ny >= 0 && nx >= 0 && ny < t.calc.y.length - 1 && nx < t.calc.x.length - 1 ? t : null
}

/** A heatmap cell's box on the figure (px), clipped to its panel; `null` out of view, or for a cell the trace doesn't
 *  have (`zsmooth`: none) */
export function cellBox(model: HoverModel, ref: CellRef): CellBox | null {
  const t = cellTrace(model, ref)
  if (!t) return null
  const xa = xAxisOf(model, t)
  const ya = yAxisOf(model, t)
  const b = cellPx(t, xa, ya, ref.cell)
  const [x0, x1] = [max(min(b.x0, b.x1), 0), min(max(b.x0, b.x1), xa.length)]
  const [y0, y1] = [max(min(b.y0, b.y1), 0), min(max(b.y0, b.y1), ya.length)]
  if (!(x1 > x0 && y1 > y0)) return null
  return { x: xa.offset + x0, y: ya.offset + y0, width: x1 - x0, height: y1 - y0 }
}

/** The panel of the first heatmap with cells: where the keyboard's tab stop goes */
export function cellsPanel(model: HoverModel): CellBox | null {
  const t = model.traces.find(t => t.kind === 'heatmap' && !t.zsmooth)
  if (!t) return null
  const xa = xAxisOf(model, t)
  const ya = yAxisOf(model, t)
  return { x: xa.offset, y: ya.offset, width: xa.length, height: ya.length }
}

/** A heatmap's cross (`hovercross`), on the figure (px): the veil over its cells but the row and column (`fade`, its
 *  opacity); the row's and column's cells drawn over them (`widen`: grown across, over their neighbors; `brighten`:
 *  lightened); `outline`'s rails along their edges; the bands they carry to the other panels on its axes (the column
 *  down those on its x axis, the row along those on its y axis; widened as the cells are); and the points there
 *  (`points`: each other scatter trace's on those axes, nearest the column's (row's) middle) */
export interface HoverCross {
  veil: (CellBox & { opacity: number })[]
  cells: (CellBox & { color: string, part: 'row' | 'column' })[]
  rails: { x1: number, y1: number, x2: number, y2: number, width: number }[]
  bands: CellBox[]
  points: PointRef[]
}

/** Where a cross is: a heatmap cell, another trace's point (`x` / `y`: px from its axes' starts), or a heatmap's row
 *  and / or column (`heatmap`: its trace; a row's band on the y axis's labels) */
export type CrossAt = { cell: CellRef } | { trace: number, x: number, y: number } | { heatmap: number, row?: number, column?: number }

/** A hover's cross: at its heatmap cell, else at its first other point */
export function hoverCrossAt(result: HoverResult | null): CrossAt | null {
  if (!result) return null
  const cell = result.points.find(p => p.cell && p.trace.kind === 'heatmap')
  if (cell) return { cell: { trace: cell.trace.index, cell: cell.cell! } }
  const point = result.points.find(p => p.trace.kind !== 'heatmap' && p.index !== null)
  return point ? { trace: point.trace.index, x: point.xAnchor, y: point.yAnchor } : null
}

/** A pinned point's cross: at its mark (a scatter trace's; `null` out of view) */
export function pointCrossAt(model: HoverModel, ref: PointRef): CrossAt | null {
  const c = pointCenter(model, ref)
  const t = model.traces.find(t => t.index === ref.trace)
  return c && t ? { trace: ref.trace, x: c.x - xAxisOf(model, t).offset, y: c.y - yAxisOf(model, t).offset } : null
}

/** The band (index) of `edges` (a heatmap's cell bounds, calcdata) that `px` (along their axis) is in */
export function bandAt(ax: HoverAxis, edges: readonly number[], px: number): number | null {
  for (let i = 0; i + 1 < edges.length; i++) {
    const [a, b] = [c2p(ax, edges[i]), c2p(ax, edges[i + 1])]
    if (px >= min(a, b) && px < max(a, b)) return i
  }
  return null
}

/** A heatmap's band (`edges[i]` to `edges[i + 1]`, calcdata) on its axis (px from the axis's start), in view; `null`
 *  out of it */
export function bandSpan(ax: HoverAxis, edges: readonly number[], i: number): [number, number] | null {
  const [a, b] = [c2p(ax, edges[i]), c2p(ax, edges[i + 1])]
  const [lo, hi] = [max(min(a, b), 0), min(max(a, b), ax.length)]
  return hi > lo ? [lo, hi] : null
}

/** A scatter trace's point nearest the middle of `[lo, hi)` (px from its axis's start, along x or y), within it */
function pointIn(model: HoverModel, t: HoverScatterTrace, letter: 'x' | 'y', lo: number, hi: number): PointRef | null {
  const ax = letter === 'x' ? xAxisOf(model, t) : yAxisOf(model, t)
  const vs = letter === 'x' ? t.x : t.y
  const mid = (lo + hi) / 2
  let [best, nearest] = [-1, Infinity]
  for (let k = 0; k < vs.length; k++) {
    const v = vs[k]
    if (v === undefined || t.x[k] === undefined || t.y[k] === undefined) continue
    const px = l2p(ax, v)
    if (px >= lo && px < hi && abs(px - mid) < nearest) [best, nearest] = [k, abs(px - mid)]
  }
  if (best < 0) return null
  const index = t.stack ? t.stack.i[best] : best
  return index === null ? null : { trace: t.index, index }
}

/** How a cross is drawn: with its veil (default), and its rows' and columns' cells even with neither `widen` nor
 *  `brighten` (over another cross's veil, its own off) */
export interface CrossDraw { veil?: boolean, cells?: boolean }

/** A heatmap's (with `hovercross`) rows and columns crossed: `rows` / `cols` (z's first / second index), into `out`.
 *  Adjacent ones are a run, which widens as a whole (its outer edges out, by `widen`), its rails along those; the veil
 *  is over the cells in none of them. Returns the runs in view (px from the axes' starts), along x and along y */
export function crossBands(model: HoverModel, t: HoverHeatmapTrace, rows: readonly number[], cols: readonly number[], out: HoverCross, draw: CrossDraw = {}): { cols: [number, number][], rows: [number, number][] } {
  const runs = { cols: [] as [number, number][], rows: [] as [number, number][] }
  const st = t.cross
  if (!st) return runs
  const [xa, ya] = [xAxisOf(model, t), yAxisOf(model, t)]
  const { x, y, z } = t.calc
  const ext = [bandSpanOf(xa, x[0], x[x.length - 1]), bandSpanOf(ya, y[0], y[y.length - 1])] as const
  if (!ext[0] || !ext[1]) return runs
  // each index's span in view, and the runs of adjacent ones (each member: its span, and whether it's at either end)
  type Member = { i: number, s: [number, number], first: boolean, last: boolean }
  const grouped = (ax: HoverAxis, edges: readonly number[], is: readonly number[], n: number): { members: Member[], span: [number, number] }[] => {
    const sorted = [...new Set(is)].filter(i => i >= 0 && i < n).sort((a, b) => a - b)
    const out: { members: Member[], span: [number, number] }[] = []
    let run: number[] = []
    const flush = () => {
      const ms = run.flatMap(i => { const s = bandSpan(ax, edges, i); return s ? [{ i, s }] : [] })
      run = []
      if (!ms.length) return
      const [lo, hi] = [min(...ms.map(m => m.s[0])), max(...ms.map(m => m.s[1]))]
      out.push({ members: ms.map(m => ({ ...m, first: m.s[0] === lo, last: m.s[1] === hi })), span: [lo, hi] })
    }
    for (const i of sorted) {
      if (run.length && i !== run[run.length - 1] + 1) flush()
      run.push(i)
    }
    flush()
    return out
  }
  const colRuns = st.column ? grouped(xa, x, cols, x.length - 1) : []
  const rowRuns = st.row ? grouped(ya, y, rows, y.length - 1) : []
  if (!colRuns.length && !rowRuns.length) return runs
  runs.cols = colRuns.map(r => r.span)
  runs.rows = rowRuns.map(r => r.span)
  const { veil, cells, rails, bands } = out
  // (the cells' extent cut at the runs: each piece in none is veiled)
  const pieces = (e: [number, number], cuts: [number, number][]): [number, number, boolean][] => {
    const ps: [number, number, boolean][] = []
    let at = e[0]
    for (const [lo, hi] of [...cuts].sort((a, b) => a[0] - b[0])) {
      if (lo > at) ps.push([at, lo, false])
      ps.push([max(lo, at), hi, true])
      at = max(at, hi)
    }
    if (e[1] > at) ps.push([at, e[1], false])
    return ps
  }
  if (st.fade && draw.veil !== false) {
    for (const [x0, x1, inCol] of pieces(ext[0], runs.cols)) {
      for (const [y0, y1, inRow] of pieces(ext[1], runs.rows)) {
        if (!inCol && !inRow && x1 > x0 && y1 > y0) veil.push({ x: xa.offset + x0, y: ya.offset + y0, width: x1 - x0, height: y1 - y0, opacity: st.fade })
      }
    }
  }
  const [xg, yg] = st.gap
  // (a member's span: a run's ends grown by `widen`, within the axis; a cell's own box is inset by half its gap)
  const grown = (ax: HoverAxis, m: Member, gap: number): [number, number] =>
    [m.first ? max(m.s[0] + gap / 2 - st.widen / 2, 0) : m.s[0] + gap / 2, m.last ? min(m.s[1] - gap / 2 + st.widen / 2, ax.length) : m.s[1] - gap / 2]
  if (st.widen || st.brighten || draw.cells) {
    const white = { r: 255, g: 255, b: 255, a: 1 }
    const colored = (v: number) => {
      const c = st.color(v)
      const rgba = st.brighten ? parseColor(c) : null
      return rgba ? toRgbString(mix(rgba, { ...white, a: rgba.a }, 100 * st.brighten)) : c
    }
    // (the rows' cells, then the columns' over them)
    for (const run of rowRuns) {
      for (const m of run.members) {
        const [y0, y1] = grown(ya, m, yg)
        for (let c = 0; c + 1 < x.length; c++) {
          const v = z[m.i][c], s = bandSpan(xa, x, c)
          if (v === undefined || !s) continue
          const [x0, x1] = [s[0] + xg / 2, s[1] - xg / 2]
          if (x1 > x0 && y1 > y0) cells.push({ x: xa.offset + x0, y: ya.offset + y0, width: x1 - x0, height: y1 - y0, color: colored(v), part: 'row' })
        }
      }
    }
    for (const run of colRuns) {
      for (const m of run.members) {
        const [x0, x1] = grown(xa, m, xg)
        for (let r = 0; r + 1 < y.length; r++) {
          const v = z[r][m.i], s = bandSpan(ya, y, r)
          if (v === undefined || !s) continue
          const [y0, y1] = [s[0] + yg / 2, s[1] - yg / 2]
          if (x1 > x0 && y1 > y0) cells.push({ x: xa.offset + x0, y: ya.offset + y0, width: x1 - x0, height: y1 - y0, color: colored(v), part: 'column' })
        }
      }
    }
  }
  // (a run's outer edges: its ends' spans (on screen: a reversed axis's first index is its far end), grown)
  const outer = (ax: HoverAxis, run: { members: Member[] }, gap: number): [number, number] =>
    [grown(ax, run.members.find(m => m.first)!, gap)[0], grown(ax, run.members.find(m => m.last)!, gap)[1]]
  if (st.outline) {
    const o = st.outline
    for (const run of colRuns) {
      const at = outer(xa, run, xg)
      for (const px of [at[0] - o / 2, at[1] + o / 2]) rails.push({ x1: xa.offset + px, y1: ya.offset + ext[1][0], x2: xa.offset + px, y2: ya.offset + ext[1][1], width: o })
    }
    for (const run of rowRuns) {
      const at = outer(ya, run, yg)
      for (const py of [at[0] - o / 2, at[1] + o / 2]) rails.push({ x1: xa.offset + ext[0][0], y1: ya.offset + py, x2: xa.offset + ext[0][1], y2: ya.offset + py, width: o })
    }
  }
  // (the bands: the runs' bounds, grown by `widen`, down the other panels on its x axis, along those on its y axis)
  const band = (ax: HoverAxis, b: [number, number]): [number, number] => [max(b[0] - st.widen / 2, 0), min(b[1] + st.widen / 2, ax.length)]
  for (const s of model.subplots) {
    if (s.xaxis === t.xaxis && s.yaxes.includes(t.yaxis)) continue
    if (s.xaxis === t.xaxis) {
      const pa = axisById(model, s.yaxes[0])
      for (const b of runs.cols.map(r => band(xa, r))) bands.push({ x: xa.offset + b[0], y: pa.offset, width: b[1] - b[0], height: pa.length })
    }
    if (s.yaxes.includes(t.yaxis)) {
      const pa = axisById(model, s.xaxis)
      for (const b of runs.rows.map(r => band(ya, r))) bands.push({ x: pa.offset, y: ya.offset + b[0], width: pa.length, height: b[1] - b[0] })
    }
  }
  return runs
}

/** A heatmap's extent on an axis (px from its start), in view */
function bandSpanOf(ax: HoverAxis, a: number, b: number): [number, number] | null {
  const [pa, pb] = [c2p(ax, a), c2p(ax, b)]
  const [lo, hi] = [max(min(pa, pb), 0), min(max(pa, pb), ax.length)]
  return hi > lo ? [lo, hi] : null
}

/** The cross at a heatmap cell with `hovercross`, at a heatmap's row or column, or (at another trace's point) on the
 *  heatmaps with one on its axes, at the cells there (a line's under a heatmap: the column at its x). `null` with none,
 *  or out of view */
export function hoverCross(model: HoverModel, at: CrossAt | null, draw: CrossDraw = {}): HoverCross | null {
  if (!at) return null
  const of = 'trace' in at ? model.traces.find(t => t.index === at.trace) : null
  const crossed = model.traces.flatMap(t => {
    if (t.kind !== 'heatmap' || t.zsmooth || !t.cross) return []
    const [xa, ya] = [xAxisOf(model, t), yAxisOf(model, t)]
    if ('cell' in at) return at.cell.trace === t.index ? [{ t, row: at.cell.cell[0], column: at.cell.cell[1] }] : []
    if ('heatmap' in at) return at.heatmap === t.index ? [{ t, row: at.row ?? null, column: at.column ?? null }] : []
    if (!of) return []
    const column = t.cross.column && t.xaxis === of.xaxis ? bandAt(xa, t.calc.x, at.x) : null
    const row = t.cross.row && t.yaxis === of.yaxis ? bandAt(ya, t.calc.y, at.y) : null
    return [{ t, row, column }]
  })
  const cross: HoverCross = { veil: [], cells: [], rails: [], bands: [], points: [] }
  for (const { t, row, column } of crossed) {
    const runs = crossBands(model, t, row === null ? [] : [row], column === null ? [] : [column], cross, draw)
    // (the other traces' points in the column (row): not the one the cross is at)
    const [col, rw] = [runs.cols[0], runs.rows[0]]
    for (const u of model.traces) {
      if (u.kind !== 'scatter' || ('trace' in at && u.index === at.trace)) continue
      const p = col && u.xaxis === t.xaxis ? pointIn(model, u, 'x', col[0], col[1]) : rw && u.yaxis === t.yaxis ? pointIn(model, u, 'y', rw[0], rw[1]) : null
      if (p && !cross.points.some(q => q.trace === p.trace && q.index === p.index)) cross.points.push(p)
    }
  }
  const { veil, cells, rails, bands } = cross
  return veil.length || cells.length || rails.length || bands.length ? cross : null
}

/** A scatter point's center on the figure (px), and its color; `null` out of view, or for a point that isn't a scatter
 *  trace's (a bar's, a cell) */
export function pointCenter(model: HoverModel, ref: PointRef): { x: number, y: number, color: string } | null {
  const t = model.traces.find(t => t.index === ref.trace)
  if (t?.kind !== 'scatter') return null
  // (stacked: `x` / `y` are in x order)
  const i = t.stack ? t.stack.i.indexOf(ref.index) : ref.index
  const [x, y] = [t.x[i], t.y[i]]
  if (x === undefined || y === undefined) return null
  const xa = xAxisOf(model, t)
  const ya = yAxisOf(model, t)
  const [xc, yc] = [l2p(xa, x), l2p(ya, y)]
  if (!(xc >= 0 && xc <= xa.length && yc >= 0 && yc <= ya.length)) return null
  return { x: xa.offset + xc, y: ya.offset + yc, color: Array.isArray(t.color) ? t.color[i] : t.color }
}

export type CellStep = 'left' | 'right' | 'up' | 'down'

/** Whether a hover there finds the cell: one with a value, or any with `hoverongaps` */
const hoverable = (t: HoverHeatmapTrace, [ny, nx]: readonly [number, number]) => t.hoverongaps || t.calc.z[ny]?.[nx] !== undefined

/** The cell an arrow key steps to from one in view: the next that hovers, that way on screen; `null` past the last in
 *  view */
export function stepCell(model: HoverModel, from: CellRef, step: CellStep): CellRef | null {
  const t = cellTrace(model, from)
  if (!t) return null
  const { x, y } = t.calc
  const horizontal = step === 'left' || step === 'right'
  // (which way the index runs on screen: right along x, down along y)
  const ax = horizontal ? xAxisOf(model, t) : yAxisOf(model, t)
  const bounds = horizontal ? x : y
  const runs = c2p(ax, bounds[bounds.length - 1]) - c2p(ax, bounds[0])
  const d = (step === 'right' || step === 'down') === runs > 0 ? 1 : -1
  let [ny, nx] = from.cell
  for (;;) {
    if (horizontal) nx += d
    else ny += d
    const ref: CellRef = { trace: from.trace, cell: [ny, nx] }
    // (out of view, or past the trace's last: so is every cell after it)
    if (!cellBox(model, ref)) return null
    if (hoverable(t, ref.cell)) return ref
  }
}

/** Where the keyboard starts with nothing hovered or pinned: the cell in the middle of the first heatmap's panel (or
 *  the next one that hovers) */
export function middleCell(model: HoverModel): CellRef | null {
  const t = model.traces.find((t): t is HoverHeatmapTrace => t.kind === 'heatmap' && !t.zsmooth)
  if (!t) return null
  const mid = (ax: HoverAxis) => l2c(ax, p2l(ax, ax.length / 2))
  const cell = t.cell(t.calc, mid(xAxisOf(model, t)), mid(yAxisOf(model, t)))
  if (!cell) return null
  const ref: CellRef = { trace: t.index, cell }
  if (hoverable(t, cell)) return ref
  for (const s of ['right', 'left', 'up', 'down'] as const) {
    const next = stepCell(model, ref, s)
    if (next) return next
  }
  return null
}

// ---------------------------------------------------------------------------
// cleanPoint

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

/** plotly `Lib.castOption`: a trace's value, or its point's where it's an array (a heatmap cell's `[row][column]`). */
function pointOption<T>(v: T | readonly T[] | undefined, p: { index: number | null, cell?: [number, number] }): T | undefined {
  if (!Array.isArray(v)) return v as T | undefined
  if (p.index === null) return undefined
  if (!p.cell) return v[p.index]
  const row = v[p.cell[0]]
  return Array.isArray(row) ? row[p.cell[1]] : undefined
}

/** plotly: fx/hover.ts#cleanPoint (our trace types: no error bars). */
function cleanPoint(p: RawPoint, model: HoverModel): HoverPoint {
  const t = p.trace
  const [xa, ya] = [xAxisOf(model, t), yAxisOf(model, t)]
  const hl = t.hoverlabel
  const orientation = t.kind === 'bar' ? t.orientation : undefined
  const posref = model.hovermode === 'closest' && orientation === 'h'
    ? xa.offset + (p.x0 + p.x1) / 2
    : ya.offset + (p.y0 + p.y1) / 2
  const out: HoverPoint = {
    trace: t,
    index: p.index,
    x0: clamp(p.x0, 0, xa.length),
    x1: clamp(p.x1, 0, xa.length),
    y0: clamp(p.y0, 0, ya.length),
    y1: clamp(p.y1, 0, ya.length),
    xAnchor: p.xSpike ?? (p.x0 + p.x1) / 2,
    yAnchor: p.ySpike ?? (p.y0 + p.y1) / 2,
    distance: p.distance,
    spikeDistance: p.spikeDistance,
    xSpike: p.xSpike,
    ySpike: p.ySpike,
    posref,
    color: p.color,
    xLabelVal: p.xLabelVal,
    yLabelVal: p.yLabelVal,
    xLabel: p.xLabel ?? hoverLabelText(xa.ticks, p.xLabelVal, t.xhoverformat || xa.hoverformat),
    yLabel: p.yLabel ?? hoverLabelText(ya.ticks, p.yLabelVal, t.yhoverformat || ya.hoverformat),
    xVal: p.xData ?? c2d(xa, p.xLabelVal),
    yVal: p.yData ?? c2d(ya, p.yLabelVal),
    ...p.cell && { cell: p.cell, zLabelVal: p.zLabelVal, zLabel: p.zLabel ?? (p.zLabelVal === undefined ? undefined : String(p.zLabelVal)) },
    name: t.name,
    text: p.text,
    hoverinfo: t.hoverinfo,
    hovertemplate: pointOption(t.hovertemplate, p),
    bgcolor: hl.bgcolor || undefined,
    borderColor: hl.bordercolor || undefined,
    fontFamily: hl.font.family || undefined,
    fontSize: hl.font.size || undefined,
    fontColor: hl.font.color || undefined,
    nameLength: hl.namelength,
    textAlign: hl.align,
  }
  const infomode = t.hoverinfo
  if (infomode && infomode !== 'all') {
    const flags = infomode.split('+')
    if (!flags.includes('x')) out.xLabel = undefined
    if (!flags.includes('y')) out.yLabel = undefined
    if (!flags.includes('z')) out.zLabel = undefined
    if (!flags.includes('text')) out.text = undefined
    if (!flags.includes('name')) out.name = undefined
  }
  return out
}

// ---------------------------------------------------------------------------
// _hover

const isUnified = (m: HoverMode) => m === 'x unified' || m === 'y unified'

/** plotly: fx/hover.ts#orderRangePoints — bars (range points) after points. */
function orderRangePoints(points: HoverPoint[]): HoverPoint[] {
  return [...points.filter(p => p.trace.kind !== 'bar'), ...points.filter(p => p.trace.kind === 'bar')]
}

/** plotly: fx/hover.ts#sortHoverData — by distance (`Array#sort` is stable, as plotly relies on), the hovered
 *  panel's points first when `first` (its main subplot, under `hoversubplots: 'axis'`) is given. */
function sortHoverData(points: HoverPoint[], first: string | null): HoverPoint[] {
  const byDistance = (ps: HoverPoint[]) => ps.sort((a, b) => a.distance - b.distance)
  const inSubplot = points.filter(p => subplotOf(p.trace) === first)
  return orderRangePoints([...byDistance(inSubplot), ...byDistance(points.filter(p => subplotOf(p.trace) !== first))])
}

type SpikeSource = Pick<HoverPoint, 'x0' | 'x1' | 'y0' | 'y1' | 'xSpike' | 'ySpike' | 'spikeDistance' | 'trace' | 'index' | 'color'>

function fillSpikePoint(p: SpikeSource | null, axes: 'x' | 'y'): SpikePoint | null {
  if (!p) return null
  return {
    axes,
    x: p.xSpike !== undefined ? p.xSpike : (p.x0 + p.x1) / 2,
    y: p.ySpike !== undefined ? p.ySpike : (p.y0 + p.y1) / 2,
    spikeDistance: p.spikeDistance,
    curveNumber: p.trace.index,
    xaxis: p.trace.xaxis,
    yaxis: p.trace.yaxis,
    color: p.color,
    pointNumber: p.index,
  }
}

/** plotly: fx/hover.ts#selectClosestPoint — under `hoversubplots: 'axis'` (`first`), only the hovered panel's points
 *  get spikes. */
function selectClosestPoint(points: HoverPoint[], spikedistance: number, spikeOnWinning: boolean, first: string | null): HoverPoint | null {
  let result: HoverPoint | null = null
  let minDistance = Infinity
  points.forEach((p, i) => {
    if (first && subplotOf(p.trace) !== first) return
    const d = spikeOnWinning && i === 0 ? -Infinity : p.spikeDistance
    if (d <= minDistance && d <= spikedistance) {
      result = p
      minDistance = d
    }
  })
  return result
}

/**
 * Hover at `pointer` (absolute SVG pixels). `null` when the pointer is off the plot area or hover
 * is disabled (plotly unhovers). Otherwise the hovered points (possibly none) and spike points.
 */
export function hoverPoints(model: HoverModel, pointer: { x: number, y: number }): HoverResult | null {
  const hovermode = model.hovermode
  if (!hovermode) return null
  // the panel under the pointer (plotly: the subplot whose drag cover has it); `xpx` / `ypx` are from its left / top,
  // on every panel searched (plotly `p2c(xaArray, xpx)`)
  const inside = (ax: HoverAxis, v: number) => v >= ax.offset && v <= ax.offset + ax.length
  const panel = model.subplots.find(p => inside(axisById(model, p.xaxis), pointer.x) && inside(axisById(model, p.yaxes[0]), pointer.y))
  if (!panel) return null
  const xa = axisById(model, panel.xaxis)
  const ya = axisById(model, panel.yaxes[0])
  const xpx = pointer.x - xa.offset
  const ypx = pointer.y - ya.offset
  const keys = (p: HoverModel['subplots'][number]) => p.yaxes.map(y => `${p.xaxis}${y}`)
  // plotly `hoversubplots`: the panel's main subplot (`'single'`), with those overlaying it (`'overlaying'`), and in `x`
  // modes every panel along its x axis (`'axis'`: its `_subplotsWith`)
  const searched = new Set(
    model.hoversubplots === 'single' ? keys(panel).slice(0, 1)
      : model.hoversubplots === 'axis' && hovermode.charAt(0) === 'x' ? model.subplots.filter(p => p.xaxis === panel.xaxis).flatMap(keys)
        : keys(panel),
  )
  const traces = model.traces.filter(t => searched.has(subplotOf(t)))
  /** plotly `firstYaxis`: set only under `'axis'` (in `x` / `y` modes), where the hovered panel's points sort first. */
  const first = model.hoversubplots === 'axis' && hovermode !== 'closest' ? keys(panel)[0] : null
  const xval = p2l(xa, xpx)
  const hoverdistance = model.hoverdistance === -1 ? Infinity : model.hoverdistance
  const spikedistance = model.spikedistance === -1 ? Infinity : model.spikedistance
  const mode1: Mode1 = isUnified(hovermode) ? hovermode.charAt(0) as Mode1 : hovermode as Mode1

  let hoverData: HoverPoint[] = []
  let distance = Infinity
  let vLinePoint: SpikePoint | null = null
  let hLinePoint: SpikePoint | null = null
  const hasSpikeSnap = (ax: HoverAxis) => !!ax.spikes && ax.spikes.snap !== 'hovered data'

  const search = (t: HoverTrace, xv: number, yv: number, mode: Mode1, pd: PointData, finiteRange: boolean) =>
    t.kind === 'scatter' ? scatterHover(t, xAxisOf(model, t), yAxisOf(model, t), xv, yv, mode, pd)
      : t.kind === 'heatmap' ? heatmapHover(t, xAxisOf(model, t), yAxisOf(model, t), xv, yv, pd)
        : barHover(t, xAxisOf(model, t), yAxisOf(model, t), xv, yv, mode, pd, finiteRange)

  const findHoverPoints = (custom?: [number, number]) => {
    for (const t of traces) {
      const traceXa = xAxisOf(model, t)
      const traceYa = yAxisOf(model, t)
      const [xv, yv] = custom ?? [p2l(traceXa, xpx), p2l(traceYa, ypx)]
      const before = hoverData.length
      if (hoverdistance !== 0) {
        const pd: PointData = { distance: min(distance, hoverdistance), maxHoverDistance: hoverdistance, maxSpikeDistance: spikedistance }
        const p = search(t, xv, yv, mode1, pd, true)
        if (p && isNum(p.x0) && isNum(p.y0)) hoverData.push(cleanPoint(p, model))
      }
      if (hovermode === 'closest' && hoverData.length > before) {
        hoverData.splice(0, before)
        distance = hoverData[0].distance
      }
      // spikes for traces nothing hovers (only with `spikesnap` other than 'hovered data')
      if (spikedistance !== 0 && hoverData.length === 0 && (hasSpikeSnap(traceXa) || hasSpikeSnap(traceYa))) {
        const pd: PointData = { distance: spikedistance, maxHoverDistance: hoverdistance, maxSpikeDistance: spikedistance }
        // (plotly uses these points as `hoverPoints` returns them: no `cleanPoint` clamping)
        const raw = search(t, xv, yv, 'closest', pd, false)
        const cp = raw && raw.spikeDistance <= spikedistance ? raw : null
        if (cp && isNum(cp.x0) && isNum(cp.y0)) {
          if (hasSpikeSnap(traceXa)) {
            const v = fillSpikePoint(cp, 'x')!
            if (!vLinePoint || vLinePoint.spikeDistance > v.spikeDistance) vLinePoint = v
          }
          if (hasSpikeSnap(traceYa)) {
            const h = fillSpikePoint(cp, 'y')!
            if (!hLinePoint || hLinePoint.spikeDistance > h.spikeDistance) hLinePoint = h
          }
        }
      }
    }
  }

  findHoverPoints()
  hoverData = sortHoverData(hoverData, first)

  const spikeOnWinning = mode1 !== 'closest' && !!hoverData[0] && hoverData[0].trace.kind === 'scatter'
  if (spikedistance !== 0 && hoverData.length) {
    hLinePoint = fillSpikePoint(selectClosestPoint(hoverData.filter(p => !!yAxisOf(model, p.trace).spikes), spikedistance, spikeOnWinning, first), 'y')
    vLinePoint = fillSpikePoint(selectClosestPoint(hoverData.filter(p => !!xAxisOf(model, p.trace).spikes), spikedistance, spikeOnWinning, first), 'x')
  }

  if (hoverData.length && mode1 !== 'closest') {
    // compare mode (`x`, and unified via its first letter): every trace at the winner's position
    const winning = hoverData[0]
    const initLen = 1
    hoverData = [winning]
    // plotly `getCoord`: the winner's `xVal`/`yVal` back to linear (dates round-trip a date string)
    const coord = (ax: HoverAxis, v: number) => ax.type === 'date' ? dateToMs(msToDate(v)) : v
    const winX = coord(xAxisOf(model, winning.trace), winning.xLabelVal!)
    const winY = coord(yAxisOf(model, winning.trace), winning.yLabelVal!)
    findHoverPoints([winX, winY])
    const finalPoints: HoverPoint[] = []
    const seen = new Map<number, number>()
    const insert = (p: HoverPoint) => {
      const key = p.trace.index
      const id = seen.get(key)
      if (id === undefined) {
        seen.set(key, finalPoints.length + 1)
        finalPoints.push(p)
      } else {
        const oldId = id - 1
        if (oldId > 0 && abs(p.distance) < abs(finalPoints[oldId].distance)) finalPoints[oldId] = p
      }
    }
    for (let k = 0; k < initLen; k++) insert(hoverData[k])
    for (let k = hoverData.length - 1; k > initLen - 1; k--) insert(hoverData[k])
    hoverData = sortHoverData(finalPoints, first)
  }

  return { mode: hovermode, points: hoverData, hLinePoint, vLinePoint, pointer, xval: l2c(xa, xval), yval: l2c(ya, p2l(ya, ypx)) }
}

/** plotly: fx/hover.ts#hoverChanged — whether a new result should emit `onHover`. */
export function hoverChanged(prev: HoverResult | null, next: HoverResult | null): boolean {
  const a = prev?.points ?? []
  const b = next?.points ?? []
  if (!prev?.points.length || a.length !== b.length) return true
  return a.some((p, i) => p.trace.index !== b[i].trace.index || p.index !== b[i].index)
}

/** Event data for a hovered point (plotly `makeEventData` + `appendArrayPointValue` subset). */
export interface HoverEventPoint {
  curveNumber: number
  /** `null` for a point a stack added at another trace's x (as plotly's); absent for a histogram's bin (`binNumber`); a
   *  heatmap cell's `[row, column]`. */
  pointNumber?: number | [number, number] | null
  pointIndex?: number | [number, number] | null
  /** A histogram's: which bin (as plotly's, counted from the first nonempty one), and the indices of the data in it. */
  binNumber?: number
  pointNumbers?: number[]
  pointIndices?: number[]
  x: number | string | undefined
  y: number | string | undefined
  data: Trace
  fullData: { index: number, name: string, type: 'scatter' | 'scattergl' | 'bar' | 'histogram' | 'heatmap' }
  /** A heatmap cell's value. */
  z?: unknown
  customdata?: unknown
  text?: unknown
  hovertext?: unknown
  /** Bars: plotly's `label` (position) and `value` (size). */
  label?: number | string
  value?: number | string
  /** A bar's, with `layout.groupmeans` (pltly): its trailing mean (`window`), else its position's, where there is
   *  one. */
  groupmean?: number
}

/** An emitted event's point: `HoverEventPoint` + where it's drawn. Not a plotly field: plotly events
 *  carry live axis objects (`xaxis.l2p`, `_offset`) to compute it from. */
export interface PlacedEventPoint extends HoverEventPoint {
  /** The point's pixel position, relative to the plot's top-left corner (bars: the bar's end). */
  xpx: number
  ypx: number
}

export function placedEventPoint(p: HoverPoint, model: HoverModel): PlacedEventPoint {
  return { ...eventPoint(p), xpx: xAxisOf(model, p.trace).offset + p.xAnchor, ypx: yAxisOf(model, p.trace).offset + p.yAnchor }
}

export function eventPoint(p: HoverPoint): HoverEventPoint {
  const t = p.trace
  const out: HoverEventPoint = {
    curveNumber: t.index,
    pointNumber: p.index,
    pointIndex: p.index,
    x: p.xVal,
    y: p.yVal,
    data: t.input,
    fullData: { index: t.index, name: t.name, type: t.input.type ?? 'scatter' },
  }
  if (t.kind === 'bar' && t.histogram && p.index !== null) {
    // plotly: histogram/event_data.ts
    const pts = t.histogram.pts[p.index]
    delete out.pointNumber
    delete out.pointIndex
    Object.assign(out, { binNumber: p.index, pointNumbers: pts, pointIndices: pts })
  } else if (t.kind === 'bar') {
    out.label = t.orientation === 'h' ? p.yVal : p.xVal
    out.value = t.orientation === 'h' ? p.xVal : p.yVal
    const mean = p.index === null ? undefined : t.groupmean?.row[p.index]
    if (mean !== undefined) out.groupmean = mean
  }
  // (a heatmap's arrays are `[row][column]`)
  const { cell } = p
  const arr = (v: unknown) => {
    if (!Array.isArray(v) || p.index === null) return undefined
    if (!cell) return v[p.index]
    const row = v[cell[0]]
    return Array.isArray(row) ? row[cell[1]] : undefined
  }
  if (cell) {
    out.pointNumber = out.pointIndex = cell
    // (in a gap: the data's own value, as plotly's `appendArrayPointValue`)
    const z = p.zLabelVal ?? arr((t.input as { z?: unknown }).z)
    if (z !== undefined) out.z = z
  }
  if (t.customdata) {
    const v = arr(t.customdata)
    if (v !== undefined) out.customdata = v
  }
  const text = arr(t.kind === 'heatmap' ? t.cellText : t.text)
  if (text !== undefined) out.text = text
  const hovertext = arr(t.kind === 'heatmap' ? t.cellHovertext : t.hovertext)
  if (hovertext !== undefined) out.hovertext = hovertext
  return out
}
