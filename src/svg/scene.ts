/**
 * Pure layout pass: plotly-subset `{ data, layout }` + pixel size → `Scene` (plain data: plot area,
 * positioned ticks/labels, gridlines, axis lines, and mark geometry in SVG pixels, colors resolved).
 * No DOM, no React; `SvgPlot` renders a `Scene` 1:1.
 *
 * Provenance (tripwire rule; plotly paths are in the `runsascoded/plotly.js` fork's `src/`):
 * - defaults: `plots/layout_attributes.ts` (margins, font), `plots/cartesian/{axis,line_grid,
 *   tick_mark}_defaults.ts`, `plots/cartesian/layout_defaults.ts` (`noGrids` for bar position axes, `outerTicks`
 *   for heatmaps' axes, grid color from `bgColor`), `traces/scatter/{defaults,line_defaults,marker_defaults}.ts`,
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
 * - axis types + categories: `plots/cartesian/axis_autotype.ts`, `type_defaults.ts`
 *   (`getFirstNonEmptyTrace`), `set_convert.ts#setCategoryIndex` / `makeCalcdata` over the
 *   `visible: true` traces (`plots.ts#doCalcdata`), `categoryorder: 'trace'` only.
 * - margins: `plot_api/plot_api.ts#_doPlot`'s draw → push → `doAutoMargin` → redraw sequence
 *   (`layoutPasses`); tick labels / automargin / axis-title nudge in `axisLabels.ts`; `layout.title`
 *   from `plot_api/subroutines.ts#drawMainTitle`.
 * - `yaxis2`: `plots/plots.ts#linkSubplots` (an overlaying axis has the main one's `domain`),
 *   `plots/cartesian/index.ts#drawFramework` (paint order), `plots/cartesian/position_defaults.ts`. Without
 *   `overlaying`, a panel of its own (subplot `xy2`): `plot_api/subroutines.ts#lsInner` (a background per
 *   subplot), `axes.ts#drawOne` (an axis's grid and zeroline in each subplot it crosses, `finishedGrids`).
 */
import { DEFAULT_COLORWAY } from '../core/colorway'
export { DEFAULT_COLORWAY }
import { barCrossTraceCalc, barOrientation, type BarInput, type BarMode, type BarTraceResult, type TickForcing } from './bars'
import type { HistogramInput, HistogramResult } from './histogram'
import { concatExtremes, findExtremes, getAutoRange, type Extremes, type RangeMode } from './autorange'
import { BACKGROUND, DEFAULT_LINE, SHAPE_LINE, LIGHT_FRACTION, addOpacity, combine, mix, opacity, parseColor, textShadow, toRgbString } from '../core/color'
import { AXIS_IDS, defaultXRef, defaultYRef, letterOf, usedAxes, validate, xAxisIdOf, yAxisIdOf, UnsupportedFeatureError, type AxisId, type AxisInput, type AxisLayout, type BarTrace, type Dash, type Datum, type GroupMeansLayout, type HeatmapTrace, type HistogramTrace, type Layout, type LineSegment, type LineShape, type Report, type ScatterFill, type ScatterTrace, type Trace, type XAxisLayout, type XAxisId, type Y2AxisLayout, type YAxisId, type YAxisLayout } from './schema'
import { dashStyle } from './dash'
import { layoutLegend, legendInput, legendTraceorder, resolveLegend, shapeLegendInputs, showsLegend, traceName, type LegendButtonsLayout, type LegendItemSize, type LegendScene, type LegendTraceInput, type MeasureText, type ResolvedLegend, type StripTier } from './legend'
import { autoMargins, baseSize, didMarginChange, type MarginPush, type Margins, type PlotSize } from './margins'
import { axisMarginPush, DEFAULT_AUTOTICKANGLES, labelLevelBox, placeTickLabels, rotateBox, textBox, titleOffset, titleScoot, type AxisSide, type Box, type LabelRotation } from './axisLabels'
import { defaultMeasureText } from '../core/measure'
import { patternScene, type PatternLayout, type PatternScene } from './pattern'
import { pointTextOffset, splitLines, templateString, textBox as linesBox } from './text'
import { barText, barTextBox, clearOfLines, hasBarText, keptWithin, shrunkBarTexts, uniformBarTexts, type BarText, type PxSegment } from './barText'
import { annotationExtremes, layoutAnnotations, resolveAnnotations, type AnnotationScene } from './annotations'
import { groupMeanCalc, type FigureGroupMeans } from './groupMeans'
import { barStacks, stackTotalBox, type BarStack, type StackTotalScene } from './stackTotals'
import { interestPriority } from '../core/interest'
import { layoutShapes, resolveShapes, shapeExtremes, type ResolvedShape, type ShapeScene, type ToCalc } from './shapes'
import type { ImageLayers, ResolvedImage } from './images'
import { clipC2l, computeTicksWithState, dataHoverLabelText, dateInputToMs, dateToMs, hoverLabelText, msToDate, syncRoundRange, type AxisType, type AxisValue, type Ticks, type TickState } from './ticks'
import { stackOpts, stackTraces } from './stack'
import type { HeatmapAxis, HeatmapBitmap, HeatmapCalc, HeatmapImage } from './heatmap'
import type { ColorArray, ColorScale } from './colorscale'
import type { ColorbarInput, ColorbarScene } from './colorbar'
import type { ConstraintGroup } from './constraints'
import type { HeatmapModule, StripModule, SvgModule, SvgModuleName } from './modules'
import type { MarkerSymbol } from './symbols'
import { crossStyle } from './cross'
import type { HoverAxis, HoverBarTrace, HoverHeatmapTrace, HoverMode, HoverModel, HoverScatterTrace, HoverTrace, SpikeSettings, TraceHoverLabel } from './hover'

const { abs, ceil, floor, log, max, min, round, sqrt, LN10 } = Math

// plotly: src/constants/alignment.ts
const MID_SHIFT = 0.35
const CAP_SHIFT = 0.7

/** plotly: src/plots/font_attributes.ts / layout_attributes.ts */
export const DEFAULT_FONT = { family: '"Open Sans", verdana, arial, sans-serif', size: 12, color: DEFAULT_LINE }
/** plotly: src/plots/layout_attributes.ts `margin` */
export const DEFAULT_MARGIN = { l: 80, r: 80, t: 100, b: 80 }

/**
 * Theme hooks: colors the layout doesn't set explicitly render as `var(--pltly-*, <plotly default>)`,
 * so CSS can re-theme them (light/dark) without a relayout. Explicit layout colors win. Where there's no CSS, see
 * `LayoutSceneOpts`' `themeColors`.
 */
export const THEME_VARS = {
  paper: '--pltly-paper-bg',
  plot: '--pltly-plot-bg',
  text: '--pltly-text',
  grid: '--pltly-grid',
  minorgrid: '--pltly-minor-grid',
  line: '--pltly-line',
  zeroline: '--pltly-zeroline',
} as const

/** Colors for what the layout leaves unset, by `THEME_VARS`' names. */
export type ThemeColors = Partial<Record<keyof typeof THEME_VARS, string>>

/** An unset color: `THEME_VARS`' hook for it, or with `ThemeColors`, the one there (else `fallback`, plotly's). */
type Themed = (name: keyof typeof THEME_VARS, fallback: string) => string

export interface Segment { x1: number, y1: number, x2: number, y2: number }

export interface Stroke { color: string, width: number }

/** Gridlines: `dasharray` is `griddash`'s `stroke-dasharray` (none when solid). */
export interface GridScene extends Stroke { segments: Segment[], dasharray?: string }

export interface TickLabel {
  /** Anchor point of the first line's baseline (SVG `x`/`y` of the `<text>`), before `rotate`. */
  x: number
  y: number
  anchor: 'start' | 'middle' | 'end'
  lines: string[]
  /** Its font size, when not the axis's (log axes' small digits, ¾ size). */
  size?: number
  /** SVG `rotate(angle, cx, cy)` on the text (`tickangle`, or plotly's auto angle), or `null`. */
  rotate: LabelRotation | null
  /** The drawn text's axis-aligned bounding box. */
  box: Box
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
  id: AxisId
  letter: 'x' | 'y'
  side: AxisSide
  type: AxisType
  range: [number, number]
  /** `minallowed` / `maxallowed`, in `range`'s units (`null`: none): what a pan or zoom stays within */
  bounds?: [number | null, number | null]
  /** Category axes: category names by index (plotly `ax._categories`). */
  categories: string[] | null
  /** Tick label angle as drawn (plotly `ax._tickAngles`; 0 when unrotated). */
  tickAngle: number
  ticks: SceneTick[]
  /** Tick label font (`null` when `showticklabels: false`). */
  font: { size: number, color: string, family: string } | null
  tickMarks: { segments: Segment[] } & Stroke | null
  /** Drawn first, under the major ones (plotly `minor.ticks`). */
  minorTickMarks: { segments: Segment[] } & Stroke | null
  /** Across each panel the axis crosses (`x` both, with a stacked `yaxis2`). */
  grid: GridScene | null
  /** Under the major gridlines (plotly `minor.showgrid`). */
  minorGrid: GridScene | null
  /** One per panel that draws it. */
  zeroline: { segments: Segment[] } & Stroke | null
  line: { segment: Segment } & Stroke | null
  /** Axis title; `x`/`y` include plotly's nudge away from overlapping tick labels. */
  title: { text: string, lines: string[], x: number, y: number, rotate: number, font: { size: number, color: string, family: string } } | null
}

/** `layout.title` (plotly `drawMainTitle`): `<text x y dy text-anchor>`, lines as `<tspan>`s. */
export interface MainTitleScene {
  text: string
  lines: string[]
  x: number
  y: number
  /** SVG `dy` of the `<text>` (em units; plotly's multi-line tspans override it on the first line). */
  dy: number
  anchor: 'start' | 'middle' | 'end'
  font: { size: number, color: string, family: string }
}

export interface BarRect {
  /** Index into the trace's data arrays. */
  i: number
  x: number
  y: number
  width: number
  height: number
  fill: string
  /** `marker.pattern`, in place of `fill`. */
  pattern: PatternScene | null
  /** `marker.opacity` (plotly applies it to the bar, outline and pattern too). */
  opacity: number
}

export interface BarMark {
  kind: 'bar'
  /** Index into `data`. */
  trace: number
  rects: BarRect[]
  /** Labels, by `i` (a zero-size bar can have an outside label without a rect). Each is drawn right
   *  after its bar, so later bars can cover it. */
  texts: BarText[]
  /** `cliponaxis`: whether the labels are clipped to the plot area (the bars always are). */
  clipTexts: boolean
  line: Stroke
  /** Trace `opacity` (plotly applies it to the trace group). */
  opacity: number
  /** `shape-rendering: crispEdges` on the trace group: no antialiasing, so neighboring bars show no seam (and a
   *  sliver under its outline shows nothing). */
  crisp: boolean
  zorder: number
  xaxis: XAxisId
  yaxis: YAxisId
}

/** One style's part of a scatter line (`line.segments`): its polylines, and how they're stroked. */
export interface LineRun extends Stroke {
  segments: [number, number][][]
  dasharray: string
}

export interface ScatterMark {
  kind: 'scatter'
  trace: number
  /** Fills drawn under this trace's line, in its opacity: its own (`toself`, `tozero*`, or `tonext*` with no
   *  trace before it), then the `tonext*` fill of the trace linked to it, in that trace's color (plotly's `g.fills`).
   *  `d`: SVG path data, built as plotly builds it (`scatter/plot.ts`). */
  fills: { trace: number, d: string, color: string }[]
  /** Polyline segments (split at gaps unless `connectgaps`), pixel `[x, y]` points, with a
   *  `line.shape`'s corners. With `line.segments` (pltly), `runs` are what's drawn: the line cut where its style
   *  changes, in the line's own style first, then each segment's (`segments` is still the whole line). */
  line: { segments: [number, number][][], dasharray: string, runs?: LineRun[] } & Stroke | null
  /** `line`: the outline (`width` 0: none). */
  /** `r`: the markers' radius; a bubble trace's points each have their own. */
  markers: { points: { i: number, x: number, y: number, r?: number, color?: string }[], r: number, symbol: MarkerSymbol, color: string, opacity: number, line: Stroke } | null
  /** Labels (`text` mode), over the markers. */
  texts: ScatterText[]
  /** Whether markers and labels are clipped to the plot area (`cliponaxis`); lines and fills always are. */
  clip: boolean
  /** Trace `opacity` (plotly applies it to the trace group). */
  opacity: number
  zorder: number
  xaxis: XAxisId
  yaxis: YAxisId
  /** `scattergl`: `<SvgPlot>` draws it on a canvas over its subplot, above every SVG trace and the axes, as plotly's
   *  WebGL layer is (`sceneToSvg`, as SVG there); markers' opacity is theirs times the trace's (plotly's), lines'
   *  the trace's. Always clipped. */
  gl?: true
}

/**
 * A `heatmap` (plotly `g.hm`): where its cells go, as plotly's image (`HeatmapImage`; `x` / `y` here are absolute),
 * and their bitmap. `<SvgPlot>` draws it on a canvas; `sceneToSvg`, its cells as rects. Under the bars and scatters of
 * its `zorder`, clipped to its plot area.
 */
export interface HeatmapMark {
  kind: 'heatmap'
  trace: number
  image: HeatmapImage
  /** Trace `opacity` (plotly sets it on the image). */
  opacity: number
  zorder: number
  xaxis: XAxisId
  yaxis: YAxisId
  /** Its color range (`zmin`, `zmax`): a cell's color's value is its z clamped to it. */
  zrange: [number, number]
  /** Its cells' values, rows of columns (`undefined` where there's no number), in view or not: what a colorbar
   *  highlight counts */
  z: readonly (readonly (number | undefined)[])[]
}

/** A scatter label (plotly `g.textpoint`): a `<text>` at `(x, y)`, its first line's baseline. */
export interface ScatterText {
  /** Index into the trace's data arrays. */
  i: number
  x: number
  y: number
  anchor: 'start' | 'middle' | 'end'
  lines: string[]
  /** `shadow`: CSS `text-shadow`. */
  font: { family: string, size: number, color: string, shadow?: string }
}

/** A plot area (plotly subplot): what an x axis and its y axes span, with a background, clipping their traces. */
export interface Subplot {
  /** plotly's subplot id. */
  id: SubplotId
  xaxis: XAxisId
  /** The y axes drawn in it: `y2` with `y` when it's `overlaying`, else in a panel of its own. */
  yaxes: YAxisId[]
  x: number
  y: number
  width: number
  height: number
}

export interface Scene {
  width: number
  height: number
  paperBg: string
  plotBg: string
  /** The main plot area (`subplots[0]`'s): what its axes span. */
  plot: { x: number, y: number, width: number, height: number }
  /** Every plot area, in plotly's order (`xy`, `xy2`, `x2y`, `x2y2`; an `overlaying` `yaxis2` shares `y`'s). */
  subplots: Subplot[]
  font: { family: string, size: number, color: string }
  /** Without labels or lines when everything is on `xaxis2`. */
  xaxis: AxisScene
  /** `null` when nothing is on it. */
  xaxis2: AxisScene | null
  /** Without labels or lines when everything is on `yaxis2`. */
  yaxis: AxisScene
  /** `null` when nothing is on it. */
  yaxis2: AxisScene | null
  /** Painted in `marksInOrder`. */
  heatmaps: HeatmapMark[]
  bars: BarMark[]
  /** `layout.bartextlayer: 'above'` (pltly): bar labels draw over `layer: 'above'` shapes and images, not each with
   *  its bar. */
  barTextAbove?: true
  scatters: ScatterMark[]
  /** Heatmaps' colorbars (`showscale`), over the legend. */
  colorbars: ColorbarScene[]
  /** `layout.shapes`: under the gridlines, and over the traces and axes. */
  shapes: { below: ShapeScene[], above: ShapeScene[] }
  /** `layout.groupmeans` (pltly): the lines (underlays first), over the shapes above, and under bar labels with
   *  `bartextlayer: 'above'`; and what they were drawn from, for `LayoutSceneOpts.groupMeans`. */
  groupMeans?: { lines: ShapeScene[], calc: FigureGroupMeans }
  /** `layout.stacktotals` (pltly): each stack's total past its end (those that give way to an overlap left out), over
   *  the bar labels. */
  stackTotals?: StackTotalScene[]
  /** `layout.images`, around the shapes of their layer (they don't widen the axes). */
  images: ImageLayers
  /** `layout.annotations`, over everything but the hover labels. */
  annotations: AnnotationScene[]
  /** `null` when plotly wouldn't draw a legend. */
  legend: LegendScene | null
  /** `layout.title`, `null` without text. */
  title: MainTitleScene | null
  /** Axes whose scales keep a ratio (`scaleanchor`), for drags to carry along. */
  constraints: ConstraintGroup[]
  /** Everything hover needs (`hover.ts#hoverPoints`, `hoverLabels.ts`), so a pointer move never
   *  recomputes the scene. */
  hover: HoverModel
}

/** The plot area at `(x, y)` (SVG px), if any. */
export function subplotAt(scene: Pick<Scene, 'subplots'>, x: number, y: number): Subplot | null {
  return scene.subplots.find(s => x >= s.x && x <= s.x + s.width && y >= s.y && y <= s.y + s.height) ?? null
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
  /** Custom legend items: each entry's box, in place of plotly's symbol and text (`<SvgPlot legendItem>`). */
  legendItemSize?: LegendItemSize
  /** Buttons on each legend item, in place of its symbol (`<SvgPlot legendButtons>`): how many, their size, and
   *  whether one toggles its item */
  legendButtons?: LegendButtonsLayout
  /** Colors the layout leaves unset come from here, else plotly's defaults, instead of the CSS hooks (`THEME_VARS`).
   *  For drawing where there's no CSS, e.g. `{ paper: '#111', plot: '#111', text: '#ddd' }`, or `{}`. */
  themeColors?: ThemeColors
  /** What the figure needs beyond scatter and bar traces (`pltly/svg/modules`): `histogram`, `heatmap`, `scattergl`,
   *  `scaleanchor`, `images`. */
  modules?: readonly SvgModule[]
  /** `layout.groupmeans`' lines and hover means, from another layout of the figure (`scene.groupMeans.calc`), in place
   *  of this one's bars: `<SvgPlot>` passes the unstyled layout's, so restyling or hiding traces for a hovered or
   *  pinned legend item leaves them alone. */
  groupMeans?: FigureGroupMeans
  /** `legend.placement: 'x'`: the last layout's tiers and flips (`scene.legend.strip`), which stand while they still
   *  give a layout with no more crossings or tiers than a fresh one (bent poles': or a height within the strip's,
   *  `legendStripTiers` and `legendStripBand`): `<SvgPlot>` passes its last scene's, so items don't swap tiers when
   *  their x's move a little. */
  legendStrip?: readonly StripTier[]
  /** `legend.placement: 'x'`: the strip's least height, in tiers: `<SvgPlot>` passes its last unzoomed layout's
   *  (`scene.legend.tiers`) while the strip has the same items at the same width, so the plot doesn't move as their x's
   *  do, or (zoomed or panned) as items leave the range */
  legendStripTiers?: number
  /** `legend.poles: 'bent'`: with `legendStripTiers`, the strip's least height, its rows and the band its poles run
   *  across in (px; the band takes what the rows don't): `<SvgPlot>` passes its last unzoomed layout's
   *  (`scene.legend.band`), as `legendStripTiers` */
  legendStripBand?: number
}

/** The module named `name`, if `modules` has it. */
export function moduleOf<N extends SvgModuleName>(modules: readonly SvgModule[] | undefined, name: N): Extract<SvgModule, { name: N }> | undefined {
  return modules?.find((m): m is Extract<SvgModule, { name: N }> => m.name === name)
}

const NO_IMAGES: ImageLayers = { belowPaper: [], belowAxes: [], above: [] }

// ---------------------------------------------------------------------------
// Value conversion

function isNum(v: unknown): v is number {
  return typeof v === 'number' && isFinite(v)
}

/** plotly `ax.d2c` for linear/date: missing/invalid → `undefined` (plotly `BADNUM`). */
function d2c(v: Datum, type: 'linear' | 'date'): number | undefined {
  if (v === null || v === undefined || v === '') return undefined
  if (type === 'date') {
    try { return dateInputToMs(v) } catch { return undefined }
  }
  if (v instanceof Date) return undefined
  const n = typeof v === 'number' ? v : Number(v.trim())
  return isFinite(n) ? n : undefined
}

/** plotly `ax.c2l` on log axes (`toLog`): positive values → log10, others → `undefined` (plotly `BADNUM`). Log axes
 *  keep their data in log10 units, as linear space, so ranges, pixels and padding work as on linear axes. */
function toLog(n: number | undefined): number | undefined {
  return n !== undefined && n > 0 ? log(n) / LN10 : undefined
}

/** plotly: lib/dates.ts#isDateTime (4-digit years only; numbers are tried as strings, as plotly does). */
function isDateTime(v: Datum): boolean {
  if (v instanceof Date) return isFinite(v.getTime())
  if (typeof v !== 'string' && typeof v !== 'number') return false
  try { dateToMs(String(v)); return true } catch { return false }
}

/** fast-isnumeric (plotly's `isNumeric`): finite numbers and non-blank numeric strings. */
function isNumeric(v: Datum): boolean {
  if (typeof v === 'number') return isFinite(v)
  return typeof v === 'string' && v.trim() !== '' && isFinite(Number(v))
}

/** plotly: lib/index.ts#cleanNumber — strips quotes, `%`, `$`, `#`, `,` and spaces before parsing. */
const NUMBER_JUNK = /^['"%,$#\s']+|[, ]|['"%,$#\s']+$/g
function cleanNumber(v: Datum): number | undefined {
  const c = typeof v === 'string' ? v.replace(NUMBER_JUNK, '') : v
  return isNumeric(c) ? Number(c) : undefined
}

/**
 * Axis type when not given explicitly: plotly `plots/cartesian/axis_autotype.ts` (`autotypenumbers:
 * 'convert types'`), over the first trace with data on the axis. Distinct values are sampled (≤1000);
 * dates win with twice as many dates as numbers, categories with twice as many categories.
 */
function autoType(values: Datum[] | undefined): AxisType {
  const a = values ?? []
  if (!a.length) return 'linear'
  const known = autoTypes.get(a)
  if (known) return known
  const type = detectType(a)
  autoTypes.set(a, type)
  return type
}
/** `autoType`'s answers, by data array: a pan or zoom lays the scene out again from the same arrays, and telling a
 *  date from a number (`isDateTime`'s parse, which throws for most) is most of a large heatmap's layout */
const autoTypes = new WeakMap<readonly Datum[], AxisType>()
function detectType(a: readonly Datum[]): AxisType {
  const inc = max(1, (a.length - 1) / 1000)
  let dats = 0
  let nums = 0
  let seen = new Set<string>()
  for (let f = 0; f < a.length; f += inc) {
    const ai = a[round(f)]
    const key = String(ai)
    if (seen.has(key)) continue
    seen.add(key)
    if (isDateTime(ai)) dats++
    if (isNumeric(ai)) nums++
  }
  if (dats > nums * 2) return 'date'
  let cats = 0
  nums = 0
  seen = new Set<string>()
  for (let f = 0; f < a.length; f += inc) {
    const ai = a[round(f)]
    const key = String(ai)
    if (seen.has(key)) continue
    seen.add(key)
    if (typeof ai === 'boolean') cats++
    else if (cleanNumber(ai) !== undefined) nums++
    else if (typeof ai === 'string') cats++
  }
  if (cats > nums * 2) return 'category'
  return 'linear'
}

/**
 * Category registration (plotly `set_convert.ts#setCategoryIndex` via `makeCalcdata`): with
 * `categoryorder: 'trace'`, categories are numbered in first-seen order over the `visible: true`
 * traces' data (legend-only traces aren't calc'd), in trace order.
 */
function registerCategories(data: readonly Trace[], letter: 'x' | 'y'): { categories: string[], index: Map<string, number> } {
  const categories: string[] = []
  const index = new Map<string, number>()
  for (const t of data) {
    if (!(t.visible === undefined || t.visible === true)) continue
    const vals = t[letter]
    if (!vals) continue
    // (a heatmap's `x` names its columns, `y` its rows)
    const len = t.type === 'heatmap' ? Infinity : min(t.x?.length ?? Infinity, t.y?.length ?? Infinity)
    for (let i = 0; i < vals.length && i < len; i++) {
      const v = vals[i]
      if (v === null || v === undefined) continue
      const key = String(v)
      if (!index.has(key)) {
        index.set(key, categories.length)
        categories.push(key)
      }
    }
  }
  return { categories, index }
}

const AXIS_KEY = { x: 'xaxis', x2: 'xaxis2', y: 'yaxis', y2: 'yaxis2' } as const
const WHITE = 'rgb(255, 255, 255)'
const BLACK = { r: 0, g: 0, b: 0, a: 1 }

/** A value per axis. (`x2`'s and `y2`'s go unused when nothing is on them.) */
const byAxis = <T>(f: (id: AxisId) => T): Record<AxisId, T> => ({ x: f('x'), x2: f('x2'), y: f('y'), y2: f('y2') })
/** An axis's letter. */

/** Datum → calc value on one axis (plotly `ax.d2c`; category names → indices). */
type Converter = (v: Datum) => number | undefined
/** An axis's type, its data → linear-space converter, and its categories (`category` axes). */
interface AxisConverter { type: AxisType, conv: Converter, categories: string[] | null }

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

// ---------------------------------------------------------------------------
// Resolved traces (plotly supplyDefaults, subset)

interface ResolvedScatter {
  kind: 'scatter'
  index: number
  xaxis: XAxisId
  yaxis: YAxisId
  visible: boolean
  opacity: number
  /** Raw `line.dash` (the legend recomputes the dash array at its own line width). */
  dashName: string
  x: (number | undefined)[]
  y: (number | undefined)[]
  hasLines: boolean
  hasMarkers: boolean
  hasText: boolean
  lineColor: string
  lineWidth: number
  dash: string
  shape: LineShape
  /** `line.segments` (pltly), by `x` (calc), each style complete; `markers`: whether markers take their colors (they
   *  take the line's). `null` without. */
  lineSegments: { x: number, color: string, width: number, dash: string }[] | null
  markersFollowLine: boolean
  markerColor: string
  /** The marker's diameter; for a bubble trace, its sizes' mean (what the legend draws, as plotly's `boundVal`). */
  markerSize: number
  /** A bubble trace's (`marker.size` per point), per point: the marker's radius (plotly `ms2mrc`, `d.mrc`), and its
   *  autorange pad (`calcMarkerSize`). */
  bubble: { mrc: number[], ppad: number[] } | null
  /** Otherwise, the markers' autorange pad. */
  markerPad: number
  /** `scattergl`: drawn on the canvas, hovered as plotly's WebGL hover does. Its markers' radius (`r`, or per point,
   *  `mrc`) and outline width, as plotly's WebGL sizes them (`glMarkerSizes`); from `GL_TOO_MANY` points, their
   *  autorange pad. */
  gl: { r: number, mrc: number[] | null, lineWidth: number, pad: number | null } | null
  markerOpacity: number
  markerLineColor: string
  markerLineWidth: number
  markerSymbol: MarkerSymbol
  /** With labels: the legend's "Aa" sample. */
  textSample: LegendTraceInput['textSample']
  connectgaps: boolean
  mode: string
  fill: ScatterFill
  fillcolor: string
  /** `hoveron` includes `'points'`. */
  hoverPoints: boolean
  stackgroup: string | null
  /** Stacked (`x` / `y` then hold the stacked points, in x order): each point's own value (`s`), index in the data
   *  (`i`; `null` for one added at another trace's x), and whether it's a gap; gaps get markers and labels with
   *  `'infer zero'`. */
  stack: { s: number[], i: (number | null)[], gap: boolean[], inferZero: boolean } | null
}

interface ResolvedBar {
  kind: 'bar'
  index: number
  xaxis: XAxisId
  yaxis: YAxisId
  visible: boolean
  opacity: number
  orientation: 'v' | 'h'
  x: (number | undefined)[]
  y: (number | undefined)[]
  width?: number | number[]
  offset?: number | number[]
  /** Value-axis `base` per bar (`undefined`: none), when the trace sets one. */
  base?: (number | undefined)[]
  color: string | string[]
  markerOpacity: number | (number | null)[]
  pattern: PatternLayout | undefined
  lineColor: string
  lineWidth: number
  /** A histogram's bins (its bars' positions and sizes are theirs), and a one-bin one's width (plotly `width1`). */
  histogram?: HistogramResult
}

interface ResolvedHeatmap {
  kind: 'heatmap'
  index: number
  xaxis: XAxisId
  yaxis: YAxisId
  visible: boolean
  opacity: number
  calc: HeatmapCalc
  /** The color range (plotly's `zmin` / `zmax` after calc). */
  zrange: [number, number]
  color: (z: number) => ColorArray
  colorbar: ColorbarInput | null
  /** The cell at a point (the `heatmap` module's `heatmapCell`), for hover. */
  cell: HoverHeatmapTrace['cell']
}

type Resolved = ResolvedScatter | ResolvedBar | ResolvedHeatmap

type AxisLayouts = XAxisLayout | YAxisLayout | Y2AxisLayout

interface ResolvedAxis {
  id: AxisId
  letter: 'x' | 'y'
  side: AxisSide
  input: AxisLayouts
  type: AxisType
  color: string
  showgrid: boolean
  gridcolor: string
  gridwidth: number
  griddash: Dash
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
  /** plotly's `ax.minor`: only when it draws ticks or a grid. */
  minor: ResolvedMinor | null
  showticklabels: boolean
  tickfont: { size: number, color: string, family: string }
  title: { text: string, font: { size: number, color: string, family: string }, standoff: number | undefined } | null
  /** `tickangle` (plotly `angle` coercion, `modHalf(v, 360)`), or `'auto'`. */
  tickangle: number | 'auto'
  /** plotly coerces `autotickangles` for x axes with `tickangle: 'auto'` only. */
  autotickangles: number[] | null
  automargin: boolean
  /** Category axes: names by index. */
  categories: string[] | null
}

interface ResolvedMinor {
  ticks: 'outside' | ''
  ticklen: number
  tickwidth: number
  tickcolor: string
  showgrid: boolean
  gridcolor: string
  gridwidth: number
  griddash: Dash
}

/** plotly: lib/index.ts#modHalf — angles into (-180, 180]. */
function modHalf(v: number, d: number): number {
  return abs(v) > d / 2 ? v - round(v / d) * d : v
}

/** Coerce-with-default where plotly's `coerce2` semantics apply: returns the input only if set. */
function given<T>(v: T | undefined | null): T | undefined {
  return v === undefined || v === null ? undefined : v
}

function resolveAxis(
  id: AxisId,
  input: AxisLayouts,
  type: AxisType,
  categories: string[] | null,
  font: { family: string, size: number, color: string },
  bgColor: string | null,
  { showGrid: showGridDflt, outerTicks }: { showGrid: boolean, outerTicks: boolean },
  themed: Themed,
  themeColors: ThemeColors | undefined,
): ResolvedAxis {
  const letter = letterOf(id)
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
  const gridDashIn = given(input.griddash)
  const showgrid = input.showgrid ?? (showGridDflt || !!gridColorIn || !!gridWidthIn || !!gridDashIn)
  let gridcolor = gridColorIn ?? (input.color === undefined ? themeColors?.grid : undefined)
  /** Unthemed: what the minor grid's default mixes from. */
  let gridColorValue = gridcolor
  if (gridcolor === undefined) {
    const c = parseColor(color)
    if (bgColor === null || !c) {
      if (showgrid) throw new UnsupportedFeatureError(`layout.${AXIS_KEY[id]}.gridcolor`, 'default grid color needs hex/rgb/hsl `color` and background colors; set `gridcolor` explicitly')
      gridcolor = ''
    } else {
      gridcolor = toRgbString(mix(c, parseColor(bgColor)!, LIGHT_FRACTION))
    }
    gridColorValue = gridcolor
    // default grid color is themeable; an explicit axis `color` / background makes it concrete
    if (!themeColors && input.color === undefined && bgColor === WHITE) gridcolor = themed('grid', gridcolor)
  }
  const zeroColorIn = given(input.zerolinecolor)
  const zeroWidthIn = given(input.zerolinewidth)
  const zeroline = input.zeroline ?? (showGridDflt || !!zeroColorIn || !!zeroWidthIn)
  // plotly: tick_mark_defaults.ts
  const tickLenIn = given(input.ticklen)
  const tickWidthIn = given(input.tickwidth)
  const tickColorIn = given(input.tickcolor)
  const ticks = input.ticks ?? ((outerTicks || tickLenIn || tickWidthIn || tickColorIn) ? 'outside' : '')
  const dfltLine = input.color === undefined ? themed('line', DEFAULT_LINE) : color
  const tickcolor = tickColorIn ?? dfltLine
  // plotly: axis_defaults.ts — `minor`, through tick_mark_defaults.ts and line_grid_defaults.ts; its defaults are the
  // axis's (which plotly deletes, without ticks / a grid)
  const minorIn = input.minor ?? {}
  const minorLenIn = given(minorIn.ticklen)
  const minorWidthIn = given(minorIn.tickwidth)
  const minorColorIn = given(minorIn.tickcolor)
  const minorTicks = minorIn.ticks ?? ((minorLenIn || minorWidthIn || minorColorIn) ? 'outside' : '')
  const minorGridColorIn = given(minorIn.gridcolor)
  const minorGridWidthIn = given(minorIn.gridwidth)
  const minorGridDashIn = given(minorIn.griddash)
  const minorShowgrid = minorIn.showgrid ?? (!!minorGridColorIn || !!minorGridWidthIn || !!minorGridDashIn)
  let minor: ResolvedMinor | null = null
  if (minorTicks || minorShowgrid) {
    let minorGridColor = minorGridColorIn
    if (minorGridColor === undefined) {
      // 67% of the way from the grid color (black, without a grid) to the background
      const c = showgrid ? parseColor(gridColorValue ?? '') : BLACK
      if (bgColor === null || !c) {
        if (minorShowgrid) throw new UnsupportedFeatureError(`layout.${AXIS_KEY[id]}.minor.gridcolor`, 'default minor grid color needs hex/rgb/hsl grid and background colors; set `minor.gridcolor` explicitly')
        minorGridColor = ''
      } else {
        minorGridColor = toRgbString(mix(c, parseColor(bgColor)!, 67))
        // themeable when the grid color is
        if (gridColorIn === undefined && input.color === undefined && (themeColors || bgColor === WHITE)) minorGridColor = themed('minorgrid', minorGridColor)
      }
    }
    minor = {
      ticks: minorTicks,
      ticklen: minorLenIn ?? (ticks && tickLenIn || 5) * 0.6,
      tickwidth: minorWidthIn ?? (ticks && tickWidthIn || 1),
      tickcolor: minorColorIn ?? (ticks ? tickcolor : themed('line', DEFAULT_LINE)),
      showgrid: minorShowgrid,
      gridcolor: minorGridColor,
      gridwidth: minorGridWidthIn ?? (showgrid && gridWidthIn || 1),
      griddash: minorGridDashIn ?? (showgrid && gridDashIn || 'solid'),
    }
  }
  const titleIn = typeof input.title === 'string' ? { text: input.title } : input.title
  const titleText = titleIn?.text
  // plotly: tick_label_defaults.ts — `tickangle` (default 'auto'); `autotickangles` for x only
  const tickangle = typeof input.tickangle === 'number' ? modHalf(input.tickangle, 360) : 'auto'
  return {
    id,
    letter,
    side: letter === 'x' ? 'bottom' : input.side === 'right' ? 'right' : 'left',
    input,
    type,
    categories,
    tickangle,
    autotickangles: letter === 'x' && tickangle === 'auto' ? (input.autotickangles ?? DEFAULT_AUTOTICKANGLES).map(a => modHalf(a, 360)) : null,
    automargin: input.automargin === true,
    color,
    showgrid,
    gridcolor,
    gridwidth: gridWidthIn ?? 1,
    griddash: gridDashIn ?? 'solid',
    zeroline,
    zerolinecolor: zeroColorIn ?? (input.color === undefined ? themed('zeroline', DEFAULT_LINE) : color),
    zerolinewidth: zeroWidthIn ?? 1,
    showline,
    linecolor: lineColorIn ?? dfltLine,
    linewidth: showline ? (lineWidthIn ?? 1) : undefined,
    ticks,
    ticklen: tickLenIn ?? 5,
    tickwidth: tickWidthIn ?? 1,
    tickcolor,
    minor,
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
        standoff: given(titleIn?.standoff),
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

/** plotly: set_convert.ts#setScale + `_l2p`; `offset` and `length` already follow the `domain`. */
function mapAxis(ax: ResolvedAxis, range: [number, number], offset: number, length: number): Mapped {
  const [rl0, rl1] = range
  const m = ax.letter === 'y' ? length / (rl0 - rl1) : length / (rl1 - rl0)
  const b = ax.letter === 'y' ? -m * rl1 : -m * rl0
  const l2p = (v: number) => round2(b + m * v)
  return { ax, range, offset, length, m, b, l2p, abs: v => offset + l2p(v) }
}

/** A fill's zero line (plotly `c2p(0, true)`): on a log axis, `LOG_CLIP` range lengths below its middle, so the fill
 *  runs off the plot. */
function zeroPx(A: Mapped): number {
  return A.abs(clipC2l(A.ax.type, A.range, 0))
}

// ---------------------------------------------------------------------------
// Entry point

/** An axis's range as `layout` input: on date axes plotly's date strings (`msToDate`), since a number there reads as
 *  local time (plotly's `dt2ms`), not ms since the epoch; on others, the numbers. */
export function layoutRange({ range, type }: Pick<AxisScene, 'range' | 'type'>): [AxisInput, AxisInput] {
  return type === 'date' ? [msToDate(range[0]), msToDate(range[1])] : [range[0], range[1]]
}

/** What isn't drawn: with `strict` (the default), an `UnsupportedFeatureError`; otherwise a warning. */
export function reporter(strict = true, warn: (msg: string) => void = msg => console.warn(msg)): Report {
  return strict
    ? (attr, detail) => { throw new UnsupportedFeatureError(attr, detail) }
    : (attr, detail) => warn(`pltly/svg: ignoring unsupported ${attr}${detail ? ` (${detail})` : ''}`)
}

/** How a figure that needs a module it wasn't given is reported. */
export const needsModule = (name: SvgModuleName) => `needs \`${name}\` from 'pltly/svg/modules', in \`modules\``

export function layoutScene(data: readonly Trace[], layout: Layout, opts: LayoutSceneOpts): Scene {
  const report = reporter(opts.strict, opts.warn)
  validate(data, layout, report)
  const typeOf = (t: Trace) => t.type ?? 'scatter'
  /** A module the figure needs: given, or reported (and, with `strict: false`, done without). */
  const need = <N extends SvgModuleName>(name: N, what: string) => {
    const m = moduleOf(opts.modules, name)
    if (!m) report(what, needsModule(name))
    return m
  }
  const drawn = (type: string) => data.some(t => typeOf(t) === type && t.visible !== false)
  const histogramModule = drawn('histogram') ? need('histogram', 'histogram traces') : undefined
  const heatmapModule = drawn('heatmap') ? need('heatmap', 'heatmap traces') : undefined
  const gl = drawn('scattergl') && !!need('scattergl', 'scattergl traces')
  const imagesModule = layout.images?.length ? need('images', 'layout.images') : undefined
  const scaleanchorModule = AXIS_IDS.some(id => layout[AXIS_KEY[id]]?.scaleanchor) ? need('scaleanchor', 'scaleanchor') : undefined

  const { themeColors } = opts
  const themed: Themed = (name, fallback) => themeColors ? themeColors[name] ?? fallback : `var(${THEME_VARS[name]}, ${fallback})`
  const font = {
    family: layout.font?.family ?? DEFAULT_FONT.family,
    size: layout.font?.size ?? DEFAULT_FONT.size,
    color: layout.font?.color ?? themed('text', DEFAULT_FONT.color),
  }
  const colorway = layout.colorway ?? DEFAULT_COLORWAY
  const barmode: BarMode = layout.barmode ?? 'group'

  // Axis types + category lists (plotly: type_defaults.ts, set_convert.ts, doCalcdata)
  const used = usedAxes(data, layout)
  // (plotly `idSort`)
  const axisIds = AXIS_IDS.filter(id => used.has(id))
  const converter = (id: AxisId): AxisConverter => {
    const letter = letterOf(id)
    const on = data.filter(t => (letter === 'x' ? xAxisIdOf(t) : yAxisIdOf(t)) === id)
    const type = layout[AXIS_KEY[id]]?.type ?? autoTypeOf(on, letter)
    if (type === 'log') return { type, conv: v => toLog(d2c(v, 'linear')), categories: null }
    if (type !== 'category') return { type, conv: v => d2c(v, type), categories: null }
    const { categories, index } = registerCategories(on, letter)
    return { type, conv: v => v === null || v === undefined ? undefined : index.get(String(v)), categories }
  }
  const converters = byAxis(converter)

  // plotly: plots.ts#supplyDataDefaults — default colors skip traces with `visible: false`
  let colorCnt = 0
  // log axes hold log10 values, which stacks' sums can't add up (plotly sums data, then logs it). Bars keep their
  // sizes in data units (`resolveBar`); on a log position axis, plotly's widths are data units too, which we don't do.
  for (const t of data) {
    if (t.visible === false || (converters[xAxisIdOf(t)].type !== 'log' && converters[yAxisIdOf(t)].type !== 'log')) continue
    if (typeOf(t) === 'bar') {
      if (converters[barOrientation(t as BarTrace) === 'v' ? xAxisIdOf(t) : yAxisIdOf(t)].type === 'log') report('bar', 'on a log position axis')
    } else if ((t as ScatterTrace).stackgroup) report('scatter.stackgroup', 'on a log axis')
  }
  // (unified hover's rows are a legend, which heatmaps aren't in)
  if ((layout.hovermode === 'x unified' || layout.hovermode === 'y unified') && data.some(t => t.type === 'heatmap' && t.visible !== false && t.hoverinfo !== 'skip')) {
    report('heatmap', `with \`hovermode: '${layout.hovermode}'\``)
  }
  const histograms = histogramModule ? histogramModule.binHistograms(histogramInputs(data, converters, report), barmode) : new Map<number, HistogramResult>()
  const resolved: Resolved[] = data.map((trace, index) => {
    const dfltColor = colorway[colorCnt % colorway.length]
    if (trace.visible !== false) colorCnt++
    const visible = trace.visible === undefined || trace.visible === true
    const convs = [converters[xAxisIdOf(trace)], converters[yAxisIdOf(trace)]] as const
    if (typeOf(trace) === 'bar') return resolveBar(trace as BarTrace, index, visible, dfltColor, ...convs, report)
    if (typeOf(trace) === 'scattergl') return resolveScatter(trace as unknown as ScatterTrace, index, visible, dfltColor, ...convs, layout.hovermode !== false, font, report, gl)
    if (typeOf(trace) === 'histogram') return resolveHistogram(trace as HistogramTrace, index, visible && histograms.has(index), dfltColor, histograms.get(index))
    if (typeOf(trace) === 'heatmap') return resolveHeatmap(trace as HeatmapTrace, index, visible, ...convs, heatmapModule)
    return resolveScatter(trace as ScatterTrace, index, visible, dfltColor, ...convs, layout.hovermode !== false, font, report)
  })
  stackScatters(resolved, data, converters)

  // plotly: scatter/grouping_defaults.ts — offset groups, per alignment group of bars along one position
  // axis, over the bar traces that aren't `visible: false`, in data order. In `group` mode only traces
  // with an `offsetgroup` make one (the others get slot 0); in other modes, those without share `''`.
  const offsetSlots = new Map<number, { offsetIndex: number, offsetGroups: number }>()
  {
    const alignments = new Map<string, Map<string, number>>()
    const members: { index: number, key: string, group: string }[] = []
    for (const r of resolved) {
      const t = data[r.index]
      if (r.kind !== 'bar' || t.visible === false) continue
      const { alignmentgroup = '', offsetgroup = '' } = t as BarTrace
      const key = JSON.stringify([r.orientation === 'v' ? r.xaxis : r.yaxis, r.orientation, alignmentgroup])
      const groups = alignments.get(key) ?? new Map<string, number>()
      alignments.set(key, groups)
      if ((barmode !== 'group' || offsetgroup) && !groups.has(offsetgroup)) groups.set(offsetgroup, groups.size)
      members.push({ index: r.index, key, group: offsetgroup })
    }
    for (const { index, key, group } of members) {
      const groups = alignments.get(key)!
      offsetSlots.set(index, { offsetIndex: groups.get(group) ?? 0, offsetGroups: groups.size })
    }
  }

  // Backgrounds (plotly: cartesian/layout_defaults.ts)
  const paperIn = layout.paper_bgcolor
  const plotIn = layout.plot_bgcolor
  const paperBg = paperIn ?? themed('paper', BACKGROUND)
  const plotBg = plotIn ?? themed('plot', BACKGROUND)

  const width = round(opts.width)
  const height = round(opts.height)
  const size = { width, height }
  const margin = {
    l: layout.margin?.l ?? DEFAULT_MARGIN.l,
    r: layout.margin?.r ?? DEFAULT_MARGIN.r,
    t: layout.margin?.t ?? DEFAULT_MARGIN.t,
    b: layout.margin?.b ?? DEFAULT_MARGIN.b,
  }
  const autoexpand = layout.margin?.autoexpand ?? true
  let legendResolved: ResolvedLegend | null = null
  if (showsLegend(data, layout)) {
    const inputs = [
      ...resolved.map(r => legendInputFor(data[r.index], r)).filter((x): x is LegendTraceInput => x !== null),
      // (after the traces', as plotly appends them)
      ...shapeLegendInputs(layout.shapes, themed('line', SHAPE_LINE)),
    ]
    legendResolved = resolveLegend(inputs, layout.legend ?? {}, {
      font,
      paperBg,
      borderDefault: themed('line', DEFAULT_LINE),
      barmode,
      buttons: opts.legendButtons,
    })
    if (!legendResolved.groups.length) legendResolved = null
  }
  const stripModule = legendResolved?.placement === 'x' ? need('strip', "legend.placement: 'x'") : undefined

  // Axis defaults (plotly: cartesian/layout_defaults.ts)
  const paperRgba = parseColor(paperIn ?? themeColors?.paper ?? BACKGROUND)
  const plotRgba = parseColor(plotIn ?? themeColors?.plot ?? BACKGROUND)
  const bgColor = paperRgba && plotRgba ? toRgbString(combine(plotRgba, paperRgba)) : null
  const noGrid = byAxis(() => false)
  // (`2dMap` traces: ticks outside by default)
  const outerTicks = byAxis(() => false)
  for (const t of resolved) {
    if (t.kind === 'bar') noGrid[t.orientation === 'h' ? t.yaxis : t.xaxis] = true
    if (t.kind === 'heatmap') outerTicks[t.xaxis] = outerTicks[t.yaxis] = true
  }
  const axes = byAxis(id => resolveAxis(id, layout[AXIS_KEY[id]] ?? {}, converters[id].type, converters[id].categories, font, bgColor, { showGrid: !noGrid[id], outerTicks: outerTicks[id] }, themed, themeColors))

  // Calc: per-trace extremes + bar geometry (data units)
  const forcing = byAxis((): TickForcing => ({}))
  const extremes = byAxis((): Extremes[] => [])
  const barResults = new Map<number, ReturnType<typeof barCrossTraceCalc>[number]>()
  const traceExtremes = new Map<number, { x: Extremes, y: Extremes }>()
  // plotly: scatter/calc.ts#setFirstScatter — the first scatter shown on each pair of axes (and stack group)
  const firstScatter = new Map<string, number>()
  const scatterGroup = (t: ResolvedScatter) => `${t.xaxis}${t.yaxis} ${t.stackgroup ?? ''}`
  for (const t of resolved) {
    if (t.kind === 'scatter' && t.visible && !firstScatter.has(scatterGroup(t))) firstScatter.set(scatterGroup(t), t.index)
  }
  for (const t of resolved) {
    if (t.kind !== 'scatter' || !t.visible) continue
    // plotly: scatter/calc.ts#calcAxisExpansion — cancels bars' min-dtick forcing on both axes
    forcing[t.xaxis].minDtick = 0
    forcing[t.yaxis].minDtick = 0
    // plotly: scatter/calc.ts#calcMarkerSize (a point the stack added pads by the minimum)
    const ppad = !t.hasMarkers ? 0
      : t.gl?.pad ? t.gl.pad
      : t.bubble ? (t.stack ? t.stack.i.map(di => di === null ? 3 : t.bubble!.ppad[di]) : t.bubble.ppad)
        : t.markerPad
    const xOpts = { padded: true, ppad, tozero: false }
    const yOpts = { padded: true, ppad, tozero: false }
    // fills reach zero on their axis (`tonext*` too, on the first trace), unless the trace closes on itself;
    // they're tight across it (x also without markers)
    const { fill } = t
    const n = min(t.x.length, t.y.length)
    const openEnded = n < 2 || t.x[0] !== t.x[n - 1] || t.y[0] !== t.y[n - 1]
    const first = firstScatter.get(scatterGroup(t)) === t.index
    if (openEnded && (fill === 'tozerox' || (fill === 'tonextx' && first))) xOpts.tozero = true
    else if (fill === 'tonexty' || fill === 'tozeroy' || (!t.hasMarkers && !t.hasText)) {
      xOpts.padded = false
      xOpts.ppad = 0
    }
    if (openEnded && (fill === 'tozeroy' || (fill === 'tonexty' && (first || t.stack)))) yOpts.tozero = true
    else if (fill === 'tonextx' || fill === 'tozerox') yOpts.padded = false
    traceExtremes.set(t.index, {
      x: findExtremes(t.x, xOpts, axes[t.xaxis].type),
      y: findExtremes(t.y, yOpts, axes[t.yaxis].type),
    })
  }
  for (const t of resolved) {
    if (t.kind !== 'heatmap' || !t.visible) continue
    // plotly: heatmap/calc.ts — cancels bars' min-dtick forcing; the cells' bounds, unpadded (log axes: their log10)
    forcing[t.xaxis].minDtick = 0
    forcing[t.yaxis].minDtick = 0
    const l = (id: AxisId, v: number[]) => axes[id].type === 'log' ? v.map(toLog) : v
    traceExtremes.set(t.index, {
      x: findExtremes(l(t.xaxis, t.calc.x), {}, axes[t.xaxis].type),
      y: findExtremes(l(t.yaxis, t.calc.y), {}, axes[t.yaxis].type),
    })
  }
  const barOpts = { mode: barmode, gap: layout.bargap ?? defaultBargap(resolved, data, barmode), groupgap: layout.bargroupgap ?? 0, total: layout.barnorm === 'percent' ? 100 as const : layout.barnorm === 'fraction' ? 1 as const : undefined }
  // plotly groups and stacks the bars of each pair of axes on their own
  for (const [xaxis, yaxis, orientation] of BAR_GROUPS) {
    const bars = resolved.filter((t): t is ResolvedBar => t.kind === 'bar' && t.visible && t.xaxis === xaxis && t.yaxis === yaxis && t.orientation === orientation)
    const xa = axes[xaxis]
    const ya = axes[yaxis]
    const [pa, sa] = orientation === 'v' ? [xa, ya] : [ya, xa]
    const inputs: BarInput[] = bars.map(t => ({
      orientation,
      pos: orientation === 'v' ? t.x : t.y,
      size: orientation === 'v' ? t.y : t.x,
      width: t.width,
      offset: t.offset,
      base: t.base,
      width1: t.histogram?.width1,
      ...offsetSlots.get(t.index),
    }))
    const results = barCrossTraceCalc(inputs, barOpts, pa.type, sa.type, forcing[pa.id])
    results.forEach((r, k) => {
      barResults.set(bars[k].index, r)
      traceExtremes.set(bars[k].index, orientation === 'v'
        ? { x: r.posExtremes, y: r.sizeExtremes }
        : { x: r.sizeExtremes, y: r.posExtremes })
    })
  }
  // `layout.groupmeans` (pltly): over the bars as laid out, unless given (and not along stacks)
  const gm = layout.groupmeans
  let showMeans = !!gm && gm.visible !== false
  if (showMeans && (barmode === 'stack' || barmode === 'relative')) {
    report('layout.groupmeans', `with \`barmode: '${barmode}'\``)
    showMeans = false
  }
  const groupMeans = showMeans ? opts.groupMeans ?? figureGroupMeans(data, resolved, barResults, gm!.window) : undefined
  // `layout.stacktotals` (pltly): each group of stacked bars' stacks, from the bars as laid out
  const st = layout.stacktotals
  let showTotals = !!st && st.visible !== false
  if (showTotals && barmode !== 'stack' && barmode !== 'relative') {
    report('layout.stacktotals', `with \`barmode: '${barmode}'\``)
    showTotals = false
  }
  const stackGroups = showTotals ? figureStacks(data, resolved, barResults, id => axes[id].type, report) : []
  // plotly: autorange.ts#concatExtremes iterates the axis's traces in data order
  for (const t of resolved) {
    const e = traceExtremes.get(t.index)
    if (!e) continue
    extremes[t.xaxis].push(e.x)
    extremes[t.yaxis].push(e.y)
  }
  const measure = opts.measureText ?? defaultMeasureText()
  const positions = byAxis(id => axisPosition(axes[id]))
  // plotly `shapePositionToRange`: on log axes, shapes take data values (annotations and images, log10 units)
  const shapePositions = byAxis(id => axes[id].type === 'log' ? (v: AxisInput | null | undefined) => toLog(positions[id](v)) : positions[id])
  const shapes = resolveShapes(layout.shapes ?? [], shapePositions, { x: defaultXRef(used), y: defaultYRef(used) }, themed('line', SHAPE_LINE))
  const images: ResolvedImage[] = imagesModule ? imagesModule.resolveImages(layout.images ?? [], positions) : []
  const annotations = resolveAnnotations(layout.annotations ?? [], { toCalc: positions, dfltXRef: defaultXRef(used), dfltYRef: defaultYRef(used), font, dfltLineColor: themed('line', DEFAULT_LINE), measure })
  if (data.length) {
    for (const id of axisIds) {
      extremes[id].push(...annotationExtremes(annotations, id, axes[id].type), ...shapeExtremes(shapes, id, axes[id].type))
    }
  }
  // stack totals: room past each stack's end (their texts as formatted later, so far as their size along the axis)
  const totalsPad = st?.pad ?? 3
  const totalFont = (k: number) => {
    const c = st?.font?.color
    return { family: st?.font?.family ?? font.family, size: st?.font?.size ?? font.size, color: (Array.isArray(c) ? c[k] : c) ?? font.color }
  }
  const totalText = (k: number, total: number, label: string) => st?.text?.[k] ?? templateString(st?.texttemplate ?? '%{total}', { total }, { totalLabel: label })
  for (const g of stackGroups) {
    const shown = g.stacks.filter(s => s.total > 0)
    if (!shown.length) continue
    const extents = shown.map(s => {
      const box = linesBox(totalText(s.k, s.total, String(s.total)), totalFont(s.k), measure)
      return totalsPad + (g.orientation === 'v' ? box.height : box.width)
    })
    extremes[g.orientation === 'v' ? g.yaxis : g.xaxis].push(findExtremes(shown.map(s => s.end), { ppad: extents, ppadMin: 0 }, 'linear'))
  }
  const { panels, panelsOf, anchor, mainAxis } = subplotLayout(data, layout, used)
  const constraints = scaleanchorModule ? scaleanchorModule.constraintGroups(layout, axisIds, id => axes[id].type) : []
  // plotly: axes.ts#hasBarsOrFill — over the axis's main subplot
  const hasBarsAlong = byAxis(id => {
    const panel = panels[panelsOf[id]?.[0]]
    return !!panel && resolved.some(t => t.kind === 'bar' && t.visible && t.orientation === (letterOf(id) === 'x' ? 'h' : 'v') && t.xaxis === panel.xaxis && t.yaxis === (letterOf(id) === 'y' ? id : panel.yaxes[0]))
  })
  /** plotly `_anchorAxis` (an overlaying `yaxis2`'s is `yaxis`'s; an unused axis's, the other letter's first). */
  const anchorOf = (id: AxisId): AxisId => anchor[mainAxis[id] ?? id] ?? (letterOf(id) === 'x' ? 'y' : 'x')
  // plotly: position_defaults.ts — an axis's `domain` (an overlaying `yaxis2` has `yaxis`'s)
  const domainOf = (id: AxisId) => layout[AXIS_KEY[mainAxis[id] ?? id]]?.domain ?? [0, 1]
  const domains = byAxis(domainOf)

  const passes = layoutPasses({
    margin,
    autoexpand,
    size,
    legend: legendResolved,
    colorbars: resolved.flatMap(r => r.kind === 'heatmap' && r.colorbar ? [r.colorbar] : []),
    layoutColorbar: heatmapModule?.layoutColorbar,
    font,
    axes: axisIds.map(id => axes[id]),
    measure,
    itemSize: opts.legendItemSize,
    legendStrip: opts.legendStrip,
    legendStripTiers: opts.legendStripTiers,
    legendStripBand: opts.legendStripBand,
    strip: stripModule,
    legendAt: (mapped, gs) => t => {
      if (!t.at) return null
      if (t.at.axis === 'paper') {
        const f = typeof t.at.x === 'number' ? t.at.x : NaN
        return f >= 0 && f <= 1 ? gs.l + gs.w * f : null
      }
      const m = mapped[t.at.axis]
      const l = shapePositions[t.at.axis](t.at.x as AxisInput)
      if (l === undefined || !isFinite(l)) return null
      const [a, b] = m.range.map(m.abs)
      const px = m.abs(l)
      return px >= min(a, b) - 0.5 && px <= max(a, b) + 0.5 ? px : 'off'
    },
    report,
    drawAxes: (gs, prev) => {
      const autoranged = byAxis(id => {
        const d = domains[id]
        const [offset, length] = letterOf(id) === 'x' ? [gs.l + gs.w * d[0], gs.w * (d[1] - d[0])] : [gs.t + gs.h * (1 - d[1]), gs.h * (d[1] - d[0])]
        return mapAxis(axes[id], resolveRange(axes[id], extremes[id], length), offset, length)
      })
      // plotly: plot_api.ts#doAutoRangeAndConstraints — `scaleanchor`s, after autorange
      const constrained: Partial<Record<AxisId, [number, number]>> = scaleanchorModule ? scaleanchorModule.enforce(constraints, autoranged, layout) : {}
      const fitted = byAxis(id => {
        const range = constrained[id]
        const A = autoranged[id]
        return range ? mapAxis(A.ax, range, A.offset, A.length) : A
      })
      const sceneOf = (id: AxisId, mapped: Record<AxisId, Mapped>, sync?: { main: Mapped, ticks: Ticks, step?: number }) => axisScene(mapped[id], {
        sync,
        anchor: mapped[anchorOf(id)],
        // (an axis in use is in a panel)
        counters: (panelsOf[id] ?? [0]).map(i => letterOf(id) === 'x' ? panels[i].yaxes.map(y => mapped[y]) : [mapped[panels[i].xaxis]]),
        edges: domains[anchorOf(id)],
        forcing: forcing[id],
        hasBarsAlong: hasBarsAlong[id],
        measure,
        paper: { width, height },
        prev: prev[id],
        // plotly: axes.ts#drawOne returns early for a hidden axis (`axis_defaults.ts` doesn't even read its lines, ticks or title)
        drawn: used.has(id) && axes[id].input.visible !== false,
      })
      // `tickmode: 'sync'`: y2's ticks where y's are, so y's first (its ticks don't depend on y2). With `syncround`
      // (pltly), an autoranged linear y2 stretches its range until the values there are round: it has to fit its data
      // and markers, not the 5% autorange padding (which could double the step for a few px).
      const y2 = axes.y2
      const yFirst = mainAxis.y2 === 'y' && y2.input.tickmode === 'sync' ? sceneOf('y', fitted) : undefined
      const unpadded = (ext: Extremes[]) => ext.map(({ min, max }) => ({ min: min.map(e => ({ ...e, extrapad: false })), max: max.map(e => ({ ...e, extrapad: false })) }))
      const round = yFirst && (y2.input as Y2AxisLayout).syncround && y2.type === 'linear' && autorangeOf(y2) === true && !constrained.y2
        ? syncRoundRange(yFirst.ticks, resolveRange(y2, unpadded(extremes.y2), fitted.y2.length))
        : null
      const mapped = round ? { ...fitted, y2: mapAxis(y2, round.range, fitted.y2.offset, fitted.y2.length) } : fitted
      const results = byAxis(id => id === 'y' && yFirst ? yFirst : sceneOf(id, mapped, id === 'y2' && yFirst ? { main: mapped.y, ticks: yFirst.ticks, step: round?.step } : undefined))
      const subplots = panels.map(({ id, xaxis, yaxes }): Subplot => {
        const X = mapped[xaxis]
        const Y = mapped[yaxes[0]]
        return { id, xaxis, yaxes, x: X.offset, y: Y.offset, width: X.length, height: Y.length }
      })
      const main = subplots[0]
      return { plot: { x: main.x, y: main.y, width: main.width, height: main.height }, subplots, mapped, results }
    },
  })
  const { plot, subplots, mapped, results } = passes.axes

  // plotly: plots.ts `_hasClipOnAxisFalse`, per subplot: a trace that reads `cliponaxis` (a bar with labels, a
  // scatter with markers or labels) sets it false. Labels of out-of-range bars and points are then hidden, on
  // every trace of the subplot.
  const clipOnAxisFalse = new Set(resolved.filter(r => data[r.index].visible !== false && (data[r.index] as { cliponaxis?: boolean }).cliponaxis === false && (
    r.kind === 'bar' ? (data[r.index] as BarTrace).textposition !== 'none' : r.kind === 'scatter' && (r.hasMarkers || r.hasText)
  )).map(r => `${r.xaxis}${r.yaxis}`))
  const { uniformtext } = layout
  const textArgs = { font, measure, minSize: uniformtext?.mode ? uniformtext.minsize : undefined, scaledPad: layout.bartextpad === 'scaled', autoAngle: layout.barautoangle }
  const heatmapMarks: HeatmapMark[] = []
  const barMarks: BarMark[] = []
  const scatterMarks: ScatterMark[] = []
  const filled: Filled[] = []
  for (const t of resolved) {
    if (!t.visible) continue
    if (t.kind === 'heatmap') {
      const mark = heatmapMark(t, data[t.index] as HeatmapTrace, mapped[t.xaxis], mapped[t.yaxis], heatmapModule!)
      if (mark) heatmapMarks.push(mark)
      continue
    }
    // (`scattergl` points aren't SVG: plotly's `hideOutsideRangePoint` doesn't reach them)
    const X = mapped[t.xaxis]
    const Y = mapped[t.yaxis]
    const formats = { hideOutside: clipOnAxisFalse.has(`${t.xaxis}${t.yaxis}`) && !(t.kind === 'scatter' && t.gl), xFormat: results[t.xaxis].tickState, yFormat: results[t.yaxis].tickState }
    if (t.kind === 'bar') barMarks.push(barMark(t, data[t.index] as BarTrace, barResults.get(t.index)!, X, Y, barOpts, { ...textArgs, ...formats }))
    else {
      const segments = t.gl ? glSegments(t, X, Y) : scatterSegments(t, X, Y)
      const mark = scatterMark(t, data[t.index] as ScatterTrace, zorderOf(data[t.index]), segments, X, Y, { font, ...formats })
      scatterMarks.push(mark)
      filled.push({ r: t, mark, segments, zero: { x: zeroPx(X), y: zeroPx(Y) } })
    }
  }
  // plotly: bar/style.ts — stacked bars (of more than one drawn trace), and gapless bars without an outline, turn off
  // antialiasing, so no seam opens between neighbors
  for (const m of barMarks) {
    m.crisp = (barmode === 'stack' && barMarks.length > 1) || (barOpts.gap === 0 && barOpts.groupgap === 0 && !(data[m.trace] as BarTrace).marker?.line?.width)
  }
  scatterFills(filled)
  if (uniformtext?.mode) uniformBarTexts(barMarks.map(b => b.texts), uniformtext).forEach((texts, i) => { barMarks[i].texts = texts })
  for (const m of barMarks) if (m.texts.some(t => t.within)) m.texts = keptWithin(m.texts)
  // `groupmeans`' lines don't run through outside labels: they lift past them
  if (groupMeans) {
    const width = gm!.line?.width ?? 3
    const clearance = max(width, gm!.underlay?.width ?? width + 3) / 2 + 1
    for (const m of barMarks) {
      const r = resolved.find(r => r.index === m.trace)
      const isH = r?.kind === 'bar' && r.orientation === 'h'
      const g = groupMeans.groups.find(g => g.xaxis === m.xaxis && g.yaxis === m.yaxis && g.orientation === (isH ? 'h' : 'v'))
      if (!g || !m.texts.some(t => t.position === 'outside')) continue
      const [P, S] = isH ? [mapped[m.yaxis], mapped[m.xaxis]] : [mapped[m.xaxis], mapped[m.yaxis]]
      // (on a log value axis, calc units are log10s)
      const size = (v: number) => S.ax.type === 'log' ? toLog(v) : v
      const lines = g.segments.flatMap(({ p0, s0, p1, s1 }): PxSegment[] => {
        const [v0, v1] = [size(s0), size(s1)]
        return v0 === undefined || v1 === undefined ? [] : [{ p0: P.abs(p0), s0: S.abs(v0), p1: P.abs(p1), s1: S.abs(v1) }]
      })
      m.texts = clearOfLines(m.texts, lines, isH, clearance)
    }
  }

  const hover = hoverModel({
    data,
    layout,
    resolved,
    barResults,
    axes: byAxis(id => ({ mapped: mapped[id], ...results[id] })),
    used,
    anchorOf,
    subplots: panels.map(({ xaxis, yaxes }) => ({ xaxis, yaxes })),
    font,
    barmode,
    size: { width, height },
    groupMeans,
  })

  // stack totals, past their stacks' ends (where those show), with their priorities; and the label each stands in
  // for, a stack's only segment's (`soletext: 'hide'`), by trace and point
  const totals = stackGroups.flatMap(g => {
    const isH = g.orientation === 'h'
    const sizeId = isH ? g.xaxis : g.yaxis
    const [P, S] = isH ? [mapped[g.yaxis], mapped[g.xaxis]] : [mapped[g.xaxis], mapped[g.yaxis]]
    const priorities = totalPriorities(g.stacks, st!.priority)
    return g.stacks.flatMap(s => {
      const center = (s.p0 + s.p1) / 2
      if (!(s.total > 0) || !inRange(P, center) || !inRange(S, s.end)) return []
      const label = dataHoverLabelText(results[sizeId].tickState, s.total, S.ax.input.hoverformat)
      const f = totalFont(s.k)
      const box = linesBox(totalText(s.k, s.total, label), f, measure)
      const placed = stackTotalBox({ box, font: f, horizontal: isH, center: P.abs(center), end: S.abs(s.end), dir: S.m > 0 ? 1 : -1, pad: totalsPad })
      const scene: StackTotalScene = { xaxis: g.xaxis, yaxis: g.yaxis, k: s.k, total: s.total, ...placed }
      return [{ scene, priority: priorities[s.k], sole: st!.soletext === 'show' || !s.sole ? undefined : `${s.sole.trace} ${s.sole.i}` }]
    })
  })
  const soleOf = new Map(totals.flatMap((t, j) => t.sole === undefined ? [] : [[t.sole, j] as const]))

  // `annotationoverlap: 'hide'`: annotations that overlap give way by `priority`, and stack totals take part; with
  // `bartextpriority` (pltly), bar labels too, at that priority, the later trace's first (drawn over the earlier's),
  // shrinking to `bartextminsize` before they give way; a stack's only segment's label, after its total, and only
  // where that gives way
  const hiding = layout.annotationoverlap === 'hide'
  const labelPriority = hiding ? layout.bartextpriority : undefined
  const minsize = layout.bartextminsize
  const labels = labelPriority === undefined ? [] : [...barMarks].reverse().flatMap(m => m.texts.map(t => {
    const sizes = minsize === undefined ? [] : shrunkBarTexts(t, minsize)
    const unless = soleOf.get(`${m.trace} ${t.i}`)
    return { t, sizes, box: barTextBox(t), priority: labelPriority, ...sizes.length && { smaller: sizes.map(barTextBox) }, ...unless !== undefined && { unless } }
  }))
  const { annotations: laidAnnotations, othersKept } = layoutAnnotations(annotations, {
    axes: mapped,
    gs: passes.gs,
    size,
    hoverlabel: layout.hoverlabel,
    measure,
    hideOverlaps: hiding ? { priority: i => layout.annotations![i].priority ?? 0, others: [...totals.map(t => ({ box: t.scene.box, priority: t.priority })), ...labels] } : undefined,
  })
  const totalKept = totals.map((_, j) => !hiding || othersKept[j] !== null)
  const labelKept = othersKept.slice(totals.length)
  // each label as kept (maybe smaller), or `null` where it gives way; and those whose stack's total stands in for them
  const fitted = new Map(labels.map((l, k) => { const j = labelKept[k]; return [l.t, j === null ? null : j ? l.sizes[j - 1] : l.t] }))
  const replaced = new Set([...soleOf].flatMap(([key, j]) => totalKept[j] ? [key] : []))
  const shownBars = replaced.size || labels.some((l, k) => labelKept[k] !== 0)
    ? barMarks.map(m => ({ ...m, texts: m.texts.flatMap(t => {
      if (replaced.has(`${m.trace} ${t.i}`)) return []
      const f = fitted.get(t)
      return f === undefined ? [t] : f ? [f] : []
    }) }))
    : barMarks

  return {
    width,
    height,
    paperBg,
    plotBg,
    plot,
    subplots,
    font,
    xaxis: results.x.scene,
    xaxis2: used.has('x2') ? results.x2.scene : null,
    constraints,
    yaxis: results.y.scene,
    yaxis2: used.has('y2') ? results.y2.scene : null,
    heatmaps: heatmapMarks,
    bars: shownBars,
    ...layout.bartextlayer === 'above' && { barTextAbove: true as const },
    scatters: scatterMarks,
    colorbars: passes.colorbars,
    shapes: layoutShapes(shapes, byAxis(id => mapped[id].abs), passes.gs),
    ...totals.length > 0 && { stackTotals: totals.filter((_, j) => totalKept[j]).map(t => t.scene) },
    ...groupMeans && { groupMeans: { lines: layoutShapes(groupMeanShapes(groupMeans, gm!, axes, font.color, paperBg), byAxis(id => mapped[id].abs), passes.gs).above, calc: groupMeans } },
    images: imagesModule ? imagesModule.layoutImages(images, byAxis(id => mapped[id].abs), passes.gs) : NO_IMAGES,
    annotations: laidAnnotations,
    legend: passes.legend,
    title: mainTitle(layout, font, passes.gs, size),
    hover,
  }
}

interface DrawnAxes {
  plot: Scene['plot']
  subplots: Subplot[]
  mapped: Record<AxisId, Mapped>
  results: Record<AxisId, AxisResult>
}

/**
 * plotly's draw → push → re-margin sequence (`plot_api.ts#_doPlot` + `plots.ts#doAutoMargin`), pure:
 * 1. `marginPushers`: the legend is laid out against the current margins and pushes; `doAutoMargin`
 *    combines every push registered so far (incl. the axes' from the previous pass); if that moved the
 *    margins by >1px, `marginPushersAgain` repeats it once.
 * 2. Autorange, then the axes (ticks, labels, titles) are drawn against those margins; axes with
 *    `automargin` push.
 * 3. The final `doAutoMargin`: if the margins moved by >1px, plotly redraws everything (step 1) with
 *    the new ones, at most `3 × (1 + #pushers)` times; the last draw is what's on screen.
 * The returned plot area is the one the last pass drew with (plotly's `_size` may hold a ≤1px newer
 * value that nothing was drawn with).
 */
function layoutPasses(args: {
  margin: { l: number, r: number, t: number, b: number }
  autoexpand: boolean
  size: { width: number, height: number }
  legend: ResolvedLegend | null
  colorbars: ColorbarInput[]
  /** (from the `heatmap` module: there are colorbars only with it) */
  layoutColorbar?: HeatmapModule['layoutColorbar']
  font: { family: string, size: number, color: string }
  axes: ResolvedAxis[]
  measure: MeasureText
  itemSize?: LegendItemSize
  legendStrip?: readonly StripTier[]
  legendStripTiers?: number
  legendStripBand?: number
  strip?: StripModule
  /** `legend.placement: 'x'`: an item's x, in px, by the axes as drawn (`'off'`: off its axis's range) */
  legendAt: (mapped: Record<AxisId, Mapped>, gs: PlotSize) => (t: LegendTraceInput) => number | null | 'off'
  report: Report
  drawAxes: (gs: PlotSize, prev: Record<AxisId, AxisPrev>) => DrawnAxes
}): { gs: PlotSize, legend: LegendScene | null, colorbars: ColorbarScene[], axes: DrawnAxes } {
  const { margin, autoexpand, size, legend: L, axes, measure, report } = args
  let legendPush: MarginPush | null = null
  let legendReserved: Partial<Margins> | null = null
  let colorbarPushes: (MarginPush | null)[] = []
  // (container-referenced colorbars take a side's margin, past the requested one and the pushes)
  let colorbarAdded: Partial<Margins>[] = []
  let axisPushes: (MarginPush | null)[] = []
  const doAutoMargin = () => autoexpand
    ? autoMargins(margin, size, [legendPush, ...colorbarPushes, ...axisPushes].filter((p): p is MarginPush => !!p), legendReserved ? [legendReserved] : [], colorbarAdded)
    : autoMargins(margin, size, [])
  // plotly `_pushmarginIds`: the legend (registered when it pushes), each colorbar, and every `automargin` axis
  const nIds = (L && autoexpand ? 1 : 0) + (autoexpand ? args.colorbars.length : 0) + axes.filter(ax => ax.automargin).length
  // (plotly sizes colorbars' defaults by the plot area the margins asked for)
  const base = { w: size.width - margin.l - margin.r, h: size.height - margin.t - margin.b }
  const maxRedraws = 3 * (1 + nIds)
  let gs = baseSize(margin, size)
  let redraws = 0
  let prev = byAxis((): AxisPrev => ({ angle: null, redraw: false }))
  for (;;) {
    const oldMargins = gs
    let legend: LegendScene | null = null
    let colorbars: ColorbarScene[] = []
    // (a strip over the plot: laid out by the axes' x, after them; its push is the top margin, which doesn't move x)
    // (without the `strip` module, a row)
    const strip = L?.placement === 'x' && !!args.strip
    const marginPushers = () => {
      if (L && !strip) {
        const r = layoutLegend(L, gs, size, autoexpand, measure, args.itemSize)
        legend = r.scene
        if (autoexpand) {
          legendPush = r.push
          legendReserved = r.reserved
        }
      }
      const cbs = args.colorbars.map(cb => args.layoutColorbar!(cb, gs, { base, paper: size, font: args.font, measure }))
      colorbars = cbs.map(c => c.scene)
      if (autoexpand) {
        colorbarPushes = cbs.map(c => c.push)
        colorbarAdded = cbs.flatMap(c => c.added ? [c.added] : [])
      }
      gs = doAutoMargin()
    }
    marginPushers()
    if (didMarginChange(oldMargins, gs)) marginPushers()
    const drawn = args.drawAxes(gs, prev)
    if (autoexpand) axisPushes = axes.map(ax => drawn.results[ax.id].push)
    if (L && strip) {
      const r = layoutLegend(L, gs, size, autoexpand, measure, args.itemSize, args.legendAt(drawn.mapped, gs), args.legendStrip, args.legendStripTiers, args.legendStripBand, args.strip)
      legend = r.scene
      if (autoexpand) legendPush = r.push
    }
    const gsNew = doAutoMargin()
    if (didMarginChange(gs, gsNew) && ++redraws < maxRedraws) {
      gs = gsNew
      prev = byAxis(id => ({ angle: drawn.results[id].scene.tickAngle, redraw: true }))
      continue
    }
    return { gs, legend, colorbars, axes: drawn }
  }
}

/** The main title (`layout.title`). plotly: plot_api/subroutines.ts#drawMainTitle + `getMainTitleX/Y`,
 *  `getMainTitleDy`, `getMainTitleTextAnchor`; defaults from plots.ts#supplyLayoutGlobalDefaults
 *  (`x` 0.5, `y` 'auto', anchors 'auto', `xref`/`yref` 'container', font size `round(1.4 × font.size)`).
 *  `lib/anchor_utils.ts` decides 'auto' anchors. */
function mainTitle(layout: Layout, font: { family: string, size: number, color: string }, gs: PlotSize, size: { width: number, height: number }): MainTitleScene | null {
  const t = typeof layout.title === 'string' ? { text: layout.title } : layout.title
  const text = (t?.text ?? '').trim()
  if (!t || !text) return null
  const x = t.x ?? 0.5
  const y = t.y ?? 'auto'
  const xanchor = t.xanchor ?? 'auto'
  const yanchor = t.yanchor ?? 'auto'
  const pad = { t: t.pad?.t ?? 0, r: t.pad?.r ?? 0, b: t.pad?.b ?? 0, l: t.pad?.l ?? 0 }
  const xref = t.xref ?? 'container'
  const yref = t.yref ?? 'container'
  const isRight = xanchor === 'right' || (xanchor === 'auto' && x >= 2 / 3)
  const isLeft = xanchor === 'left' || (xanchor === 'auto' && x <= 1 / 3)
  const anchor = isRight ? 'end' : isLeft ? 'start' : 'middle'
  const yNum = typeof y === 'number' ? y : NaN
  const isTop = yanchor === 'top' || (yanchor === 'auto' && yNum >= 2 / 3)
  const isMiddle = yanchor === 'middle' || (yanchor === 'auto' && yNum > 1 / 3 && yNum < 2 / 3)
  const dy = isTop ? CAP_SHIFT : isMiddle ? MID_SHIFT : 0
  const hPad = anchor === 'start' ? pad.l : anchor === 'end' ? -pad.r : 0
  const tx = (xref === 'paper' ? gs.l + gs.w * x : size.width * x) + hPad
  const vPad = dy === 0 ? -pad.b : dy === CAP_SHIFT ? pad.t : 0
  const ty = y === 'auto'
    ? gs.t / 2
    : (yref === 'paper' ? gs.t + gs.h - gs.h * y : size.height - size.height * y) + vPad
  return {
    text,
    lines: splitLines(text),
    x: tx,
    y: ty,
    dy,
    anchor,
    font: {
      family: t.font?.family ?? font.family,
      size: t.font?.size ?? round(font.size * 1.4),
      color: t.font?.color ?? font.color,
    },
  }
}

/** plotly: type_defaults.ts#getFirstNonEmptyTrace (over the axis's traces: not `visible: false`; a heatmap's `x0` /
 *  `y0` counts). */
/** A plot area's id (plotly's subplot id): its x axis, then the first y axis drawn in it. */
export type SubplotId = `${XAxisId}${YAxisId}`

/** The plot areas, and each axis's place among them. */
interface SubplotLayout {
  /** In plotly's order (`subplotSort`): `xy`, `xy2`, `x2y`, `x2y2`; an overlaying `yaxis2` drawn in `y`'s. */
  panels: { id: SubplotId, xaxis: XAxisId, yaxes: YAxisId[] }[]
  /** Each axis's panels, the one it's drawn in (its main subplot) first. */
  panelsOf: Record<AxisId, number[]>
  /** The axis each is drawn along (plotly `anchor`). */
  anchor: Record<AxisId, AxisId>
  /** `y` for an overlaying `y2` (plotly `_mainAxis`), else the axis itself. */
  mainAxis: Record<AxisId, AxisId>
}

/**
 * plotly: plots.ts#supplyTraceDefaults (every trace's axes make a subplot, hidden ones too) and #linkSubplots,
 * cartesian/index.ts#finalizeSubplots (an axis on no trace's subplot gets one with its anchor), position_defaults.ts
 * (`anchor` defaults to the first counter axis in use; `overlaying`), and plots.ts#findMainSubplot.
 */
function subplotLayout(data: readonly Trace[], layout: Layout, used: ReadonlySet<AxisId>): SubplotLayout {
  const xs = (['x', 'x2'] as const).filter(id => used.has(id))
  const ys = (['y', 'y2'] as const).filter(id => used.has(id))
  const key = (x: XAxisId, y: YAxisId): SubplotId => `${x}${y}`
  const pairs = new Map<SubplotId, [XAxisId, YAxisId]>()
  for (const t of data) pairs.set(key(xAxisIdOf(t), yAxisIdOf(t)), [xAxisIdOf(t), yAxisIdOf(t)])
  const anchor = {} as Record<AxisId, AxisId>
  for (const x of xs) anchor[x] = ys.includes(layout[AXIS_KEY[x]]?.anchor as YAxisId) ? layout[AXIS_KEY[x]]!.anchor! : ys[0]
  for (const y of ys) anchor[y] = xs.includes(layout[AXIS_KEY[y]]?.anchor as XAxisId) ? layout[AXIS_KEY[y]]!.anchor! : xs[0]
  const paired = (id: AxisId) => [...pairs.values()].some(p => p.includes(id as never))
  for (const x of xs) if (!paired(x)) pairs.set(key(x, anchor[x] as YAxisId), [x, anchor[x] as YAxisId])
  for (const y of ys) if (!paired(y)) pairs.set(key(anchor[y] as XAxisId, y), [anchor[y] as XAxisId, y])
  // (`subplotSort`: by the x axis's number, then the y axis's)
  const sorted = [...pairs.values()].sort(([xa, ya], [xb, yb]) => Number(xa === 'x2') - Number(xb === 'x2') || Number(ya === 'y2') - Number(yb === 'y2'))
  const overlaying = layout.yaxis2?.overlaying === 'y' && used.has('y') && used.has('y2')
  const mainAxis = { x: 'x', x2: 'x2', y: 'y', y2: overlaying ? 'y' : 'y2' } as Record<AxisId, AxisId>
  const panels: SubplotLayout['panels'] = []
  for (const [x, y] of sorted) {
    const main = mainAxis[y] as YAxisId
    const panel = panels.find(p => p.xaxis === x && p.yaxes[0] === main)
    if (!panel) panels.push({ id: key(x, main), xaxis: x, yaxes: main === y ? [y] : [main, y] })
    else if (!panel.yaxes.includes(y)) panel.yaxes.push(y)
  }
  const panelOf = (x: AxisId, y: AxisId) => panels.findIndex(p => p.xaxis === x && p.yaxes.includes(y as YAxisId))
  const panelsOf = {} as Record<AxisId, number[]>
  for (const id of [...xs, ...ys]) {
    const isX = letterOf(id) === 'x'
    const own = panels.flatMap((p, i) => (isX ? p.xaxis === id : p.yaxes.includes(id as YAxisId)) ? [i] : [])
    // plotly `findMainSubplot`: with its (main axis's) anchor's main axis, else the first it's in
    const counter = mainAxis[anchor[mainAxis[id]]]
    const main = isX ? panelOf(id, counter) : panelOf(counter, id)
    panelsOf[id] = main >= 0 ? [main, ...own.filter(i => i !== main)] : own
  }
  return { panels, panelsOf, anchor, mainAxis }
}

function firstAxisTrace(data: readonly Trace[], letter: 'x' | 'y'): Trace | undefined {
  for (const t of data) {
    if (t.visible === false) continue
    const v = t[letter]
    if ((v && v.length) || (t.type === 'heatmap' && t[`${letter}0`])) return t
  }
  return undefined
}

/** plotly: type_defaults.ts — from the first trace with data on the axis; a histogram's count axis is linear. */
function autoTypeOf(on: readonly Trace[], letter: 'x' | 'y'): AxisType {
  const t = firstAxisTrace(on, letter)
  if (t?.type === 'histogram' && letter === (histogramOrientation(t) === 'v' ? 'y' : 'x')) return 'linear'
  // plotly: `d0[axLetter] || [d0[axLetter + '0']]`
  return autoType(t?.type === 'heatmap' && !t[letter] ? [t[`${letter}0`] as Datum] : t?.[letter])
}

/** plotly: histogram/defaults.ts — `'h'` only when there's y but no x. */
function histogramOrientation(t: HistogramTrace): 'v' | 'h' {
  return t.orientation ?? (t.y && !t.x ? 'h' : 'v')
}

/** The histograms to bin: those not `visible: false`, with data, on a linear position axis. plotly:
 *  histogram/defaults.ts (the sample and aggregated coordinates, the length), cross_trace_defaults.ts. */
function histogramInputs(data: readonly Trace[], converters: Record<AxisId, AxisConverter>, report: Report): HistogramInput[] {
  const out: HistogramInput[] = []
  data.forEach((trace, index) => {
    if (trace.type !== 'histogram' || trace.visible === false) return
    const orientation = histogramOrientation(trace)
    const yaxis = yAxisIdOf(trace)
    const posAxis = orientation === 'v' ? 'x' : yaxis
    const type = converters[posAxis].type
    if (type !== 'linear') { report('histogram', `on a ${type} position axis`); return }
    const [sample, agg] = orientation === 'v' ? [trace.x, trace.y] : [trace.y, trace.x]
    const len = trace.x && trace.y ? min(trace.x.length, trace.y.length) : sample?.length ?? 0
    if (!len || !sample) return
    const num = (v: Datum) => d2c(v, 'linear')
    out.push({
      index,
      trace,
      orientation,
      axes: 'x' + yaxis,
      posAxis,
      pos: sample.slice(0, len).map(num),
      ...agg && (trace.histfunc ?? 'count') !== 'count' && { counter: agg.slice(0, len).map(num) },
      shown: trace.visible === undefined || trace.visible === true,
    })
  })
  return out
}

/** A histogram's bins as bars: at their centers, their values long. */
function resolveHistogram(t: HistogramTrace, index: number, visible: boolean, dfltColor: string, bins: HistogramResult | undefined): ResolvedBar {
  const orientation = histogramOrientation(t)
  const { p, s } = bins ?? { p: [], s: [] }
  return {
    kind: 'bar',
    index,
    xaxis: xAxisIdOf(t),
    yaxis: yAxisIdOf(t),
    visible,
    opacity: t.opacity ?? 1,
    orientation,
    x: orientation === 'v' ? p : s,
    y: orientation === 'v' ? s : p,
    color: t.marker?.color ?? dfltColor,
    markerOpacity: t.marker?.opacity ?? 1,
    pattern: t.marker?.pattern,
    lineColor: t.marker?.line?.color ?? DEFAULT_LINE,
    lineWidth: t.marker?.line?.width ?? 0,
    ...bins && { histogram: bins },
  }
}

/** Each heatmap's cells (`HeatmapCalc`) and color range, by its `z` (an app's new trace object, or a spread, keeps its
 *  data), and what they're from */
const heatmapCalcs = new WeakMap<object, { from: unknown[], calc: HeatmapCalc, zrange: [number, number] }>()

/**
 * plotly: heatmap/defaults.ts + calc.ts, colorscale/defaults.ts + calc.ts — the cells (calcdata units: the data on log
 * axes, as plotly's), the color range and scale, and the colorbar (`showscale`, default true).
 */
function resolveHeatmap(t: HeatmapTrace, index: number, shown: boolean, xc: AxisConverter, yc: AxisConverter, m: HeatmapModule | undefined): ResolvedHeatmap {
  if (!m) {
    // (no `heatmap` module, and `strict: false`: left out)
    const calc: HeatmapCalc = { z: [], x: [], y: [], xc: null, yc: null, islinear: true }
    return { kind: 'heatmap', index, xaxis: xAxisIdOf(t), yaxis: yAxisIdOf(t), visible: false, opacity: 1, calc, zrange: [0, 1], color: () => [0, 0, 0, 0], colorbar: null, cell: () => null }
  }
  const { heatmapCalc, isValidZ, colorRange, colorscaleOf, colorScaleFunc, heatmapCell } = m
  const visible = shown && isValidZ(t.z)
  const axis = ({ type, conv, categories }: AxisConverter): HeatmapAxis => ({
    type,
    d2c: v => type === 'log' ? d2c(v as Datum, 'linear') : conv(v as Datum),
    categories,
  })
  // (kept while what they're from is the same: a pan lays the heatmap out each frame, and a big one's cleaning and
  // color range cost more than the rest of the layout)
  // (`x` / `y` by their values: an app's render may make them anew, and they cost a row, where the cells cost the grid)
  const from = [visible, t.x, t.y, t.x0, t.dx, t.y0, t.dy, t.transpose, xc.type, yc.type, xc.categories?.join('\u0000'), yc.categories?.join('\u0000'), t.zmin, t.zmax, t.zauto, t.zmid]
  const same = (a: unknown, b: unknown) => a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]))
  const zKey: object | null = typeof t.z === 'object' && t.z !== null ? t.z : null
  let kept = zKey ? heatmapCalcs.get(zKey) : undefined
  if (!kept || kept.from.some((v, i) => !same(v, from[i]))) {
    const calc = heatmapCalc({ z: visible ? t.z : [], x: t.x, y: t.y, x0: t.x0, dx: t.dx, y0: t.y0, dy: t.dy, transpose: t.transpose }, axis(xc), axis(yc))
    const zrange = colorRange(calc.z.flat(), { min: t.zmin, max: t.zmax, auto: t.zauto, mid: t.zmid })
    kept = { from, calc, zrange }
    if (zKey) heatmapCalcs.set(zKey, kept)
  }
  const { calc, zrange } = kept
  const scale = colorscaleOf(t.colorscale, t.reversescale)
  return {
    kind: 'heatmap',
    index,
    xaxis: xAxisIdOf(t),
    yaxis: yAxisIdOf(t),
    visible,
    opacity: t.opacity ?? 1,
    calc,
    zrange,
    color: colorScaleFunc(scale, zrange),
    colorbar: visible && t.showscale !== false ? { trace: index, scale, zrange, opts: t.colorbar ?? {} } : null,
    cell: heatmapCell,
  }
}

/** plotly: bar/layout_defaults.ts — no gaps between a histogram's bars (on a non-category position axis), unless
 *  `group` mode puts two bar traces on one subplot. */
function defaultBargap(resolved: Resolved[], data: readonly Trace[], barmode: BarMode): number {
  let gapless = false
  let gapped = false
  const subplots = new Set<string>()
  for (const r of resolved) {
    if (r.kind !== 'bar' || data[r.index].visible === false) continue
    if (barmode === 'group') {
      if (subplots.has(r.yaxis)) gapped = true
      subplots.add(r.yaxis)
    }
    if (data[r.index].type === 'histogram') gapless = true
  }
  return gapless && !gapped ? 0 : 0.2
}

function toCalc(values: Datum[] | undefined, conv: Converter, n: number, type: AxisType): (number | undefined)[] {
  // plotly: missing `x` / `y` default to the point index (`x0: 0`, `dx: 1`), in calc space (which on a log axis is
  // the data's, and 0 is invalid)
  if (!values) return Array.from({ length: n }, (_, i) => type === 'log' ? toLog(i) : i)
  return values.slice(0, n).map(conv)
}

function resolveScatter(
  t: ScatterTrace,
  index: number,
  visible: boolean,
  dfltColor: string,
  X: AxisConverter,
  Y: AxisConverter,
  hoverable: boolean,
  font: Scene['font'],
  report: Report,
  gl = false,
): ResolvedScatter {
  const n = min(t.x?.length ?? Infinity, t.y?.length ?? Infinity)
  const len = isFinite(n) ? n : 0
  // plotly: scatter/defaults.ts — lines+markers below PTS_LINESONLY (20) points, unless stacked
  const mode = t.mode ?? (len < 20 && !t.stackgroup ? 'lines+markers' : 'lines')
  const flags = mode.split('+')
  const hasLines = flags.includes('lines')
  const hasMarkers = flags.includes('markers')
  // plotly: scatter/line_defaults.ts — the line defaults to a scalar `marker.color`
  const lineColor = t.line?.color ?? t.marker?.color ?? dfltColor
  const lineWidth = t.line?.width ?? 2
  // plotly: scatter/marker_defaults.ts — marker color inherits an explicit line color
  const markerColor = t.marker?.color ?? t.line?.color ?? dfltColor
  const isBubble = Array.isArray(t.marker?.size)
  // plotly: scatter/stack_defaults.ts — a stack fills down to the trace below
  const fill = t.fill ?? (t.stackgroup ? 'tonexty' : 'none')
  // plotly: scatter/defaults.ts — `hoveron` defaults to points with markers or labels, and fills for `toself` / `tonext`
  const hoveron = t.hoveron ?? ([(hasMarkers || flags.includes('text')) && 'points', (fill === 'toself' || fill === 'tonext') && 'fills'].filter(Boolean).join('+') || 'points')
  if (visible && hoverable && fill !== 'none' && hoveron.includes('fills') && t.hoverinfo !== 'skip') report('scatter.hoveron', 'hover on fills')
  return {
    kind: 'scatter',
    index,
    xaxis: xAxisIdOf(t),
    yaxis: yAxisIdOf(t),
    visible,
    opacity: t.opacity ?? 1,
    dashName: t.line?.dash ?? 'solid',
    x: toCalc(t.x, X.conv, len, X.type),
    y: toCalc(t.y, Y.conv, len, Y.type),
    hasLines,
    hasMarkers,
    hasText: flags.includes('text'),
    lineColor,
    lineWidth,
    dash: gl ? glDash(t.line?.dash ?? 'solid', lineWidth) : dashStyle(t.line?.dash ?? 'solid', lineWidth),
    shape: t.line?.shape ?? 'linear',
    lineSegments: gl ? null : lineSegmentsOf(t.line?.segments, X, lineColor, lineWidth, t.line?.dash ?? 'solid'),
    markersFollowLine: t.marker?.color === undefined,
    markerColor,
    markerSize: isBubble ? meanSize(t.marker!.size as (number | null)[]) : t.marker?.size as number | undefined ?? 6,
    bubble: isBubble ? bubbleSizes(t.marker!, len) : null,
    markerPad: markerPad(isBubble ? null : t.marker?.size as number | undefined ?? 6, t.marker),
    gl: gl ? glMarkers(t.marker, len, hasMarkers, t.marker?.line?.width ?? (isBubble ? 1 : 0)) : null,
    // plotly: scatter/marker_defaults.ts — bubbles default to 0.7 opacity and a 1px outline in the background color
    markerOpacity: t.marker?.opacity ?? (isBubble ? 0.7 : 1),
    // (an explicit line color that differs from the marker's outlines it, with lines or not)
    markerLineColor: t.marker?.line?.color ?? (t.line?.color !== undefined && t.line.color !== markerColor ? t.line.color : isBubble ? '#fff' : DEFAULT_LINE),
    markerLineWidth: t.marker?.line?.width ?? (isBubble ? 1 : 0),
    markerSymbol: t.marker?.symbol ?? 'circle',
    // plotly: legend/style.ts#stylePoints — the first label's position and font (`textfont` defaults to `layout.font`)
    textSample: flags.includes('text')
      ? {
        position: at(t.textposition, 0) ?? 'middle center',
        color: at(t.textfont?.color, 0) ?? font.color,
        family: t.textfont?.family ?? font.family,
        shadow: at(t.textfont?.shadow, 0),
      }
      : null,
    // (plotly reads `connectgaps` only with lines)
    connectgaps: hasLines && (t.connectgaps ?? false),
    mode,
    fill,
    // plotly: scatter/fillcolor_defaults.ts — the line's color (with lines), else the marker's, at half opacity
    fillcolor: t.fillcolor ?? addOpacity(hasLines ? lineColor : hasMarkers ? markerColor : dfltColor, 0.5),
    hoverPoints: hoveron.includes('points'),
    stackgroup: t.stackgroup || null,
    stack: null,
  }
}

/** `line.segments`, resolved: by `x` (calc; ones with an invalid `x` dropped), each with the line's own style where
 *  it leaves one unset. */
function lineSegmentsOf(segments: LineSegment[] | undefined, X: AxisConverter, color: string, width: number, dash: Dash): ResolvedScatter['lineSegments'] {
  if (!segments?.length) return null
  return segments
    .map(s => ({ x: X.conv(s.x), color: s.color ?? color, width: s.width ?? width, dash: dashStyle(s.dash ?? dash, s.width ?? width) }))
    .filter((s): s is { x: number, color: string, width: number, dash: string } => isNum(s.x))
    .sort((a, b) => a.x - b.x)
}

/** Which of a line's styles (`line.segments`) a calc x is in: 0, the line's own, before the first segment's `x`. */
function styleIndex(segments: { x: number }[], x: number): number {
  let k = 0
  while (k < segments.length && x >= segments[k].x) k++
  return k
}

/** `line.segments`: each polyline cut at each segment's `x` (pixel `breaks`, in data order; `dir` -1 along a reversed
 *  axis), at a point on the line there, into runs of one style each (by style index: 0, the line's own). */
function styleRuns(polylines: Pt[][], breaks: number[], dir: number): Pt[][][] {
  const runs: Pt[][][] = Array.from({ length: breaks.length + 1 }, () => [])
  const styleAt = (x: number) => {
    let k = 0
    while (k < breaks.length && dir * (x - breaks[k]) >= 0) k++
    return k
  }
  for (const pl of polylines) {
    if (!pl.length) continue
    let k = styleAt(pl[0][0])
    let cur: Pt[] = [pl[0]]
    const add = (p: Pt) => {
      const last = cur[cur.length - 1]
      if (last[0] !== p[0] || last[1] !== p[1]) cur.push(p)
    }
    for (let j = 1; j < pl.length; j++) {
      const [a, b] = [pl[j - 1], pl[j]]
      const kb = styleAt(b[0])
      while (k !== kb) {
        // (the next break between a and b: a's style's start, going back; the next one's, going on)
        const bx = breaks[kb > k ? k : k - 1]
        const p: Pt = [bx, round2(a[1] + (bx - a[0]) / (b[0] - a[0]) * (b[1] - a[1]))]
        add(p)
        if (cur.length > 1) runs[k].push(cur)
        k += kb > k ? 1 : -1
        cur = [p]
      }
      add(b)
    }
    if (cur.length > 1) runs[k].push(cur)
  }
  return runs
}

/** plotly: bar/defaults.ts — `orientation` defaults to 'h' only when there's x but no y. */
function resolveBar(
  t: BarTrace,
  index: number,
  visible: boolean,
  dfltColor: string,
  X: { type: AxisType, conv: Converter },
  Y: { type: AxisType, conv: Converter },
  report: Report,
): ResolvedBar {
  const n = min(t.x?.length ?? Infinity, t.y?.length ?? Infinity)
  const len = isFinite(n) ? n : 0
  const orientation = barOrientation(t)
  // plotly stacks bars in data units, so on a log size axis their sizes (and bases) stay data, logged when drawn
  const dataUnits = (A: typeof X) => A.type === 'log' ? { type: 'linear' as const, conv: (v: Datum) => d2c(v, 'linear') } : A
  if (orientation === 'v') Y = dataUnits(Y)
  else X = dataUnits(X)
  // plotly: bar/cross_trace_calc.ts#initBase — `null`s on category axes. (On date axes, plotly reads the
  // sizes as durations from the base, which we don't.)
  const S = orientation === 'v' ? Y : X
  let base: (number | undefined)[] | undefined
  if (t.base !== undefined && S.type === 'date') report('bar.base', 'on a date value axis')
  else if (t.base !== undefined) {
    const at = (i: number) => S.type === 'category' ? undefined : S.conv(Array.isArray(t.base) ? t.base[i] : t.base as Datum)
    base = Array.from({ length: len }, (_, i) => at(i))
  }
  return {
    kind: 'bar',
    index,
    xaxis: xAxisIdOf(t),
    yaxis: yAxisIdOf(t),
    visible,
    opacity: t.opacity ?? 1,
    orientation,
    x: toCalc(t.x, X.conv, len, X.type),
    y: toCalc(t.y, Y.conv, len, Y.type),
    width: t.width,
    offset: t.offset,
    base,
    color: t.marker?.color ?? dfltColor,
    markerOpacity: t.marker?.opacity ?? 1,
    pattern: t.marker?.pattern,
    // plotly: bar/style_defaults.ts
    lineColor: t.marker?.line?.color ?? DEFAULT_LINE,
    lineWidth: t.marker?.line?.width ?? 0,
  }
}

/** plotly `r2l`, over layout positions (ranges, shapes): dates → ms; on category axes, numbers are
 *  positions and names their category's. `undefined` for what isn't on the axis. */
function axisPosition(ax: ResolvedAxis): ToCalc {
  return v => {
    if (v === null || v === undefined) return undefined
    if (ax.type === 'category' && !isNumeric(v)) {
      const i = (ax.categories ?? []).indexOf(String(v))
      return i < 0 ? undefined : i
    }
    return d2c(v, ax.type === 'date' ? 'date' : 'linear')
  }
}

/** plotly `isValidRange`: two values an axis can read (strings and dates are checked as they're read). A `range`
 *  that isn't (e.g. `[Infinity, -Infinity]`, from an empty `Math.min` / `max`) autoranges, unless `autorange: false`. */
export function isValidRange(range: readonly unknown[] | undefined): boolean {
  return !!range && range.every(v => typeof v === 'string' || v instanceof Date || (typeof v === 'number' && isFinite(v)))
}

/** Explicit range, or autorange (plotly: autorange.ts#doAutoRange / getAutoRange). A partial autorange (`'min'` /
 *  `'max'`, with `range`'s other end `null`) autoranges as usual and then fixes the other end at `range`'s value, as
 *  plotly's `autorangeoptions.minallowed` / `maxallowed` (which `range` sets) replace it. */
/** Whether an axis autoranges: both ends (`true`), one (`'min'` / `'max'`), or neither. */
function autorangeOf({ input: { range, autorange } }: ResolvedAxis): boolean | 'min' | 'max' {
  // plotly `getAutorangeDflt`: one `null` end autoranges that end
  const partial = range && range.filter(v => v === null).length === 1 ? range[0] === null ? 'min' : 'max' : undefined
  return autorange ?? partial ?? !isValidRange(range)
}

/** An axis's `minallowed` / `maxallowed`, in its range's units (`null` for a missing one; `null` for neither). */
function boundsOf(ax: ResolvedAxis): [number | null, number | null] | null {
  const { minallowed, maxallowed } = ax.input
  if (minallowed === undefined && maxallowed === undefined) return null
  const at = (v: AxisInput | undefined) => v === undefined ? null : axisPosition(ax)(v) ?? null
  return [at(minallowed), at(maxallowed)]
}

/** plotly `limitRange`: `range` cut at `minallowed` / `maxallowed` (an end past one moves to it). */
function limitRange(ax: ResolvedAxis, range: [number, number]): [number, number] {
  const bounds = boundsOf(ax)
  if (!bounds) return range
  const [lo, hi] = bounds
  const rev = range[1] < range[0]
  let [a, b] = rev ? [range[1], range[0]] : range
  if (lo !== null && a < lo) a = lo
  if (hi !== null && b > hi) b = hi
  // (plotly: an empty range opens a unit past the bound)
  if (a >= b) [a, b] = lo !== null ? [lo, hi === null ? lo + 1 : min(lo + 1, hi)] : [hi! - 1, hi!]
  return rev ? [b, a] : [a, b]
}

function resolveRange(ax: ResolvedAxis, ext: Extremes[], length: number): [number, number] {
  return limitRange(ax, resolveRangeUnbounded(ax, ext, length))
}

function resolveRangeUnbounded(ax: ResolvedAxis, ext: Extremes[], length: number): [number, number] {
  const { input, type } = ax
  const range = input.range
  const ar = autorangeOf(ax)
  // plotly `handleRangeDefaults`: `'max'` keeps `range[0]` only with `range[1]` `null` (`'min'` the reverse), and
  // otherwise drops the range and autoranges both ends (`autorangeoptions`' defaults, `minallowed` / `maxallowed`)
  const fixedEnd = ar === 'max' ? 0 : ar === 'min' ? 1 : undefined
  const fixed = fixedEnd !== undefined && range?.[1 - fixedEnd] === null && range[fixedEnd] !== null
    ? axisPosition(ax)(range[fixedEnd])
    : undefined
  const autorange = ar !== false
  if (range && !autorange) {
    if (!isValidRange(range)) throw new UnsupportedFeatureError(`layout.${AXIS_KEY[ax.id]}.range`, `${JSON.stringify(range)} with \`autorange: false\` (plotly's \`cleanRange\` fallbacks aren't supported)`)
    const [r0, r1] = range.map(v => {
      const n = axisPosition(ax)(v)
      if (n === undefined && type !== 'category') throw new Error(`pltly/svg: invalid ${ax.id} axis range value ${JSON.stringify(v)}`)
      return n ?? -1
    })
    return [r0, r1]
  }
  const rangemode = type === 'linear' ? (input.rangemode ?? 'normal') : 'normal'
  const auto = getAutoRange(concatExtremes(ext), length, rangemode as RangeMode)
  // plotly: set_convert.ts `cleanRange`'s defaults when nothing contributes extremes
  if (!auto) return type === 'date' ? [dateToMs('2000-01-01'), dateToMs('2001-01-01')] : ax.letter === 'x' ? [-1, 6] : [-1, 4]
  // plotly `applyAutorangeOptions` (after padding, which the data's whole span sets)
  const r: [number, number] = fixed === undefined ? auto : fixedEnd === 0 ? [fixed, auto[1]] : [auto[0], fixed]
  // plotly stores date ranges as strings (`l2r` → `ms2DateTime`, 0.1 ms precision) and re-parses them
  if (type === 'date') return [dateToMs(msToDate(r[0])), dateToMs(msToDate(r[1]))]
  return r
}

// ---------------------------------------------------------------------------
// Axes

/** What a redraw pass knows from the previous one (plotly `ax._prevTickAngles`,
 *  `_redrawFromAutoMarginCount`). */
interface AxisPrev { angle: number | null, redraw: boolean }

interface AxisResult {
  scene: AxisScene
  /** Its tick values and labels (an overlaying axis's `tickmode: 'sync'` reads its main axis's). */
  ticks: Ticks
  tickState: TickState
  mainLinePosition: number
  /** The `automargin` push (`null` without `automargin`). */
  push: MarginPush | null
}

/**
 * Ticks, labels, gridlines, zeroline, axis line and title for one axis (bottom x, left or right y).
 * plotly: axes.ts#drawOne and helpers; subroutines.ts#lsInner for line positions; tick label
 * placement, rotation, overflow, automargin push and title nudge in `axisLabels.ts`.
 */
function axisScene(A: Mapped, { anchor: C, counters, edges, forcing, hasBarsAlong, measure, paper, prev, drawn, sync }: {
  /** The axis it's drawn along (plotly `_anchorAxis`): its line and labels sit at that one's edge. */
  anchor: Mapped
  /** `tickmode: 'sync'` on an overlaying axis: its ticks go where `main`'s `ticks` are, labeled for `step` (a
   *  `syncround` range's), else the auto `dtick`. It draws no grid (plotly `drawGrid`: the main axis's serves). */
  sync?: { main: Mapped, ticks: Ticks, step?: number }
  /** The other letter's axes, by the panel they share with this one, its main subplot's first. */
  counters: Mapped[][]
  /** Their `domain`: where this axis's two possible sides are, for margin pushes. */
  edges: readonly number[]
  forcing: TickForcing
  hasBarsAlong: boolean
  measure: MeasureText
  paper: { width: number, height: number }
  prev: AxisPrev
  /** `false`: nothing is on this axis, so it only maps coordinates. */
  drawn: boolean
}): AxisResult {
  const ax = A.ax
  const { side } = ax
  const isX = ax.letter === 'x'
  const input = ax.input
  const tickInput = (v: AxisInput | undefined) => v !== undefined && ax.type === 'date' ? dateInputToMs(v) : v as AxisValue | undefined
  // plotly `syncTicks`: the main axis's tick → its pixel (`l2p`, to 0.01px) → this axis's value there. On a `syncround`
  // range, the value is a multiple of the step, but for that rounding
  const fromMain = sync && ((v: number) => {
    const l = (sync.main.abs(v) - A.offset - A.b) / A.m
    return sync.step ? round(l / sync.step) * sync.step : l
  })
  const { ticks, state: tickState } = computeTicksWithState({
    type: ax.type,
    length: A.length,
    letter: ax.letter,
    range: A.range,
    // (plotly: `'sync'` on an axis that overlays none is `'auto'`, and its `dtick` / `tick0` are ignored)
    tickmode: input.tickmode === 'sync' && !sync ? undefined : input.tickmode,
    ...sync && fromMain && { sync: { values: sync.ticks.values.map(fromMain), minor: ax.minor ? sync.ticks.minor?.map(fromMain) : undefined } },
    nticks: input.nticks,
    dtick: input.tickmode === 'sync' ? sync?.step : input.dtick,
    tick0: input.tickmode === 'sync' ? undefined : tickInput(input.tick0),
    tickformat: input.tickformat,
    tickvals: input.tickvals?.map(v => tickInput(v)!),
    ticktext: input.ticktext,
    exponentformat: input.exponentformat,
    separatethousands: input.separatethousands,
    minexponent: input.minexponent,
    tickprefix: input.tickprefix,
    ticksuffix: input.ticksuffix,
    showtickprefix: input.showtickprefix,
    showticksuffix: input.showticksuffix,
    minDtick: forcing.minDtick ? { dtick: forcing.minDtick, tick0: tick0Of(forcing.forceTick0!, ax.type) } : undefined,
    categories: ax.categories ?? undefined,
    tickfontSize: ax.tickfont.size,
    minor: ax.minor ? {
      tickmode: input.minor?.tickmode,
      nticks: input.minor?.nticks,
      dtick: input.minor?.dtick,
      tick0: tickInput(input.minor?.tick0),
      tickvals: input.minor?.tickvals?.map(v => tickInput(v)!),
    } : undefined,
  })

  // plotly: subroutines.ts#getLinePosition — `_lw` is the crisp-rounded line width (default 1)
  const lw = crispRound(ax.linewidth, 1)
  const lwHalf = lw / 2
  const mainLinePos = side === 'left' ? C.offset - lwHalf : C.offset + C.length + lwHalf
  const fs = ax.tickfont.size

  // plotly: axes.ts#makeLabelFns (outside labels, no ticklabelposition/standoff)
  const labelsOverTicks = ax.ticks === 'outside'
  let labelStandoff = labelsOverTicks ? ax.ticklen : 0
  if (ax.showticklabels && (labelsOverTicks || ax.showline)) labelStandoff += 0.2 * fs
  labelStandoff += (ax.linewidth || 1) / 2

  const positions = ticks.values.map(value => A.abs(value))
  const withText = ticks.values.flatMap((value, k) => ax.showticklabels && ticks.labels[k]
    ? [{ k, value, pos: positions[k], rel: A.l2p(value), lines: splitLines(ticks.labels[k]), style: ticks.styles?.[k] }]
    : [])
  const placed = placeTickLabels({
    side,
    labels: withText,
    font: { family: ax.tickfont.family, size: fs },
    mainLinePos,
    labelStandoff,
    tickangle: ax.tickangle,
    // plotly `drawLabels`: no auto angle for log axes' digit ticks (`D1` / `D2`)
    autotickangles: ax.type === 'log' && String(ticks.dtick).charAt(0) === 'D' ? null : ax.autotickangles,
    m: A.m,
    overflow: ax.type === 'category' ? 'allow' : 'hide past div',
    paper,
    // plotly: axes.ts#drawLabels — an automargin redraw keeps a 90° angle instead of re-fixing overlaps
    keepAngle: ax.automargin && prev.redraw && prev.angle === 90 ? 90 : null,
  }, measure)
  const labelAt = new Map(withText.map((l, j) => [l.k, placed.labels[j]]))
  const sceneTicks: SceneTick[] = ticks.values.map((value, k) => {
    const p = labelAt.get(k)
    const label: TickLabel | null = p && !p.hidden
      ? { x: p.x, y: p.y, anchor: p.anchor, lines: p.lines, ...p.size !== fs && { size: p.size }, rotate: p.rotate, box: p.box }
      : null
    return { value, pos: positions[k], text: ticks.labels[k], label }
  })

  // Tick marks: plotly axes.ts#makeTickPath — from the line edge outward, `ticklen` long; `drawTicks`' widths
  const minorPositions = (ticks.minor ?? []).map(v => ({ value: v, pos: A.abs(v) }))
  const tickMarksAt = (ts: { pos: number }[], { ticklen, tickcolor, tickwidth }: { ticklen: number, tickcolor: string, tickwidth: number }) => {
    const pad = (ax.linewidth || 1) / 2
    const sign = side === 'left' ? -1 : 1
    const [start, end] = [mainLinePos + sign * pad, mainLinePos + sign * (pad + ticklen)]
    const segments = ts.map(({ pos }) => isX ? { x1: pos, y1: start, x2: pos, y2: end } : { x1: start, y1: pos, x2: end, y2: pos })
    return { segments, color: tickcolor, width: crispRound(tickwidth, 1) }
  }
  const tickMarks = ax.ticks === 'outside' ? tickMarksAt(sceneTicks, ax) : null
  const minorTickMarks = ax.minor?.ticks === 'outside' ? tickMarksAt(minorPositions, ax.minor) : null

  // Zeroline: plotly axes.ts#shouldShowZeroLine, in each panel (`drawOne`'s `finishedGrids`)
  const [r0, r1] = A.range
  const clipEnds = (v: number) => { const p = A.l2p(v); return p > 1 && p < A.length - 1 }
  const zeroInRange = r0 * r1 <= 0 && ax.zeroline && ax.type === 'linear'
  /** Hidden when one of the panel's counter axes has its line at the zero end (`anyCounterAxLineAtZero`). */
  const showZeroIn = (panel: Mapped[]) => {
    if (!zeroInRange) return false
    if (clipEnds(0) || hasBarsAlong) return true
    const zeroPosition = A.offset + (((abs(r0) < abs(r1)) === isX) ? 0 : A.length)
    return !panel.some(({ ax: counter }) => {
      if (!counter.showline || !counter.linewidth) return false
      const tolerance = max((counter.linewidth + ax.zerolinewidth) / 2, 1)
      const counterLw = crispRound(counter.linewidth, 1)
      const counterMainLinePos = counter.side === 'left' ? A.offset - counterLw / 2 : A.offset + A.length + counterLw / 2
      return abs(counterMainLinePos - zeroPosition) < tolerance
    })
  }
  const across = (pos: number, { offset, length }: Mapped): Segment => isX
    ? { x1: pos, y1: offset, x2: pos, y2: offset + length }
    : { x1: offset, y1: pos, x2: offset + length, y2: pos }
  const gw = crispRound(ax.gridwidth, 1)
  const panels = counters.map(panel => ({ across: panel[0], showZero: showZeroIn(panel) }))
  const zeroPanels = panels.filter(p => p.showZero)
  const zeroline = zeroPanels.length
    ? { segments: zeroPanels.map(p => across(A.abs(0), p.across)), color: ax.zerolinecolor, width: crispRound(ax.zerolinewidth, gw) }
    : null

  // Gridlines: plotly axes.ts#drawGrid over `clipEnds`-filtered ticks, minus the one at zero where the panel has it
  const dasharray = (dash: Dash, width: number) => {
    const d = dashStyle(dash, width)
    return d ? { dasharray: d } : {}
  }
  let grid: AxisScene['grid'] = null
  if (ax.showgrid && !sync) {
    const gridTicks = sceneTicks.filter(t => clipEnds(t.value))
    const isArray = (input.tickmode ?? (input.tickvals ? 'array' : 'auto')) === 'array'
    const dtick = typeof ticks.dtick === 'number' ? ticks.dtick : NaN
    const k = gridTicks.findIndex(t => isArray ? !t.value : abs(t.value) < dtick / 100)
    const withoutZero = isArray ? gridTicks.filter(t => t.value) : gridTicks.filter((_, j) => j !== k)
    grid = {
      segments: panels.flatMap(p => (p.showZero ? withoutZero : gridTicks).map(t => across(t.pos, p.across))),
      color: ax.gridcolor,
      width: gw,
      ...dasharray(ax.griddash, ax.gridwidth),
    }
  }
  const minorGridTicks = ax.minor?.showgrid && !sync ? minorPositions.filter(t => clipEnds(t.value)) : []
  const minorGrid: AxisScene['minorGrid'] = ax.minor?.showgrid && !sync
    ? {
      segments: panels.flatMap(p => minorGridTicks.map(t => across(t.pos, p.across))),
      color: ax.minor.gridcolor,
      width: crispRound(ax.minor.gridwidth, 1),
      ...dasharray(ax.minor.griddash, ax.minor.gridwidth),
    }
    : null

  // Axis line: plotly subroutines.ts#lsInner — x lines extend over the y lines' widths at the corners
  let line: AxisScene['line'] = null
  if (ax.showline) {
    const counterLw = (at: AxisSide) => {
      const counter = counters[0].find(c => c.ax.side === at && c.ax.showline)
      return counter ? crispRound(counter.ax.linewidth, 1) : 0
    }
    line = {
      segment: isX
        ? { x1: A.offset - counterLw('left'), y1: mainLinePos, x2: A.offset + A.length + counterLw('right'), y2: mainLinePos }
        : { x1: mainLinePos, y1: A.offset, x2: mainLinePos, y2: A.offset + A.length },
      color: ax.linecolor,
      width: lw,
    }
  }

  // plotly: axes.ts#getPxPosition — the plot area's edge on the axis's side
  const pxPosition = side === 'left' ? C.offset : C.offset + C.length
  const llbbox = labelLevelBox(placed.labels, side, mainLinePos, labelStandoff)

  // Title: plotly axes.ts#drawTitle, then `Titles.draw`'s nudge away from the labels
  let title: AxisScene['title'] = null
  if (ax.title) {
    const { text, font, standoff } = ax.title
    const fromEdge = titleOffset(side, { text, fontSize: font.size, standoff }, {
      depth: abs(llbbox[side] - mainLinePos),
      linewidth: ax.linewidth,
      showticklabels: ax.showticklabels,
    })
    const lines = splitLines(text)
    const [middle, outward] = [A.offset + A.length / 2, pxPosition + (side === 'left' ? -fromEdge : fromEdge)]
    const [tx, ty] = isX ? [middle, outward] : [outward, middle]
    const rotate = isX ? 0 : -90
    const box = rotateBox(
      textBox(lines, tx, ty, 'middle', { family: font.family, size: font.size }, measure),
      rotate ? { angle: rotate, cx: tx, cy: ty } : null,
    )
    const [dx, dy] = titleScoot(side, box, placed.labels, paper, standoff === undefined ? 2 : 0)
    title = { text, lines, x: tx + dx, y: ty + dy, rotate, font }
  }

  // Automargin: plotly axes.ts#drawOne's push (label depth/overhang + `approxTitleDepth`)
  let push: MarginPush | null = null
  if (ax.automargin && drawn) {
    push = axisMarginPush({
      side,
      llbbox,
      pos: pxPosition,
      edge: side === 'right' ? edges[1] : edges[0],
      offset: A.offset,
      length: A.length,
      outsideTickLen: ax.ticks === 'outside' ? ax.ticklen : 0,
      title: ax.title && { text: ax.title.text, fontSize: ax.title.font.size, standoff: ax.title.standoff },
    })
  }

  const bounds = boundsOf(ax)
  const base = { id: ax.id, letter: ax.letter, side, type: ax.type, range: A.range, ...bounds && { bounds }, categories: ax.categories, tickAngle: placed.angle }
  const scene: AxisScene = drawn
    ? { ...base, ticks: sceneTicks, font: ax.showticklabels ? ax.tickfont : null, tickMarks, minorTickMarks, grid, minorGrid, zeroline, line, title }
    : { ...base, ticks: [], font: null, tickMarks: null, minorTickMarks: null, grid: null, minorGrid: null, zeroline: null, line: null, title: null }
  return { scene, ticks, tickState, mainLinePosition: mainLinePos, push }
}

function tick0Of(forceTick0: number, type: AxisType): number {
  // plotly: `ax.tick0 = ax.l2r(ax._forceTick0)` — dates round-trip through a date string
  return type === 'date' ? dateToMs(msToDate(forceTick0)) : forceTick0
}

// ---------------------------------------------------------------------------
// Marks

/** The pairs of axes and orientations bars are grouped or stacked over, each on their own. */
const BAR_GROUPS = (['x', 'x2'] as const).flatMap(x => (['y', 'y2'] as const).flatMap(y => [[x, y, 'v'], [x, y, 'h']] as const))

/** `layout.groupmeans`' lines and hover means: per group of bars, over its `type: 'bar'` traces (not `visible:
 *  false`; `legendonly` ones in windows only). */
function figureGroupMeans(data: readonly Trace[], resolved: readonly Resolved[], barResults: Map<number, BarTraceResult>, window: number | undefined): FigureGroupMeans {
  const out: FigureGroupMeans = { groups: [], hover: new Map() }
  for (const [xaxis, yaxis, orientation] of BAR_GROUPS) {
    const traces = resolved.filter((t): t is ResolvedBar => t.kind === 'bar' && data[t.index].type === 'bar' && data[t.index].visible !== false && t.xaxis === xaxis && t.yaxis === yaxis && t.orientation === orientation)
    if (!traces.some(t => t.visible)) continue
    const calc = groupMeanCalc(traces.map(t => ({
      trace: t.index,
      bars: t.visible ? barResults.get(t.index)!.bars : null,
      inMean: (data[t.index] as BarTrace).groupmean !== false,
      series: orientation === 'v' ? { pos: t.x, size: t.y } : { pos: t.y, size: t.x },
    })), window)
    out.groups.push({ xaxis, yaxis, orientation, segments: calc.segments })
    for (const [k, v] of calc.hover) out.hover.set(k, v)
  }
  return out
}

/** `layout.stacktotals`' stacks: per group of bars (a pair of axes, one orientation) with a drawn one, over its bar
 *  traces (not `visible: false`; `legendonly` ones only in the stacks' order). Not on a log value axis. */
function figureStacks(data: readonly Trace[], resolved: readonly Resolved[], barResults: Map<number, BarTraceResult>, typeOf: (id: AxisId) => AxisType, report: Report) {
  return BAR_GROUPS.flatMap(([xaxis, yaxis, orientation]) => {
    const traces = resolved.filter((t): t is ResolvedBar => t.kind === 'bar' && data[t.index].visible !== false && t.xaxis === xaxis && t.yaxis === yaxis && t.orientation === orientation)
    if (!traces.some(t => t.visible)) return []
    if (typeOf(orientation === 'v' ? yaxis : xaxis) === 'log') {
      report('layout.stacktotals', 'on a log value axis')
      return []
    }
    const v = orientation === 'v'
    const stacks = barStacks(traces.map(t => ({ trace: t.index, pos: v ? t.x : t.y, size: v ? t.y : t.x, bars: t.visible ? barResults.get(t.index)?.bars ?? null : null })))
    return [{ xaxis, yaxis, orientation, stacks }]
  })
}

/** Stack totals' priorities, by stack (`k`): `interestPriority` over the shown ones' totals, or as given (0 past its
 *  end). */
function totalPriorities(stacks: readonly BarStack[], priority: 'interest' | number[] | undefined): number[] {
  const n = stacks.length ? stacks[stacks.length - 1].k + 1 : 0
  if (Array.isArray(priority)) return Array.from({ length: n }, (_, k) => priority[k] ?? 0)
  const totals: (number | null)[] = Array.from({ length: n }, () => null)
  for (const s of stacks) if (s.total > 0) totals[s.k] = s.total
  return interestPriority(totals)
}

/** `layout.groupmeans`' lines as `layer: 'above'` shapes on their axes: every underlay, then every line. Default
 *  colors: the font's over the paper's, which follow the theme. */
function groupMeanShapes(means: FigureGroupMeans, gm: GroupMeansLayout, axes: Record<AxisId, { type: AxisType }>, fontColor: string, paperBg: string): ResolvedShape[] {
  const width = gm.line?.width ?? 3
  const line = { color: gm.line?.color ?? fontColor, width, dash: gm.line?.dash ?? 'solid', opacity: gm.line?.opacity ?? 1 }
  const underlay = { color: gm.underlay?.color ?? paperBg, width: gm.underlay?.width ?? width + 3, dash: 'solid', opacity: gm.underlay?.opacity ?? 0.8 }
  const segments = means.groups.flatMap(({ xaxis, yaxis, orientation, segments }) => {
    const [pa, sa] = orientation === 'v' ? [xaxis, yaxis] : [yaxis, xaxis]
    // (on a log value axis, shapes' calc units are log10s)
    const size = (v: number) => axes[sa].type === 'log' ? toLog(v) : v
    return segments.flatMap(({ p0, s0, p1, s1 }) => {
      const [v0, v1] = [size(s0), size(s1)]
      if (v0 === undefined || v1 === undefined) return []
      const p = { ref: pa, anchor: null, v0: p0, v1: p1 }
      const s = { ref: sa, anchor: null, v0, v1 }
      return [orientation === 'v' ? { x: p, y: s } : { x: s, y: p }]
    })
  })
  const styles = [...underlay.width ? [underlay] : [], ...line.width ? [line] : []]
  return styles.flatMap(({ opacity, ...stroke }) => segments.map(({ x, y }): Omit<ResolvedShape, 'i'> => ({
    type: 'line', path: null, layer: 'above', x, y, opacity, fill: 'rgba(0,0,0,0)', line: stroke,
  }))).map((shape, i) => ({ ...shape, i }))
}

/** The marks in paint order: by `zorder`, within one by axis (`yaxis2`'s on top), then bars before
 *  scatters. */
export type Mark = HeatmapMark | BarMark | ScatterMark

/** plotly: by `zorder`, then subplot (an overlaying `yaxis2`'s above), then trace type (`traceLayerClasses`: heatmaps,
 *  bars, scatters), then data order. */
export function marksInOrder(scene: Pick<Scene, 'heatmaps' | 'bars' | 'scatters'>): Mark[] {
  // (subplots in plotly's order: `xy`, `xy2`, `x2y`, `x2y2`)
  const rank = (m: Mark) => 2 * Number(m.xaxis === 'x2') + Number(m.yaxis === 'y2')
  return [...scene.heatmaps, ...scene.bars, ...scene.scatters].sort((a, b) => a.zorder - b.zorder || rank(a) - rank(b))
}

/** Each heatmap's cells' colors (`rgba(…)`, by z) and bitmaps (by its axes' directions), by its cells (`calc.z`: kept
 *  from a layout to the next, `heatmapCalcs`), for its color range and colorscale (`key`) */
const cellColors = new WeakMap<object, { key: string, colors: Map<number, string>, bitmaps: Map<string, HeatmapBitmap | null> }>()

/** plotly: heatmap/plot.ts — the image of the cells (`c2p` of calcdata: the data's log10 on a log axis), at its
 *  absolute position. */
function heatmapMark(t: ResolvedHeatmap, trace: HeatmapTrace, X: Mapped, Y: Mapped, { heatmapImage }: HeatmapModule): HeatmapMark | null {
  const c2p = (A: Mapped) => (v: number) => {
    const l = A.ax.type === 'log' ? toLog(v) : v
    return l === undefined || !isFinite(l) ? undefined : A.l2p(l)
  }
  // (its cells' colors and bitmap, kept while its cells and colors are the same: a pan lays it out again)
  const key = JSON.stringify([t.zrange, trace.colorscale, trace.reversescale])
  let kept = cellColors.get(t.calc.z)
  if (kept?.key !== key) cellColors.set(t.calc.z, kept = { key, colors: new Map(), bitmaps: new Map() })
  const image = heatmapImage(t.calc, { color: t.color, colors: kept.colors, bitmaps: kept.bitmaps, xgap: trace.xgap, ygap: trace.ygap, zsmooth: trace.zsmooth }, { c2p: c2p(X), length: X.length }, { c2p: c2p(Y), length: Y.length })
  if (!image) return null
  return { kind: 'heatmap', trace: t.index, image: { ...image, x: X.offset + image.x, y: Y.offset + image.y }, opacity: t.opacity, zorder: zorderOf(trace), xaxis: t.xaxis, yaxis: t.yaxis, zrange: t.zrange, z: t.calc.z }
}

/**
 * plotly: bar/plot.ts — bars are snapped to whole pixels: `roundWithLine` when translucent or
 * outlined, else `expandToVisible` (thin bars grow to ≥1px). Rounding only applies with zero gaps.
 */
function barMark(
  t: ResolvedBar,
  input: BarTrace,
  calc: ReturnType<typeof barCrossTraceCalc>[number],
  X: Mapped,
  Y: Mapped,
  opts: { gap: number, groupgap: number },
  textArgs: { font: Scene['font'], measure: MeasureText, minSize: number | undefined, scaledPad: boolean, autoAngle: 90 | -90 | undefined, hideOutside: boolean, xFormat: TickState, yFormat: TickState },
): BarMark {
  const isH = t.orientation === 'h'
  const [P, S] = isH ? [Y, X] : [X, Y]
  const lw = t.lineWidth
  const rects: BarRect[] = []
  const texts: BarText[] = []
  const labeled = hasBarText(input)
  const format = (A: Mapped, state: TickState, v: number | undefined) => isNum(v) ? hoverLabelText(state, v, A.ax.input.hoverformat) : ''
  const formatSize = (state: TickState, v: number | undefined) => isNum(v) ? dataHoverLabelText(state, v, S.ax.input.hoverformat) : ''
  // sizes are data units (`resolveBar`)
  const sl = (v: number) => clipC2l(S.ax.type, S.range, v)
  for (const di of calc.bars) {
    const fill = Array.isArray(t.color) ? t.color[di.i] : t.color
    const p0 = P.l2p(di.p0), p1 = P.l2p(di.p1)
    const s0 = S.l2p(sl(di.s0))
    let s1 = S.l2p(sl(di.s1))
    if (![p0, p1, s0].every(isNum)) continue
    // missing and zero-size bars are blank (unless outlined, for zeros)
    const isBlank = !isNum(s1) || (s1 === s0 && !lw)
    if (isBlank) s1 = s0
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
    if (labeled && !(textArgs.hideOutside && !(inRange(P, di.center) && inRange(S, sl(di.s1))))) {
      // plotly: bar/plot.ts#appendBarText — on a log size axis, a bar from zero's label box starts at the axis's end
      const box = { x0: X.offset + x0, x1: X.offset + x1, y0: Y.offset + y0, y1: Y.offset + y1 }
      if (S.ax.type === 'log' && di.s0 <= 0) {
        const ascending = S.range[0] < S.range[1]
        if (isH) box.x0 = X.offset + (ascending ? 0 : X.length)
        else box.y0 = Y.offset + (ascending ? Y.length : 0)
      }
      const text = barText(input, {
        i: di.i,
        box,
        isHorizontal: isH,
        isBlank,
        outmost: di.outmost,
        barColor: fill,
        labels: () => ({
          pos: isH ? format(Y, textArgs.yFormat, di.p) : format(X, textArgs.xFormat, di.p),
          size: formatSize(isH ? textArgs.xFormat : textArgs.yFormat, di.s),
        }),
        pos: di.p,
        size: di.s,
        scaledPad: textArgs.scaledPad,
        autoAngle: textArgs.autoAngle,
        // (the space between positions, at this one)
        room: { width: abs(P.l2p(di.center + calc.bardelta / 2) - P.l2p(di.center - calc.bardelta / 2)), lo: P.offset, hi: P.offset + P.length },
      }, textArgs.font, textArgs.measure, textArgs.minSize)
      if (text) texts.push(text)
    }
    if (isBlank) continue
    rects.push({
      i: di.i,
      x: X.offset + min(x0, x1),
      y: Y.offset + min(y0, y1),
      width: abs(x1 - x0),
      height: abs(y1 - y0),
      fill,
      pattern: patternScene(t.pattern, di.i, t.color, { x: X.offset, y: Y.offset }),
      // plotly: drawing#singlePointStyle — `null` (or past the end of an array) unsets it
      opacity: (Array.isArray(t.markerOpacity) ? t.markerOpacity[di.i] : t.markerOpacity) ?? 1,
    })
  }
  return {
    kind: 'bar',
    trace: t.index,
    rects,
    texts,
    clipTexts: input.cliponaxis !== false,
    line: { color: t.lineColor, width: lw },
    opacity: t.opacity,
    crisp: false,
    zorder: input.zorder ?? 0,
    xaxis: t.xaxis,
    yaxis: t.yaxis,
  }
}

/** plotly: drawing/index.ts#steps — the points that take a line of this shape from `from` to `to`. */
function stepTo(shape: LineShape, from: [number, number] | undefined, to: [number, number]): [number, number][] {
  if (!from) return [to]
  const [[x0, y0], [x1, y1]] = [from, to]
  switch (shape) {
    case 'linear': return [to]
    case 'hv': return [[x1, y0], to]
    case 'vh': return [[x0, y1], to]
    case 'hvh': return [[(x0 + x1) / 2, y0], [(x0 + x1) / 2, y1], to]
    case 'vhv': return [[x0, (y0 + y1) / 2], [x1, (y0 + y1) / 2], to]
  }
}

type Pt = [number, number]

/**
 * plotly: scatter/line_points.ts — the line (and fill) runs, in pixels: a missing point ends the current run
 * unless `connectgaps`. (plotly additionally simplifies near-collinear points and clusters same-pixel points; we
 * keep every point, which renders identically within the simplification tolerance.) None without a line or fill.
 */
/**
 * plotly scatter stacking (`stack.ts`): on each linear y axis, each `stackgroup`'s shown traces, in data order, take
 * their stacked points. The group's options come from its traces that aren't `visible: false` (plotly's defaults
 * skip those); a trace hidden from the legend drops out of the sums.
 */
function stackScatters(resolved: readonly Resolved[], data: readonly Trace[], converters: Record<AxisId, { type: AxisType }>): void {
  const groups = new Map<string, ResolvedScatter[]>()
  for (const r of resolved) {
    if (r.kind !== 'scatter' || !r.stackgroup || converters[r.yaxis].type !== 'linear') continue
    const key = `${r.yaxis} ${r.stackgroup}`
    groups.set(key, [...groups.get(key) ?? [], r])
  }
  for (const members of groups.values()) {
    const opts = stackOpts(members.filter(r => data[r.index].visible !== false).map(r => data[r.index] as ScatterTrace))
    const shown = members.filter(r => r.visible)
    stackTraces(shown, opts).forEach((st, k) => {
      const r = shown[k]
      r.x = st.x
      r.y = st.y
      r.stack = { s: st.s, i: st.i, gap: st.gap, inferZero: opts.stackgaps === 'infer zero' }
    })
  }
}

/**
 * plotly: scattergl/convert.ts#convertLinePositions — a WebGL line's vertices: a `line.shape`'s corners (none toward a
 * gap), then, with `connectgaps`, each gap's vertices set to the one before it (so a gap is crossed straight, even on
 * a stepped line, and the points repeat); split at the gaps left.
 */
function glSegments(t: ResolvedScatter, X: Mapped, Y: Mapped): Pt[][] {
  if (!t.hasLines) return []
  const n = min(t.x.length, t.y.length)
  const ok = (i: number) => isNum(t.x[i]) && isNum(t.y[i])
  const pt = (i: number): Pt => ok(i) ? [t.x[i]!, t.y[i]!] : [NaN, NaN]
  const gap: Pt = [NaN, NaN]
  let vs: Pt[] = []
  if (t.shape === 'linear' || n === 0) vs = Array.from({ length: n }, (_, i) => pt(i))
  else {
    for (let i = 0; i < n - 1; i++) {
      const [x0, y0] = pt(i)
      const [x1, y1] = pt(i + 1)
      if (t.shape === 'hv' || t.shape === 'vh') {
        if (!ok(i)) vs.push(gap, gap)
        else vs.push([x0, y0], ok(i + 1) ? (t.shape === 'hv' ? [x1, y0] : [x0, y1]) : gap)
      } else if (!ok(i) || !ok(i + 1)) vs.push(ok(i) ? [x0, y0] : gap, gap)
      else if (t.shape === 'hvh') vs.push([x0, y0], [(x0 + x1) / 2, y0], [(x0 + x1) / 2, y1])
      else vs.push([x0, y0], [x0, (y0 + y1) / 2], [x1, (y0 + y1) / 2])
    }
    vs.push(pt(n - 1))
  }
  if (t.connectgaps) {
    let last = vs[0]
    vs = vs.map(v => isNum(v[0]) && isNum(v[1]) ? (last = v) : last)
  }
  const segments: Pt[][] = []
  let cur: Pt[] = []
  for (const [x, y] of vs) {
    if (isNum(x) && isNum(y)) cur.push([X.abs(x), Y.abs(y)])
    else if (cur.length) {
      segments.push(cur)
      cur = []
    }
  }
  if (cur.length) segments.push(cur)
  return segments
}

function scatterSegments(t: ResolvedScatter, X: Mapped, Y: Mapped): Pt[][] {
  if (!t.hasLines && t.fill === 'none') return []
  const n = min(t.x.length, t.y.length)
  const segments: Pt[][] = []
  let cur: Pt[] = []
  for (let i = 0; i < n; i++) {
    if (isNum(t.x[i]) && isNum(t.y[i])) cur.push(...stepTo(t.shape, cur[cur.length - 1], [X.abs(t.x[i]!), Y.abs(t.y[i]!)]))
    else if (!t.connectgaps && cur.length) {
      segments.push(cur)
      cur = []
    }
  }
  if (cur.length) segments.push(cur)
  return segments
}

const at = <T>(v: T | T[] | undefined, i: number): T | undefined => Array.isArray(v) ? v[i] : v
const inRange = ({ range: [a, b] }: Mapped, v: number) => min(a, b) <= v && v <= max(a, b)

function labelFont(family: string, size: number, color: string, shadow: string | undefined): ScatterText['font'] {
  const s = textShadow(shadow, color)
  return s ? { family, size, color, shadow: s } : { family, size, color }
}

interface ScatterTextArgs {
  font: Scene['font']
  /** plotly `_hasClipOnAxisFalse`: markers and labels at points outside the axes' ranges are hidden. */
  hideOutside: boolean
  xFormat: TickState
  yFormat: TickState
}

/** plotly: drawing#textPointStyle — a label's text (`texttemplate` over the point's values, else its `text`). */

type MarkerIn = NonNullable<ScatterTrace['marker']>

/** plotly: lib#mean, as legend/style.ts#boundVal reads an array `marker.size`: the numbers' mean (else 6). */
function meanSize(sizes: readonly (number | null)[]): number {
  const nums = sizes.filter(isNum)
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 6
}

/** plotly: scatter/calc.ts#calcMarkerSize's `markerTrans`: a marker's autorange pad (px). */
function markerPad(size: number | null | undefined, marker: MarkerIn | undefined): number {
  const ref = 1.6 * (marker?.sizeref || 1)
  const v = isNum(size) ? size : 0
  return max(marker?.sizemode === 'area' ? sqrt(v / ref) : v / ref, 3)
}

/** A trace's `zorder` (`scattergl` has none). */
function zorderOf(t: Trace): number {
  return t.type === 'scattergl' ? 0 : t.zorder ?? 0
}

/** plotly: scattergl/constants.ts `TOO_MANY_POINTS`: from this many points, plotly's WebGL scatter pads its autorange
 *  by its markers' mean size, and hovers with a tree. */
const GL_TOO_MANY = 1e5

/**
 * plotly: scattergl/convert.ts — WebGL markers' sizes: `make_bubble_size_func.ts` at factor 1, so a diameter (an
 * area's square root), scaled by `sizeref` and at least `sizemin` (unlike SVG markers' radius), for a single size too
 * (`|| 10`); its outline width as well, unless sizes are per point. scattergl/calc.ts: from `GL_TOO_MANY` points, they
 * pad the autorange by their mean diameter (`sizeAvg`), or the diameter, at least 3.
 */
function glMarkers(marker: MarkerIn | undefined, len: number, hasMarkers: boolean, lineWidth: number): NonNullable<ResolvedScatter['gl']> {
  const ref = marker?.sizeref || 1
  const diameter = (v: number | null | undefined) => {
    const base = isNum(v) ? (marker?.sizemode === 'area' ? sqrt(v / ref) : v / ref) : NaN
    return base > 0 ? max(base, marker?.sizemin || 0) : 0
  }
  const size = marker?.size ?? 6
  if (!Array.isArray(size)) {
    const d = diameter(size || 10)
    return { r: d / 2, mrc: null, lineWidth: diameter(lineWidth), pad: hasMarkers && len >= GL_TOO_MANY ? max(d, 3) : null }
  }
  const ds = Array.from({ length: len }, (_, i) => diameter(size[i]))
  const mean = ds.reduce((a, b) => a + b, 0) / len
  return { r: 0, mrc: ds.map(d => d / 2), lineWidth, pad: hasMarkers && len >= GL_TOO_MANY ? mean || 3 : null }
}

/** plotly: scattergl/convert.ts — a WebGL line's dash (`constants.ts` `DASHES`), scaled by its width; `''` for solid. */
function glDash(dash: string, width: number): string {
  const pattern = GL_DASHES[dash]
  return pattern ? pattern.map(d => d * width).join(',') : ''
}

const GL_DASHES: Record<string, number[]> = {
  dot: [1, 1],
  dash: [4, 1],
  longdash: [8, 1],
  dashdot: [4, 1, 1, 1],
  longdashdot: [8, 1, 1, 1],
}

/** plotly: scatter/make_bubble_size_func.ts and `calcMarkerSize`, over a trace's `len` points. */
function bubbleSizes(marker: MarkerIn, len: number): { mrc: number[], ppad: number[] } {
  const sizes = marker.size as (number | null)[]
  const ref = marker.sizeref || 1
  const min = marker.sizemin || 0
  const radius = (v: number | null | undefined) => {
    if (!isNum(v)) return 0
    const r = marker.sizemode === 'area' ? sqrt(v / 2 / ref) : v / 2 / ref
    return r > 0 ? max(r, min) : 0
  }
  const at = Array.from({ length: len }, (_, i) => sizes[i])
  return { mrc: at.map(radius), ppad: at.map(v => markerPad(v, marker)) }
}

/** The label at point `i` of `t`, the data's point `di` (they differ when stacked). */
function scatterLabel(input: ScatterTrace, t: ResolvedScatter, i: number, di: number, X: Mapped, Y: Mapped, args: ScatterTextArgs): string {
  if (!input.texttemplate) {
    const v = at(input.text, di)
    return typeof v === 'number' ? String(v) : typeof v === 'string' ? v : ''
  }
  // plotly: lib#appendArrayPointValue — the trace's arrays, at the point; `%{x}` / `%{y}` without a format are
  // labelled as on hover (scatter/format_labels.ts: a stacked label's `y` is the stack's top)
  const data: Record<string, unknown> = { x: input.x?.[di], y: input.y?.[di] }
  if (Array.isArray(input.text)) data.text = input.text[di]
  if (input.customdata) data.customdata = input.customdata[di]
  return templateString(input.texttemplate, data, {
    xLabel: hoverLabelText(args.xFormat, t.x[i]!, X.ax.input.hoverformat),
    yLabel: hoverLabelText(args.yFormat, t.y[i]!, Y.ax.input.hoverformat),
  })
}

function scatterMark(t: ResolvedScatter, input: ScatterTrace, zorder: number, segments: Pt[][], X: Mapped, Y: Mapped, args: ScatterTextArgs): ScatterMark {
  const n = min(t.x.length, t.y.length)
  // stacked: the point's index in the data; markers and labels skip gaps unless `'infer zero'` (plotly `gapFilter`)
  const { stack } = t
  const dataIndex = (i: number) => stack ? stack.i[i] : i
  // plotly: drawing#hideOutsideRangePoint, on every trace of a subplot with a `cliponaxis: false` one
  const shown = (i: number) => isNum(t.x[i]) && isNum(t.y[i]) && !(stack && stack.gap[i] && !stack.inferZero)
    && !(args.hideOutside && !(inRange(X, t.x[i]!) && inRange(Y, t.y[i]!)))
  const styles = t.lineSegments
  const line: ScatterMark['line'] = t.hasLines ? { segments, color: t.lineColor, width: t.lineWidth, dasharray: t.dash } : null
  if (line && styles) {
    const runs = styleRuns(segments, styles.map(s => X.abs(s.x)), X.m < 0 ? -1 : 1)
    line.runs = runs.map((segments, k) => {
      const { color, width, dash } = k ? styles[k - 1] : { color: t.lineColor, width: t.lineWidth, dash: t.dash }
      return { segments, color, width, dasharray: dash }
    })
  }
  // (markers that take the line's color take each segment's)
  const markerColorAt = (i: number) => {
    const k = styles && t.markersFollowLine ? styleIndex(styles, t.x[i]!) : 0
    return k ? styles![k - 1].color : undefined
  }
  let markers: ScatterMark['markers'] = null
  if (t.hasMarkers) {
    const points: { i: number, x: number, y: number, r?: number }[] = []
    for (let i = 0; i < n; i++) {
      if (!shown(i)) continue
      const di = dataIndex(i)
      const mrc = t.gl ? t.gl.mrc : t.bubble?.mrc
      const color = markerColorAt(i)
      points.push({ i, x: X.abs(t.x[i]!), y: Y.abs(t.y[i]!), ...mrc && { r: di === null ? 0 : mrc[di] }, ...color && { color } })
    }
    markers = { points, r: t.gl ? t.gl.r : t.markerSize / 2, symbol: t.markerSymbol, color: t.markerColor, opacity: t.markerOpacity, line: { color: t.markerLineColor, width: t.gl ? t.gl.lineWidth : t.markerLineWidth } }
  }
  const texts: ScatterText[] = []
  if (t.hasText) {
    const { textfont: tf } = input
    for (let i = 0; i < n; i++) {
      const di = dataIndex(i)
      if (!shown(i) || di === null) continue
      const text = scatterLabel(input, t, i, di, X, Y, args)
      const size = at(tf?.size, di) ?? args.font.size
      if (!text || !(size > 0)) continue
      const lines = splitLines(text)
      // plotly: the marker's radius (`d.mrc`, drawing#makePointStyleFns), which labels stay clear of
      const { dx, dy, anchor } = pointTextOffset(at(input.textposition, di) ?? 'middle center', size, !t.hasMarkers ? 0 : t.bubble ? t.bubble.mrc[di] : (t.markerSize || 6) / 2, lines.length)
      texts.push({
        i: di,
        x: X.abs(t.x[i]!) + dx,
        y: Y.abs(t.y[i]!) + dy,
        anchor,
        lines,
        font: labelFont(tf?.family ?? args.font.family, size, at(tf?.color, di) ?? args.font.color, at(tf?.shadow, di)),
      })
    }
  }
  return { kind: 'scatter', trace: t.index, fills: [], line, markers, texts, clip: input.cliponaxis !== false, opacity: t.opacity, zorder, xaxis: t.xaxis, yaxis: t.yaxis, ...t.gl && { gl: true } }
}

interface Filled {
  r: ResolvedScatter
  mark: ScatterMark
  segments: Pt[][]
  /** Pixel position of zero on each axis. */
  zero: { x: number, y: number }
}

const LINKED_FILLS: ReadonlySet<ScatterFill> = new Set(['tonext', 'tonextx', 'tonexty'])

/**
 * plotly: scatter/link_traces.ts and plot.ts — fill paths, over the shown scatters in data order. Per y axis and
 * `zorder` (plotly links traces within a subplot's `zorder` layer), a `tonext*` trace links to the last trace shown
 * before it, whose group draws the fill (under its line, in its opacity). Runs join with `L` for fills toward an
 * axis, else each closes (`Z`).
 */
function scatterFills(traces: Filled[]): void {
  const pathOf = (pts: Pt[]) => 'M' + pts.join('L')
  const last = new Map<string, Filled>()
  const revpaths = new Map<Filled, string>()
  for (const tr of traces) {
    const { r, segments } = tr
    // plotly: link_traces.ts — a stack's traces link to each other, the others among themselves
    const key = `${r.yaxis} ${tr.mark.zorder} ${r.stackgroup ?? ''}`
    const prev = LINKED_FILLS.has(r.fill) ? last.get(key) : undefined
    last.set(key, tr)
    const ownFill = r.fill.startsWith('to') && (!LINKED_FILLS.has(r.fill) || !prev)
    if (!segments.length) continue
    const dir = r.fill.endsWith('x') ? 'x' : r.fill.endsWith('y') ? 'y' : ''
    let fullpath = ''
    let revpath = ''
    for (const seg of segments) {
      const path = pathOf(seg)
      const rev = pathOf([...seg].reverse())
      if (!fullpath) {
        fullpath = path
        revpath = rev
      } else if (dir) {
        fullpath += 'L' + path.slice(1)
        revpath = rev + 'L' + revpath.slice(1)
      } else {
        fullpath += 'Z' + path
        revpath = rev + 'Z' + revpath
      }
    }
    revpaths.set(tr, revpath)
    if (ownFill) {
      let d = fullpath + 'Z'
      if (dir) {
        // to zero: from zero under the last point, to zero under the first, then along the trace
        const k = dir === 'x' ? 0 : 1
        const pt0: Pt = [...segments[0][0]]
        const lastRun = segments[segments.length - 1]
        const pt1: Pt = [...lastRun[lastRun.length - 1]]
        pt0[k] = pt1[k] = tr.zero[dir]
        d = `M${pt1}L${pt0}L${fullpath.slice(1)}`
      }
      tr.mark.fills.push({ trace: r.index, d, color: r.fillcolor })
    } else if (prev) {
      const prevRevpath = revpaths.get(prev)
      if (!prevRevpath) continue
      const d = r.fill === 'tonext' ? `${fullpath}Z${prevRevpath}Z` : `${fullpath}L${prevRevpath.slice(1)}Z`
      prev.mark.fills.push({ trace: r.index, d, color: r.fillcolor })
    }
  }
}

// ---------------------------------------------------------------------------
// Hover model (hit-testing and labels run over this; see `hover.ts`, `hoverLabels.ts`)

/** plotly: color/index.ts#combine on color strings; unparseable colors pass through. */
function combineColors(front: string, back: string): string {
  const f = parseColor(front)
  if (!f) return front
  return toRgbString(combine(f, parseColor(back) ?? undefined))
}

/** Hover colors with `line.segments`: each point's segment's color, where the trace's is the line's (or markers'
 *  that take it); else the trace's. */
function segmentColors(r: ResolvedScatter, color: string): string | string[] {
  const styles = r.lineSegments
  if (!styles || !(color === r.lineColor || (color === r.markerColor && r.markersFollowLine))) return color
  return r.x.map(x => {
    const k = x === undefined ? 0 : styleIndex(styles, x)
    return k ? styles[k - 1].color : color
  })
}

/** plotly: scatter/get_trace_color.ts (scalar marker colors, no marker lines); the fill's color when nothing else shows. */
function scatterTraceColor(r: ResolvedScatter): string {
  const fillcolor = r.fill === 'none' ? '' : r.fillcolor
  if (r.hasLines && !r.hasMarkers && !r.hasText) return opacity(r.lineColor) ? r.lineColor : fillcolor
  if (!r.hasLines && !r.hasMarkers && !r.hasText) return fillcolor
  // the markers, else their outline (plotly has no `marker` without them)
  const tc = !r.hasMarkers ? ''
    : opacity(r.markerColor) ? r.markerColor
    : opacity(r.markerLineColor) && r.markerLineWidth ? r.markerLineColor
    : ''
  // not too transparent
  if (tc) return opacity(tc) < 0.3 ? addOpacity(tc, 0.3) : tc
  return opacity(r.lineColor) && r.hasLines && r.lineWidth ? r.lineColor : fillcolor
}

/** plotly: bar/hover.ts#getTraceColor */
function barTraceColor(r: ResolvedBar): string | string[] {
  if (Array.isArray(r.color) || opacity(r.color)) return r.color
  return opacity(r.lineColor) && r.lineWidth ? r.lineColor : ''
}

/**
 * plotly: cartesian/layout_defaults.ts — spike defaults (unified hover turns them on for its axis:
 * `across`, 1.5px, `dot`, the axis color); `showspikes` defaults on when any spike attribute is set.
 */
function spikeSettings(input: AxisLayout, letter: 'x' | 'y', hovermode: HoverMode | false, axisColor: string): SpikeSettings | null {
  const unified = hovermode === 'x unified' || hovermode === 'y unified'
  const unifiedSpike = unified && hovermode.charAt(0) === letter
  const show = input.showspikes ?? (unifiedSpike || !!input.spikecolor || !!input.spikethickness || !!input.spikedash || !!input.spikemode || !!input.spikesnap)
  if (!show) return null
  return {
    mode: input.spikemode ?? (unified ? 'across' : 'toaxis'),
    thickness: input.spikethickness ?? (unified ? 1.5 : 3),
    color: input.spikecolor ?? (unified ? axisColor : undefined),
    dash: input.spikedash ?? (unified ? 'dot' : 'dash'),
    snap: input.spikesnap ?? 'hovered data',
  }
}

interface HoverModelArgs {
  data: readonly Trace[]
  layout: Layout
  resolved: Resolved[]
  barResults: Map<number, ReturnType<typeof barCrossTraceCalc>[number]>
  axes: Record<AxisId, { mapped: Mapped, tickState: TickState, mainLinePosition: number }>
  used: ReadonlySet<AxisId>
  anchorOf: (id: AxisId) => AxisId
  /** The axes in use, by panel. */
  subplots: HoverModel['subplots']
  font: { family: string, size: number, color: string }
  barmode: BarMode
  size: { width: number, height: number }
  /** `layout.groupmeans`' (pltly): the means its hover shows. */
  groupMeans?: FigureGroupMeans
}

/**
 * Hover inputs, resolved once per scene. Defaults: plotly `components/fx/layout_attributes.ts`
 * (`hovermode` 'closest', `hoverdistance` 20, `spikedistance` -1, `hoverlabel.namelength` 15),
 * `fx/hoverlabel_defaults.ts` (unified hover inherits the legend's font, `combine(legend.bgcolor,
 * paper_bgcolor)` and border color), `fx/defaults.ts` (traces inherit the layout `hoverlabel`;
 * `namelength` -1 with a `hovertemplate`), `lib/coerce.ts#coerceHoverinfo`.
 */
function hoverModel({ data, layout, resolved, barResults, axes, used, anchorOf, subplots, font, barmode, size, groupMeans }: HoverModelArgs): HoverModel {
  const hovermode: HoverMode | false = layout.hovermode === undefined ? 'closest' : layout.hovermode
  const unified = hovermode === 'x unified' || hovermode === 'y unified'
  const paper = layout.paper_bgcolor ?? BACKGROUND
  const legendIn = layout.legend ?? {}
  const legendFont = {
    family: legendIn.font?.family ?? font.family,
    size: legendIn.font?.size ?? font.size,
    color: legendIn.font?.color ?? font.color,
  }
  const legendBgcolor = combineColors(legendIn.bgcolor ?? paper, paper)
  const legendBordercolor = legendIn.bordercolor ?? DEFAULT_LINE
  const hl = layout.hoverlabel ?? {}
  const hoverlabel = {
    bgcolor: hl.bgcolor ?? (unified ? legendBgcolor : undefined),
    bordercolor: hl.bordercolor ?? (unified ? legendBordercolor : undefined),
    font: unified
      ? { family: hl.font?.family ?? legendFont.family, size: hl.font?.size ?? legendFont.size, color: hl.font?.color ?? legendFont.color }
      : { family: hl.font?.family, size: hl.font?.size, color: hl.font?.color },
    namelength: hl.namelength ?? 15,
    align: hl.align ?? 'auto' as const,
  }

  // plotly `_counterDomainMin` / `Max` (`plots.ts#linkSubplots`), as px: what the axes it shares panels with span
  const acrossOf = (id: AxisId): [number, number] => {
    const counters = subplots.flatMap(p => letterOf(id) === 'x' ? (p.xaxis === id ? p.yaxes : []) : p.yaxes.includes(id as YAxisId) ? [p.xaxis] : [])
    const ms = counters.map(c => axes[c].mapped)
    return [min(...ms.map(a => a.offset)), max(...ms.map(a => a.offset + a.length))]
  }
  const axis = (id: AxisId): HoverAxis => {
    const A = axes[id]
    const { ax, offset, length, m, b, range } = A.mapped
    return {
      letter: ax.letter,
      side: ax.side,
      anchor: anchorOf(id),
      type: ax.type,
      offset,
      length,
      across: acrossOf(id),
      m,
      b,
      range,
      ticks: A.tickState,
      hoverformat: ax.input.hoverformat,
      unifiedHoverTitle: ax.input.unifiedhovertitle?.text,
      mainLinePosition: A.mainLinePosition,
      color: ax.color,
      spikes: spikeSettings(ax.input, ax.letter, hovermode, ax.color),
    }
  }

  // plotly: bar/cross_trace_calc.ts#collectExtents — over the bar traces of one orientation and pair of axes
  const extentsFor = (orientation: 'v' | 'h', xaxis: XAxisId, yaxis: YAxisId) => {
    const bars = resolved.filter((r): r is ResolvedBar => r.kind === 'bar' && r.visible && r.orientation === orientation && r.xaxis === xaxis && r.yaxis === yaxis)
    let pMin = Infinity
    let pMax = -Infinity
    for (const r of bars) {
      for (const d of barResults.get(r.index)!.bars) {
        if (isNum(d.p)) { pMin = min(pMin, d.p); pMax = max(pMax, d.p) }
      }
    }
    const roundFactor = 10000 / (pMax - pMin)
    const key = (p: number) => String(round(roundFactor * (p - pMin)))
    const map = new Map<string, [number, number]>()
    for (const r of bars) {
      for (const d of barResults.get(r.index)!.bars) {
        const p0 = d.center - d.w / 2
        if (!isNum(p0)) continue
        const p1 = d.center + d.w / 2
        const k = key(d.p!)
        const e = map.get(k)
        map.set(k, e ? [min(p0, e[0]), max(p1, e[1])] : [p0, p1])
      }
    }
    return { key, map }
  }
  const extents = new Map<string, ReturnType<typeof extentsFor>>()
  const extentsOf = (r: ResolvedBar) => {
    const k = `${r.xaxis}${r.yaxis}${r.orientation}`
    if (!extents.has(k)) extents.set(k, extentsFor(r.orientation, r.xaxis, r.yaxis))
    return extents.get(k)!
  }

  const traces: HoverTrace[] = []
  // plotly: fx/hover.ts searches (and labels) traces in `zorder` order
  const zorder = (r: Resolved) => zorderOf(data[r.index])
  for (const r of [...resolved].sort((a, b) => zorder(a) - zorder(b))) {
    if (!r.visible) continue
    const t = data[r.index]
    if (t.hoverinfo === 'skip' || (r.kind === 'scatter' && !r.hoverPoints)) continue
    const thl = t.hoverlabel ?? {}
    const base = {
      index: r.index,
      xaxis: r.xaxis,
      yaxis: r.yaxis,
      name: traceName(t.name, r.index),
      // plotly: coerceHoverinfo — a lone trace's default drops `name`
      hoverinfo: t.hoverinfo ?? (data.length === 1 ? 'x+y+z+text' : 'all'),
      hovertemplate: t.hovertemplate,
      // (a heatmap's are per cell: `cellText`, `cellHovertext`)
      ...r.kind !== 'heatmap' && { hovertext: (t as ScatterTrace).hovertext, text: (t as ScatterTrace).text },
      customdata: t.customdata,
      hoverlabel: {
        bgcolor: thl.bgcolor ?? hoverlabel.bgcolor,
        bordercolor: thl.bordercolor ?? hoverlabel.bordercolor,
        font: {
          family: thl.font?.family ?? hoverlabel.font.family,
          size: thl.font?.size ?? hoverlabel.font.size,
          color: thl.font?.color ?? hoverlabel.font.color,
        },
        namelength: thl.namelength ?? (t.hovertemplate ? -1 : hoverlabel.namelength),
        align: thl.align ?? hoverlabel.align,
      } satisfies TraceHoverLabel,
      xhoverformat: t.xhoverformat,
      yhoverformat: t.yhoverformat,
      input: t,
      // (heatmaps aren't in the legend, nor in unified hover)
      legend: legendInputFor(t, r) ?? legendInput(t, r.index, { kind: 'scatter' })!,
    }
    if (r.kind === 'scatter') {
      const n = min(r.x.length, r.y.length)
      const x: (number | undefined)[] = new Array(n)
      const y: (number | undefined)[] = new Array(n)
      let sortedX = true
      let prev = -Infinity
      const { stack } = r
      for (let i = 0; i < n; i++) {
        // plotly: scatter/calc.ts — an invalid coordinate makes the point BADNUM in both
        const ok = isNum(r.x[i]) && isNum(r.y[i])
        x[i] = ok ? r.x[i] : undefined
        y[i] = ok ? r.y[i] : undefined
        if (ok) {
          if (r.x[i]! < prev) sortedX = false
          prev = r.x[i]!
        }
      }
      // (log axes: the data, for events; a missing `x` / `y` is the point index, plotly's `x0: 0`, `dx: 1`)
      const dataOf = (id: AxisId, values: Datum[] | undefined) => axes[id].tickState.type !== 'log' ? undefined
        : x.map((v, i) => v === undefined ? undefined : values ? d2c(values[i], 'linear') : i)
      const xData = dataOf(r.xaxis, t.x)
      const yData = dataOf(r.yaxis, t.y)
      traces.push({
        ...base,
        kind: 'scatter',
        x,
        y,
        ...xData && { xData },
        ...yData && { yData },
        hasMarkers: r.hasMarkers,
        // plotly: drawing#makePointStyleFns `ms2mrc`: `(size || 6) / 2`, or a bubble's per point
        mrc: !r.hasMarkers ? 0 : r.bubble ? (stack ? stack.i.map(di => di === null ? 0 : r.bubble!.mrc[di]) : r.bubble.mrc) : (r.markerSize || 6) / 2,
        color: segmentColors(r, scatterTraceColor(r)),
        sortedX,
        ...stack && { stack: { i: stack.i, s: stack.s } },
        // plotly: scattergl/calc.ts builds its tree from `TOO_MANY_POINTS`, on linear axes
        ...r.gl && { gl: { tree: n >= GL_TOO_MANY && axes[r.xaxis].tickState.type !== 'log' && axes[r.yaxis].tickState.type !== 'log' } },
      } satisfies HoverScatterTrace)
    } else if (r.kind === 'heatmap') {
      const h = t as HeatmapTrace
      traces.push({
        ...base,
        kind: 'heatmap',
        calc: r.calc,
        cell: r.cell,
        zsmooth: !!h.zsmooth,
        hoverongaps: h.hoverongaps ?? true,
        cross: crossStyle(h.hovercross, (z: number) => { const [r_, g, b, a] = r.color(z); return `rgba(${Math.round(r_)},${Math.round(g)},${Math.round(b)},${a})` }, [h.xgap ?? 0, h.ygap ?? 0]),
        zrange: r.zrange,
        zhoverformat: h.zhoverformat,
        cellText: h.text,
        cellHovertext: h.hovertext,
        color: DEFAULT_LINE,
      } satisfies HoverHeatmapTrace)
    } else {
      const res = barResults.get(r.index)!
      const ext = extentsOf(r)
      traces.push({
        ...base,
        kind: 'bar',
        orientation: r.orientation,
        bars: res.bars.map(d => ({ i: d.i, p: d.p, center: d.center, w: d.w, b: d.b, s: d.s })),
        bardelta: res.bardelta,
        bargroupwidth: res.bargroupwidth,
        extents: ext.map,
        extentKey: ext.key,
        color: barTraceColor(r),
        lineColor: r.lineColor,
        lineWidth: r.lineWidth,
        hasBase: r.base !== undefined,
        ...r.histogram && { histogram: { ph: r.histogram.ph, pts: r.histogram.pts } },
        ...groupMeans?.hover.has(r.index) && { groupmean: groupMeans.hover.get(r.index) },
      } satisfies HoverBarTrace)
    }
  }

  const legendInputs = resolved
    .map(r => legendInputFor(data[r.index], r))
    .filter((x): x is LegendTraceInput => x !== null)
  return {
    hovermode,
    hoverdistance: layout.hoverdistance ?? 20,
    spikedistance: layout.spikedistance ?? -1,
    xaxis: axis('x'),
    xaxis2: used.has('x2') ? axis('x2') : null,
    yaxis: axis('y'),
    yaxis2: used.has('y2') ? axis('y2') : null,
    subplots,
    hoversubplots: layout.hoversubplots ?? 'overlaying',
    traces,
    hoverlabel,
    bgColor: combineColors(layout.plot_bgcolor ?? BACKGROUND, paper),
    seeThrough: opacity(layout.plot_bgcolor ?? BACKGROUND) < 1 && opacity(paper) < 1,
    width: size.width,
    height: size.height,
    legendTraceorder: legendTraceorder(legendInputs, legendIn, barmode),
    legendFont,
    legendBgcolor,
    legendBordercolor,
    ...groupMeans && layout.groupmeans?.hovertemplate !== undefined && { groupMeanHovertemplate: layout.groupmeans.hovertemplate },
  }
}

function legendInputFor(t: Trace, r: Resolved): LegendTraceInput | null {
  if (r.kind === 'heatmap') return null
  return legendInput(t, r.index, r.kind === 'bar'
    ? { kind: 'bar', color: r.color, pattern: r.pattern, barLineColor: r.lineColor, barLineWidth: r.lineWidth }
    : {
      kind: 'scatter', hasLines: r.hasLines, hasMarkers: r.hasMarkers, lineColor: r.lineColor, lineWidth: r.lineWidth, dash: r.dashName,
      markerColor: r.markerColor, markerSize: r.markerSize, markerOpacity: r.markerOpacity,
      markerLineColor: r.markerLineColor, markerLineWidth: r.markerLineWidth, markerSymbol: r.markerSymbol,
      textSample: r.textSample,
      fill: r.fill === 'none' ? null : r.fillcolor, fillsToNext: r.fill === 'tonextx' || r.fill === 'tonexty',
    })
}
