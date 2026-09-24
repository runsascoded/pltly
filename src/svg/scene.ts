/**
 * Pure layout pass: plotly-subset `{ data, layout }` + pixel size → `Scene` (plain data: plot area,
 * positioned ticks/labels, gridlines, axis lines, and mark geometry in SVG pixels, colors resolved).
 * No DOM, no React; `SvgPlot` renders a `Scene` 1:1.
 *
 * Provenance (tripwire rule; plotly paths are in the `runsascoded/plotly.js` fork's `src/`):
 * - defaults: `plots/layout_attributes.ts` (margins, font), `plots/cartesian/{axis,line_grid,
 *   tick_mark}_defaults.ts`, `plots/cartesian/layout_defaults.ts` (`noGrids` for bar position axes,
 *   grid color from `bgColor`), `traces/scatter/{defaults,line_defaults,marker_defaults}.ts`,
 *   `traces/bar/{defaults,style_defaults,layout_defaults}.ts`, `plots/plots.ts` (`colorCnt`).
 * - calc / autorange: `traces/scatter/calc.ts#calcAxisExpansion` + `#calcMarkerSize` (→ `ppad`),
 *   `bars.ts` (bar `cross_trace_calc`), `autorange.ts`.
 * - pixels: `plots/cartesian/set_convert.ts` (`setScale`, `l2p` rounded to 2 dp),
 *   `plot_api/subroutines.ts#lsInner` (`getLinePosition`, axis line paths),
 *   `plots/cartesian/axes.ts` (`drawOne`: `clipEnds`, `makeTickPath`, `makeLabelFns`,
 *   `drawLabels#positionLabels`, `drawGrid`, `shouldShowZeroLine`, `drawTitle`),
 *   `traces/bar/plot.ts` (`roundWithLine` / `expandToVisible` pixel snapping),
 *   `traces/scatter/line_points.ts` (gap splitting; simplification is not reproduced),
 *   `components/drawing/index.ts#dashStyle`.
 */
import { barCrossTraceCalc, type BarInput, type BarMode, type TickForcing } from './bars'
import { concatExtremes, findExtremes, getAutoRange, type Extremes, type RangeMode } from './autorange'
import { BACKGROUND, DEFAULT_LINE, LIGHT_FRACTION, combine, mix, opacity, parseColor, toRgbString } from './color'
import { validate, UnsupportedFeatureError, type AxisLayout, type BarTrace, type Datum, type Layout, type Report, type ScatterTrace, type Trace } from './schema'
import { dashStyle } from './dash'
import { layoutWithLegend, legendInput, resolveLegend, showsLegend, type LegendScene, type LegendTraceInput, type MeasureText, type ResolvedLegend } from './legend'
import { defaultMeasureText } from './measure'
import { computeTicks, dateToMs, msToDate, type AxisType, type AxisValue } from './ticks'

const { abs, ceil, floor, max, min, round } = Math

// plotly: src/constants/alignment.ts
const LINE_SPACING = 1.3
const MID_SHIFT = 0.35

/** plotly: src/components/color/attributes.ts `defaults` */
export const DEFAULT_COLORWAY = ['#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', '#8c564b', '#e377c2', '#7f7f7f', '#bcbd22', '#17becf']
/** plotly: src/plots/font_attributes.ts / layout_attributes.ts */
export const DEFAULT_FONT = { family: '"Open Sans", verdana, arial, sans-serif', size: 12, color: DEFAULT_LINE }
/** plotly: src/plots/layout_attributes.ts `margin` */
export const DEFAULT_MARGIN = { l: 80, r: 80, t: 100, b: 80 }

/**
 * Theme hooks: colors the layout doesn't set explicitly render as `var(--pltly-*, <plotly default>)`,
 * so CSS can re-theme them (light/dark) without a relayout. Explicit layout colors win.
 */
export const THEME_VARS = {
  paper: '--pltly-paper-bg',
  plot: '--pltly-plot-bg',
  text: '--pltly-text',
  grid: '--pltly-grid',
  line: '--pltly-line',
  zeroline: '--pltly-zeroline',
} as const

const themed = (name: keyof typeof THEME_VARS, fallback: string) => `var(${THEME_VARS[name]}, ${fallback})`

export interface Segment { x1: number, y1: number, x2: number, y2: number }

export interface Stroke { color: string, width: number }

export interface TickLabel {
  /** Anchor point of the first line's baseline (SVG `x`/`y` of the `<text>`). */
  x: number
  y: number
  anchor: 'start' | 'middle' | 'end'
  lines: string[]
}

export interface SceneTick {
  /** Tick value, linear space (ms for dates). */
  value: number
  /** Pixel position along the axis (absolute SVG coordinate). */
  pos: number
  /** Raw label (plotly `<br>` line breaks). */
  text: string
  label: TickLabel | null
}

export interface AxisScene {
  letter: 'x' | 'y'
  type: AxisType
  range: [number, number]
  ticks: SceneTick[]
  /** Tick label font (`null` when `showticklabels: false`). */
  font: { size: number, color: string, family: string } | null
  tickMarks: { segments: Segment[] } & Stroke | null
  grid: { segments: Segment[] } & Stroke | null
  zeroline: { segment: Segment } & Stroke | null
  line: { segment: Segment } & Stroke | null
  title: { text: string, lines: string[], x: number, y: number, rotate: number, font: { size: number, color: string, family: string } } | null
}

export interface BarRect {
  /** Index into the trace's data arrays. */
  i: number
  x: number
  y: number
  width: number
  height: number
  fill: string
}

export interface BarMark {
  kind: 'bar'
  /** Index into `data`. */
  trace: number
  rects: BarRect[]
  line: Stroke
  /** Trace `opacity` (plotly applies it to the trace group). */
  opacity: number
}

export interface ScatterMark {
  kind: 'scatter'
  trace: number
  /** Polyline segments (split at gaps unless `connectgaps`), pixel `[x, y]` points. */
  line: { segments: [number, number][][], dasharray: string } & Stroke | null
  markers: { points: { i: number, x: number, y: number }[], r: number, color: string } | null
  /** Trace `opacity` (plotly applies it to the trace group). */
  opacity: number
}

export interface Scene {
  width: number
  height: number
  paperBg: string
  plotBg: string
  /** Plot area (plotly `_fullLayout._size`). */
  plot: { x: number, y: number, width: number, height: number }
  font: { family: string, size: number, color: string }
  xaxis: AxisScene
  yaxis: AxisScene
  /** Draw order: all bars (plotly's bar layer), then scatter traces. */
  bars: BarMark[]
  scatters: ScatterMark[]
  /** `null` when plotly wouldn't draw a legend. */
  legend: LegendScene | null
}

export interface LayoutSceneOpts {
  width: number
  height: number
  /** Default `true`: unsupported attributes throw. `false`: warn and ignore them. */
  strict?: boolean
  /** Receives warnings when `strict: false` (default `console.warn`). */
  warn?: (msg: string) => void
  /** Text measurement for legend layout (default: canvas `measureText` in a browser). Injected so
   *  `layoutScene` stays pure; tests pass a deterministic stub. */
  measureText?: MeasureText
}

// ---------------------------------------------------------------------------
// Value conversion

function isNum(v: unknown): v is number {
  return typeof v === 'number' && isFinite(v)
}

/** plotly `ax.d2c` for linear/date: missing/invalid → `undefined` (plotly `BADNUM`). */
function d2c(v: Datum, type: AxisType): number | undefined {
  if (v === null || v === undefined || v === '') return undefined
  if (type === 'date') {
    if (typeof v === 'number') return isFinite(v) ? v : undefined
    try { return dateToMs(v) } catch { return undefined }
  }
  const n = typeof v === 'number' ? v : Number(v.trim())
  return isFinite(n) ? n : undefined
}

function isDateString(v: Datum): boolean {
  if (typeof v !== 'string') return false
  try { dateToMs(v); return true } catch { return false }
}

/**
 * Axis type when not given explicitly. Simplified plotly `autotype` (`plots/cartesian/axis_autotype.ts`),
 * which looks at the first trace on the axis: numbers (incl. numeric strings) → linear, date strings
 * → date; anything else would be a category axis, which isn't supported.
 */
function autoType(values: Datum[] | undefined, letter: 'x' | 'y'): AxisType {
  const vals = (values ?? []).filter(v => v !== null && v !== undefined && v !== '')
  if (vals.every(v => typeof v === 'number' || isFinite(Number(v)))) return 'linear'
  if (vals.every(v => typeof v === 'number' || isDateString(v))) return 'date'
  throw new UnsupportedFeatureError(`layout.${letter}axis.type`, 'category axis (non-numeric, non-date values)')
}

/** plotly: set_convert.ts `_l2p` — pixel positions are rounded to 2 decimals. */
function round2(x: number): number {
  return round(x * 100) / 100
}

/** plotly: drawing/index.ts#crispRound (non-static plots) */
function crispRound(lineWidth: number | undefined, dflt: number): number {
  if (!lineWidth || !isNum(lineWidth)) return dflt
  if (lineWidth < 1) return 1
  return round(lineWidth)
}

function splitLines(text: string): string[] {
  return text.split(/<br\s*\/?>/i)
}

// ---------------------------------------------------------------------------
// Resolved traces (plotly supplyDefaults, subset)

interface ResolvedScatter {
  kind: 'scatter'
  index: number
  visible: boolean
  opacity: number
  /** Raw `line.dash` (the legend recomputes the dash array at its own line width). */
  dashName: string
  x: (number | undefined)[]
  y: (number | undefined)[]
  hasLines: boolean
  hasMarkers: boolean
  lineColor: string
  lineWidth: number
  dash: string
  markerColor: string
  markerSize: number
  connectgaps: boolean
}

interface ResolvedBar {
  kind: 'bar'
  index: number
  visible: boolean
  opacity: number
  orientation: 'v' | 'h'
  x: (number | undefined)[]
  y: (number | undefined)[]
  width?: number | number[]
  offset?: number | number[]
  color: string | string[]
  lineColor: string
  lineWidth: number
}

type Resolved = ResolvedScatter | ResolvedBar

interface ResolvedAxis {
  letter: 'x' | 'y'
  input: AxisLayout
  type: AxisType
  color: string
  showgrid: boolean
  gridcolor: string
  gridwidth: number
  zeroline: boolean
  zerolinecolor: string
  zerolinewidth: number
  showline: boolean
  linecolor: string
  linewidth: number | undefined
  ticks: 'outside' | ''
  ticklen: number
  tickwidth: number
  tickcolor: string
  showticklabels: boolean
  tickfont: { size: number, color: string, family: string }
  title: { text: string, font: { size: number, color: string, family: string } } | null
}

/** Coerce-with-default where plotly's `coerce2` semantics apply: returns the input only if set. */
function given<T>(v: T | undefined | null): T | undefined {
  return v === undefined || v === null ? undefined : v
}

function resolveAxis(
  letter: 'x' | 'y',
  input: AxisLayout,
  type: AxisType,
  font: { family: string, size: number, color: string },
  bgColor: string | null,
  showGridDflt: boolean,
): ResolvedAxis {
  // plotly: axis_defaults.ts — `color` defaults '#444'; font color falls back to layout font unless
  // `color` was changed
  const color = input.color ?? DEFAULT_LINE
  const dfltFontColor = input.color !== undefined && input.color !== DEFAULT_LINE ? input.color : font.color
  // plotly: line_grid_defaults.ts
  const lineColorIn = given(input.linecolor)
  const lineWidthIn = given(input.linewidth)
  const showline = input.showline ?? (!!lineColorIn || !!lineWidthIn)
  const gridColorIn = given(input.gridcolor)
  const gridWidthIn = given(input.gridwidth)
  const showgrid = input.showgrid ?? (showGridDflt || !!gridColorIn || !!gridWidthIn)
  let gridcolor = gridColorIn
  if (gridcolor === undefined) {
    const c = parseColor(color)
    if (bgColor === null || !c) {
      if (showgrid) throw new UnsupportedFeatureError(`layout.${letter}axis.gridcolor`, 'default grid color needs hex/rgb/hsl `color` and background colors; set `gridcolor` explicitly')
      gridcolor = ''
    } else {
      gridcolor = toRgbString(mix(c, parseColor(bgColor)!, LIGHT_FRACTION))
    }
    // default grid color is themeable; an explicit axis `color` / background makes it concrete
    if (input.color === undefined && bgColor === 'rgb(255, 255, 255)') gridcolor = themed('grid', gridcolor)
  }
  const zeroColorIn = given(input.zerolinecolor)
  const zeroWidthIn = given(input.zerolinewidth)
  const zeroline = input.zeroline ?? (showGridDflt || !!zeroColorIn || !!zeroWidthIn)
  // plotly: tick_mark_defaults.ts
  const tickLenIn = given(input.ticklen)
  const tickWidthIn = given(input.tickwidth)
  const tickColorIn = given(input.tickcolor)
  const ticks = input.ticks ?? ((tickLenIn || tickWidthIn || tickColorIn) ? 'outside' : '')
  const dfltLine = input.color === undefined ? themed('line', DEFAULT_LINE) : color
  const titleIn = typeof input.title === 'string' ? { text: input.title } : input.title
  const titleText = titleIn?.text
  return {
    letter,
    input,
    type,
    color,
    showgrid,
    gridcolor,
    gridwidth: gridWidthIn ?? 1,
    zeroline,
    zerolinecolor: zeroColorIn ?? (input.color === undefined ? themed('zeroline', DEFAULT_LINE) : color),
    zerolinewidth: zeroWidthIn ?? 1,
    showline,
    linecolor: lineColorIn ?? dfltLine,
    linewidth: showline ? (lineWidthIn ?? 1) : undefined,
    ticks,
    ticklen: tickLenIn ?? 5,
    tickwidth: tickWidthIn ?? 1,
    tickcolor: tickColorIn ?? dfltLine,
    showticklabels: input.showticklabels ?? true,
    tickfont: {
      size: input.tickfont?.size ?? font.size,
      color: input.tickfont?.color ?? dfltFontColor,
      family: input.tickfont?.family ?? font.family,
    },
    title: titleText
      ? {
        text: titleText,
        font: {
          // plotly: lib#bigFont — round(1.2 × font size)
          size: titleIn?.font?.size ?? round(font.size * 1.2),
          color: titleIn?.font?.color ?? dfltFontColor,
          family: titleIn?.font?.family ?? font.family,
        },
      }
      : null,
  }
}

// ---------------------------------------------------------------------------
// Pixel mapping

interface Mapped {
  ax: ResolvedAxis
  range: [number, number]
  offset: number
  length: number
  m: number
  b: number
  /** plotly `ax.l2p` (relative to the axis offset, rounded to 2 dp). */
  l2p: (v: number) => number
  /** Absolute SVG coordinate. */
  abs: (v: number) => number
}

/** plotly: set_convert.ts#setScale (no domain/overlaying) + `_l2p`. */
function mapAxis(ax: ResolvedAxis, range: [number, number], offset: number, length: number): Mapped {
  const [rl0, rl1] = range
  const m = ax.letter === 'y' ? length / (rl0 - rl1) : length / (rl1 - rl0)
  const b = ax.letter === 'y' ? -m * rl1 : -m * rl0
  const l2p = (v: number) => round2(b + m * v)
  return { ax, range, offset, length, m, b, l2p, abs: v => offset + l2p(v) }
}

// ---------------------------------------------------------------------------
// Entry point

export function layoutScene(data: readonly Trace[], layout: Layout, opts: LayoutSceneOpts): Scene {
  const strict = opts.strict ?? true
  const warn = opts.warn ?? ((msg: string) => console.warn(msg))
  const report: Report = strict
    ? (attr, detail) => { throw new UnsupportedFeatureError(attr, detail) }
    : (attr, detail) => warn(`pltly/svg: ignoring unsupported ${attr}${detail ? ` (${detail})` : ''}`)
  validate(data, layout, report)

  const font = {
    family: layout.font?.family ?? DEFAULT_FONT.family,
    size: layout.font?.size ?? DEFAULT_FONT.size,
    color: layout.font?.color ?? themed('text', DEFAULT_FONT.color),
  }
  const colorway = layout.colorway ?? DEFAULT_COLORWAY
  const barmode: BarMode = layout.barmode ?? 'group'

  // plotly: plots.ts#supplyDataDefaults — default colors skip traces with `visible: false`
  let colorCnt = 0
  const typeOf = (t: Trace) => t.type ?? 'scatter'
  const xType = layout.xaxis?.type ?? autoType(firstAxisData(data, 'x'), 'x')
  const yType = layout.yaxis?.type ?? autoType(firstAxisData(data, 'y'), 'y')
  const resolved: Resolved[] = data.map((trace, index) => {
    const dfltColor = colorway[colorCnt % colorway.length]
    if (trace.visible !== false) colorCnt++
    const visible = trace.visible === undefined || trace.visible === true
    if (typeOf(trace) === 'bar') return resolveBar(trace as BarTrace, index, visible, dfltColor, xType, yType)
    return resolveScatter(trace as ScatterTrace, index, visible, dfltColor, xType, yType)
  })

  // Backgrounds (plotly: cartesian/layout_defaults.ts)
  const paperIn = layout.paper_bgcolor
  const plotIn = layout.plot_bgcolor
  const paperBg = paperIn ?? themed('paper', BACKGROUND)
  const plotBg = plotIn ?? themed('plot', BACKGROUND)

  // Size + legend (plotly: plots.ts#doAutoMargin with the legend's margin push; see legend.ts)
  const width = round(opts.width)
  const height = round(opts.height)
  const margin = {
    l: layout.margin?.l ?? DEFAULT_MARGIN.l,
    r: layout.margin?.r ?? DEFAULT_MARGIN.r,
    t: layout.margin?.t ?? DEFAULT_MARGIN.t,
    b: layout.margin?.b ?? DEFAULT_MARGIN.b,
    autoexpand: layout.margin?.autoexpand ?? true,
  }
  let legendResolved: ResolvedLegend | null = null
  if (showsLegend(data, layout)) {
    const inputs = resolved.map(r => legendInput(data[r.index], r.index, r.kind === 'bar'
      ? { kind: 'bar', color: r.color, barLineColor: r.lineColor, barLineWidth: r.lineWidth }
      : { kind: 'scatter', hasLines: r.hasLines, hasMarkers: r.hasMarkers, lineColor: r.lineColor, lineWidth: r.lineWidth, dash: r.dashName, markerColor: r.markerColor, markerSize: r.markerSize }))
      .filter((x): x is LegendTraceInput => x !== null)
    legendResolved = resolveLegend(inputs, layout.legend ?? {}, {
      font,
      paperBg,
      borderDefault: themed('line', DEFAULT_LINE),
      barmode,
    })
  }
  const { gs, legend } = layoutWithLegend(legendResolved, margin, { width, height }, opts.measureText ?? defaultMeasureText(), report)
  const plot = { x: gs.l, y: gs.t, width: gs.w, height: gs.h }

  // Axis defaults (plotly: cartesian/layout_defaults.ts)
  const paperRgba = parseColor(paperIn ?? BACKGROUND)
  const plotRgba = parseColor(plotIn ?? BACKGROUND)
  const bgColor = paperRgba && plotRgba ? toRgbString(combine(plotRgba, paperRgba)) : null
  const noGrid = { x: false, y: false }
  for (const t of resolved) {
    if (t.kind === 'bar') noGrid[t.orientation === 'h' ? 'y' : 'x'] = true
  }
  const xa = resolveAxis('x', layout.xaxis ?? {}, xType, font, bgColor, !noGrid.x)
  const ya = resolveAxis('y', layout.yaxis ?? {}, yType, font, bgColor, !noGrid.y)

  // Calc: per-trace extremes + bar geometry (data units)
  const forcing: Record<'x' | 'y', TickForcing> = { x: {}, y: {} }
  const extremes: Record<'x' | 'y', Extremes[]> = { x: [], y: [] }
  const barResults = new Map<number, ReturnType<typeof barCrossTraceCalc>[number]>()
  const traceExtremes = new Map<number, { x?: Extremes, y?: Extremes }>()
  for (const t of resolved) {
    if (t.kind !== 'scatter' || !t.visible) continue
    // plotly: scatter/calc.ts#calcAxisExpansion — cancels bars' min-dtick forcing on both axes
    forcing.x.minDtick = 0
    forcing.y.minDtick = 0
    const ppad = t.hasMarkers ? max(t.markerSize / 1.6, 3) : 0
    const xPadded = t.hasMarkers
    traceExtremes.set(t.index, {
      x: findExtremes(t.x, { padded: xPadded, ppad: xPadded ? ppad : 0 }, xa.type),
      y: findExtremes(t.y, { padded: true, ppad }, ya.type),
    })
  }
  const barOpts = { mode: barmode, gap: layout.bargap ?? 0.2, groupgap: layout.bargroupgap ?? 0 }
  for (const orientation of ['v', 'h'] as const) {
    const bars = resolved.filter((t): t is ResolvedBar => t.kind === 'bar' && t.visible && t.orientation === orientation)
    const [pa, sa] = orientation === 'v' ? [xa, ya] : [ya, xa]
    const inputs: BarInput[] = bars.map(t => ({
      orientation,
      pos: orientation === 'v' ? t.x : t.y,
      size: orientation === 'v' ? t.y : t.x,
      width: t.width,
      offset: t.offset,
    }))
    const results = barCrossTraceCalc(inputs, barOpts, pa.type, sa.type, forcing[pa.letter])
    results.forEach((r, k) => {
      barResults.set(bars[k].index, r)
      traceExtremes.set(bars[k].index, {
        [pa.letter]: r.posExtremes,
        [sa.letter]: r.sizeExtremes,
      })
    })
  }
  // plotly: autorange.ts#concatExtremes iterates the axis's traces in data order
  for (const t of resolved) {
    const e = traceExtremes.get(t.index)
    if (!e) continue
    if (e.x) extremes.x.push(e.x)
    if (e.y) extremes.y.push(e.y)
  }

  const xRange = resolveRange(xa, extremes.x, plot.width)
  const yRange = resolveRange(ya, extremes.y, plot.height)
  const X = mapAxis(xa, xRange, plot.x, plot.width)
  const Y = mapAxis(ya, yRange, plot.y, plot.height)

  const hasBarsAlong = { x: resolved.some(t => t.kind === 'bar' && t.visible && t.orientation === 'h'), y: resolved.some(t => t.kind === 'bar' && t.visible && t.orientation === 'v') }
  const xaxis = axisScene(X, Y, forcing.x, hasBarsAlong.x)
  const yaxis = axisScene(Y, X, forcing.y, hasBarsAlong.y)

  const barMarks: BarMark[] = []
  const scatterMarks: ScatterMark[] = []
  for (const t of resolved) {
    if (!t.visible) continue
    if (t.kind === 'bar') barMarks.push(barMark(t, barResults.get(t.index)!, X, Y, barOpts))
    else scatterMarks.push(scatterMark(t, X, Y))
  }

  return {
    width,
    height,
    paperBg,
    plotBg,
    plot,
    font,
    xaxis,
    yaxis,
    bars: barMarks,
    scatters: scatterMarks,
    legend,
  }
}

function firstAxisData(data: readonly Trace[], letter: 'x' | 'y'): Datum[] | undefined {
  for (const t of data) {
    const v = t[letter]
    if (v && v.length) return v
  }
  return undefined
}

function toCalc(values: Datum[] | undefined, type: AxisType, n: number): (number | undefined)[] {
  // plotly: missing `x` / `y` default to the point index (`x0: 0`, `dx: 1`)
  if (!values) return Array.from({ length: n }, (_, i) => i)
  return values.slice(0, n).map(v => d2c(v, type))
}

function resolveScatter(t: ScatterTrace, index: number, visible: boolean, dfltColor: string, xType: AxisType, yType: AxisType): ResolvedScatter {
  const n = min(t.x?.length ?? Infinity, t.y?.length ?? Infinity)
  const len = isFinite(n) ? n : 0
  // plotly: scatter/defaults.ts — lines+markers below PTS_LINESONLY (20) points
  const mode = t.mode ?? (len < 20 ? 'lines+markers' : 'lines')
  const lineColor = t.line?.color ?? dfltColor
  const lineWidth = t.line?.width ?? 2
  return {
    kind: 'scatter',
    index,
    visible,
    opacity: t.opacity ?? 1,
    dashName: t.line?.dash ?? 'solid',
    x: toCalc(t.x, xType, len),
    y: toCalc(t.y, yType, len),
    hasLines: mode.includes('lines'),
    hasMarkers: mode.includes('markers'),
    lineColor,
    lineWidth,
    dash: dashStyle(t.line?.dash ?? 'solid', lineWidth),
    // plotly: scatter/marker_defaults.ts — marker color inherits an explicit line color
    markerColor: t.marker?.color ?? t.line?.color ?? dfltColor,
    markerSize: t.marker?.size ?? 6,
    connectgaps: t.connectgaps ?? false,
  }
}

function resolveBar(t: BarTrace, index: number, visible: boolean, dfltColor: string, xType: AxisType, yType: AxisType): ResolvedBar {
  const n = min(t.x?.length ?? Infinity, t.y?.length ?? Infinity)
  const len = isFinite(n) ? n : 0
  // plotly: bar/defaults.ts — `orientation` defaults to 'h' only when there's x but no y
  const orientation = t.orientation ?? (t.x && !t.y ? 'h' : 'v')
  return {
    kind: 'bar',
    index,
    visible,
    opacity: t.opacity ?? 1,
    orientation,
    x: toCalc(t.x, xType, len),
    y: toCalc(t.y, yType, len),
    width: t.width,
    offset: t.offset,
    color: t.marker?.color ?? dfltColor,
    // plotly: bar/style_defaults.ts
    lineColor: t.marker?.line?.color ?? DEFAULT_LINE,
    lineWidth: t.marker?.line?.width ?? 0,
  }
}

/** Explicit range, or autorange (plotly: autorange.ts#doAutoRange / getAutoRange). */
function resolveRange(ax: ResolvedAxis, ext: Extremes[], length: number): [number, number] {
  const { input, type } = ax
  const toLin = (v: AxisValue) => type === 'date' && typeof v === 'string' ? dateToMs(v) : Number(v)
  if (input.range && input.autorange !== true) return [toLin(input.range[0]), toLin(input.range[1])]
  const rangemode = type === 'linear' ? (input.rangemode ?? 'normal') : 'normal'
  const r = getAutoRange(concatExtremes(ext), length, rangemode as RangeMode)
  // plotly: set_convert.ts `dfltRange` when nothing contributes extremes
  if (!r) return type === 'date' ? [dateToMs('2000-01-01'), dateToMs('2001-01-01')] : [-1, 6]
  // plotly stores date ranges as strings (`l2r` → `ms2DateTime`, 0.1 ms precision) and re-parses them
  if (type === 'date') return [dateToMs(msToDate(r[0])), dateToMs(msToDate(r[1]))]
  return r
}

// ---------------------------------------------------------------------------
// Axes

/**
 * Ticks, labels, gridlines, zeroline, axis line and title for one axis (bottom x / left y).
 * plotly: axes.ts#drawOne and helpers; subroutines.ts#lsInner for line positions.
 */
function axisScene(A: Mapped, C: Mapped, forcing: TickForcing, hasBarsAlong: boolean): AxisScene {
  const ax = A.ax
  const isX = ax.letter === 'x'
  const input = ax.input
  const ticks = computeTicks({
    type: ax.type,
    length: A.length,
    letter: ax.letter,
    range: A.range,
    tickmode: input.tickmode,
    nticks: input.nticks,
    dtick: input.dtick,
    tick0: input.tick0,
    tickformat: input.tickformat,
    tickvals: input.tickvals as AxisValue[] | undefined,
    ticktext: input.ticktext,
    exponentformat: input.exponentformat,
    separatethousands: input.separatethousands,
    minexponent: input.minexponent,
    minDtick: forcing.minDtick ? { dtick: forcing.minDtick, tick0: tick0Of(forcing.forceTick0!, ax.type) } : undefined,
  })

  // plotly: subroutines.ts#getLinePosition — `_lw` is the crisp-rounded line width (default 1)
  const lw = crispRound(ax.linewidth, 1)
  const lwHalf = lw / 2
  const mainLinePos = isX ? C.offset + C.length + lwHalf : C.offset - lwHalf
  const fs = ax.tickfont.size

  // plotly: axes.ts#makeLabelFns (outside labels, tickangle 0, no ticklabelposition/standoff)
  const labelsOverTicks = ax.ticks === 'outside'
  let labelStandoff = labelsOverTicks ? ax.ticklen : 0
  if (ax.showticklabels && (labelsOverTicks || ax.showline)) labelStandoff += 0.2 * fs
  labelStandoff += (ax.linewidth || 1) / 2

  const sceneTicks: SceneTick[] = ticks.values.map((value, k) => {
    const pos = A.abs(value)
    const text = ticks.labels[k]
    let label: TickLabel | null = null
    if (ax.showticklabels && text) {
      const lines = splitLines(text)
      if (isX) {
        label = { x: pos, y: mainLinePos + labelStandoff + fs, anchor: 'middle', lines }
      } else {
        // `heightFn`: multi-line y labels are centered on the tick
        const anchorHeight = -0.5 * (lines.length - 1) * LINE_SPACING * fs
        label = { x: mainLinePos - labelStandoff, y: pos + fs * MID_SHIFT + anchorHeight, anchor: 'end', lines }
      }
    }
    return { value, pos, text, label }
  })

  // Tick marks: plotly axes.ts#makeTickPath — from the line edge outward, `ticklen` long
  let tickMarks: AxisScene['tickMarks'] = null
  if (ax.ticks === 'outside') {
    const pad = (ax.linewidth || 1) / 2
    const segments = sceneTicks.map(({ pos }) => isX
      ? { x1: pos, y1: mainLinePos + pad, x2: pos, y2: mainLinePos + pad + ax.ticklen }
      : { x1: mainLinePos - pad, y1: pos, x2: mainLinePos - pad - ax.ticklen, y2: pos })
    tickMarks = { segments, color: ax.tickcolor, width: ax.tickwidth }
  }

  // Zeroline: plotly axes.ts#shouldShowZeroLine
  const [r0, r1] = A.range
  const clipEnds = (v: number) => { const p = A.l2p(v); return p > 1 && p < A.length - 1 }
  let showZero = r0 * r1 <= 0 && ax.zeroline && ax.type === 'linear'
  if (showZero && !clipEnds(0) && !hasBarsAlong) {
    // hidden when the counter axis's line sits at the zero end (`anyCounterAxLineAtZero`)
    const zeroPosition = A.offset + (((abs(r0) < abs(r1)) === isX) ? 0 : A.length)
    const counter = C.ax
    if (counter.showline && counter.linewidth) {
      const tolerance = max((counter.linewidth + ax.zerolinewidth) / 2, 1)
      const counterLw = crispRound(counter.linewidth, 1)
      const counterMainLinePos = counter.letter === 'x' ? A.offset + A.length + counterLw / 2 : A.offset - counterLw / 2
      if (abs(counterMainLinePos - zeroPosition) < tolerance) showZero = false
    }
  }
  const across = (pos: number): Segment => isX
    ? { x1: pos, y1: C.offset, x2: pos, y2: C.offset + C.length }
    : { x1: C.offset, y1: pos, x2: C.offset + C.length, y2: pos }
  const gw = crispRound(ax.gridwidth, 1)
  const zeroline = showZero
    ? { segment: across(A.abs(0)), color: ax.zerolinecolor, width: crispRound(ax.zerolinewidth, gw) }
    : null

  // Gridlines: plotly axes.ts#drawGrid over `clipEnds`-filtered ticks, minus the one at zero
  let grid: AxisScene['grid'] = null
  if (ax.showgrid) {
    let gridTicks = sceneTicks.filter(t => clipEnds(t.value))
    if (showZero) {
      const isArray = (input.tickmode ?? (input.tickvals ? 'array' : 'auto')) === 'array'
      const dtick = typeof ticks.dtick === 'number' ? ticks.dtick : NaN
      const k = gridTicks.findIndex(t => isArray ? !t.value : abs(t.value) < dtick / 100)
      if (isArray) gridTicks = gridTicks.filter(t => t.value)
      else if (k >= 0) gridTicks = gridTicks.filter((_, j) => j !== k)
    }
    grid = { segments: gridTicks.map(t => across(t.pos)), color: ax.gridcolor, width: gw }
  }

  // Axis line: plotly subroutines.ts#lsInner — x lines extend over the y line's width at the corner
  let line: AxisScene['line'] = null
  if (ax.showline) {
    const counter = C.ax
    const counterLw = counter.showline ? crispRound(counter.linewidth, 1) : 0
    line = {
      segment: isX
        ? { x1: A.offset - counterLw, y1: mainLinePos, x2: A.offset + A.length, y2: mainLinePos }
        : { x1: mainLinePos, y1: A.offset, x2: mainLinePos, y2: A.offset + A.length },
      color: ax.linecolor,
      width: lw,
    }
  }

  // Title: plotly axes.ts#drawTitle (no `standoff`), before `Titles.draw`'s label-avoidance nudge
  let title: AxisScene['title'] = null
  if (ax.title) {
    const tfs = ax.title.font.size
    let titleStandoff = 10 + 1.5 * tfs + (ax.linewidth ? ax.linewidth - 1 : 0)
    titleStandoff += isX ? tfs * (ax.showticklabels ? 1.5 : 0.5) : tfs * (ax.showticklabels ? 0.5 : 0)
    const pos = isX ? C.offset + C.length : C.offset
    title = isX
      ? { text: ax.title.text, lines: splitLines(ax.title.text), x: A.offset + A.length / 2, y: pos + titleStandoff, rotate: 0, font: ax.title.font }
      : { text: ax.title.text, lines: splitLines(ax.title.text), x: pos - titleStandoff, y: A.offset + A.length / 2, rotate: -90, font: ax.title.font }
  }

  return {
    letter: ax.letter,
    type: ax.type,
    range: A.range,
    ticks: sceneTicks,
    font: ax.showticklabels ? ax.tickfont : null,
    tickMarks,
    grid,
    zeroline,
    line,
    title,
  }
}

function tick0Of(forceTick0: number, type: AxisType): number {
  // plotly: `ax.tick0 = ax.l2r(ax._forceTick0)` — dates round-trip through a date string
  return type === 'date' ? dateToMs(msToDate(forceTick0)) : forceTick0
}

// ---------------------------------------------------------------------------
// Marks

/**
 * plotly: bar/plot.ts — bars are snapped to whole pixels: `roundWithLine` when translucent or
 * outlined, else `expandToVisible` (thin bars grow to ≥1px). Rounding only applies with zero gaps.
 */
function barMark(t: ResolvedBar, calc: ReturnType<typeof barCrossTraceCalc>[number], X: Mapped, Y: Mapped, opts: { gap: number, groupgap: number }): BarMark {
  const isH = t.orientation === 'h'
  const [P, S] = isH ? [Y, X] : [X, Y]
  const lw = t.lineWidth
  const rects: BarRect[] = []
  for (const di of calc.bars) {
    const fill = Array.isArray(t.color) ? t.color[di.i] : t.color
    const p0 = P.l2p(di.p0), p1 = P.l2p(di.p1)
    const s0 = S.l2p(di.s0), s1 = S.l2p(di.s1)
    if (![p0, p1, s0, s1].every(isNum)) continue
    // empty bars (zero size) are blank unless outlined
    if (s1 - s0 === 0 && !lw) continue
    const roundWithLine = (v: number) => {
      const offset = round2((lw / 2) % 1)
      return opts.gap === 0 && opts.groupgap === 0 ? round2(round(v) - offset) : v
    }
    const expandToVisible = (v: number, vc: number, hideZeroSpan: boolean) => {
      if (hideZeroSpan && v === vc) return v
      return abs(v - vc) >= 2 ? roundWithLine(v) : v > vc ? ceil(v) : floor(v)
    }
    const fixpx = opacity(fill) < 1 || lw > 0.01
      ? (v: number) => roundWithLine(v)
      : expandToVisible
    let [x0, x1, y0, y1] = isH ? [s0, s1, p0, p1] : [p0, p1, s0, s1]
    x0 = fixpx(x0, x1, isH)
    x1 = fixpx(x1, x0, isH)
    y0 = fixpx(y0, y1, !isH)
    y1 = fixpx(y1, y0, !isH)
    rects.push({
      i: di.i,
      x: X.offset + min(x0, x1),
      y: Y.offset + min(y0, y1),
      width: abs(x1 - x0),
      height: abs(y1 - y0),
      fill,
    })
  }
  return { kind: 'bar', trace: t.index, rects, line: { color: t.lineColor, width: lw }, opacity: t.opacity }
}

/**
 * plotly: scatter/line_points.ts — a missing point ends the current segment unless `connectgaps`.
 * (plotly additionally simplifies near-collinear points and clusters same-pixel points; we keep every
 * point, which renders identically within the simplification tolerance.)
 */
function scatterMark(t: ResolvedScatter, X: Mapped, Y: Mapped): ScatterMark {
  const n = min(t.x.length, t.y.length)
  const valid = (i: number) => isNum(t.x[i]) && isNum(t.y[i])
  let line: ScatterMark['line'] = null
  if (t.hasLines) {
    const segments: [number, number][][] = []
    let cur: [number, number][] = []
    for (let i = 0; i < n; i++) {
      if (valid(i)) cur.push([X.abs(t.x[i]!), Y.abs(t.y[i]!)])
      else if (!t.connectgaps && cur.length) {
        segments.push(cur)
        cur = []
      }
    }
    if (cur.length) segments.push(cur)
    line = { segments, color: t.lineColor, width: t.lineWidth, dasharray: t.dash }
  }
  let markers: ScatterMark['markers'] = null
  if (t.hasMarkers) {
    const points: { i: number, x: number, y: number }[] = []
    for (let i = 0; i < n; i++) {
      if (valid(i)) points.push({ i, x: X.abs(t.x[i]!), y: Y.abs(t.y[i]!) })
    }
    markers = { points, r: t.markerSize / 2, color: t.markerColor }
  }
  return { kind: 'scatter', trace: t.index, line, markers, opacity: t.opacity }
}

