/**
 * Legend layout (pure): which traces get entries, their order, item geometry and symbols, the
 * legend box position, and the margin push that shrinks the plot area (plotly's legend automargin).
 *
 * Provenance (tripwire rule; paths in the `runsascoded/plotly.js` fork's `src/`):
 * - `components/legend/defaults.ts#groupDefaults`: `showlegend` default (≥2 legend traces, an explicit
 *   `showlegend: true` counts twice), default `traceorder` (`reversed` for stacked bars, `grouped`
 *   with any `legendgroup`), orientation-dependent `x`/`y`/`xanchor`/`yanchor` defaults.
 * - `components/legend/get_legend_data.ts`: grouping, `legendrank` sort, reversal.
 * - `components/legend/draw.ts`: `computeTextDimensions` (item height `max(lines·1.3·size, 16) + 3`,
 *   text position), `computeLegendDimensions` (vertical stacking, horizontal rows/wrapping, grouped
 *   columns, `entrywidth`, final `ceil`s, `_maxHeight`), `drawOne` (anchoring, `autoexpand`
 *   constraint, bg rect, scrollbar), `expandMargin`, `setupTraceToggle` rect.
 * - `components/legend/style.ts`: symbol geometry (`M5,0h30` line, marker at `(itemwidth +
 *   textgap) / 2`, `M6,6H-6V-6H6Z` bar square) and width/size bounds.
 * - `components/legend/constants.ts` (`itemGap` 5), `attributes.ts` (`itemwidth` 30,
 *   `tracegroupgap` 10, `bordercolor`, `borderwidth`), `constants/alignment.ts` (`FROM_TL`/`FROM_BR`).
 * - The push feeds `margins.ts` (plotly `autoMargin` / `doAutoMargin`); `scene.ts#layoutPasses` runs
 *   `_doPlot`'s draw/push sequence.
 */
import type { MeasureText } from '../core/measure'
import { parseColor, textShadow } from '../core/color'
import { dashStyle } from './dash'
import { legendTargets, togglesTraces } from '../interaction/legend-targets'
import type { MarginPush, Margins, PlotSize } from './margins'
import { patternScene, type PatternLayout, type PatternScene } from './pattern'
import type { Layout, LegendLayout, ShapeLayout, Trace, XAxisId } from './schema'
import type { MarkerSymbol } from './symbols'
import { LINE_SPACING, measureLine, pointTextOffset, splitLines } from './text'

const { abs, ceil, floor, max, min } = Math

export type { MeasureText }

// plotly: components/legend/constants.ts, attributes.ts, style.ts
const ITEM_GAP = 5
const ITEM_WIDTH = 30
/** `placement: 'x'`: the symbols' slot (a flag on its pole, not a sample of the trace's line) */
const STRIP_ITEM_WIDTH = 16
/** px between an item's buttons (`legendButtons`) */
export const LEGEND_BUTTON_GAP = 4

/** `<SvgPlot legendButtons>`, as the layout sees it: how many buttons each item has, in place of its symbol, their
 *  size, and whether one toggles its item (so `legend.showall` offers "Hide all") */
export interface LegendButtonsLayout {
  count: number
  size: number
  toggles: boolean
}
/** plotly: legend/style.ts — the bar square's side, and the bound on a marker's size. */
const BAR_SQUARE = 12
const MAX_MARKER_SIZE = 16
const TRACE_GROUP_GAP = 10
/** `legend.overflow: 'shrink'` takes the font down to this (or the legend's own size, if smaller). */
export const LEGEND_SHRINK_MIN_FONT = 9
const TITLE_PAD = 2
const SCROLLBAR_WIDTH = 6
const SCROLLBAR_MARGIN = 4
const SCROLLBAR_MIN_HEIGHT = 20
const MAX_LINE_WIDTH = 10
const MAX_MARKER_LINE_WIDTH = 5
// plotly: constants/alignment.ts
const FROM_TL = { left: 0, center: 0.5, right: 1, top: 0, middle: 0.5, bottom: 1 } as const
const FROM_BR = { left: 1, center: 0.5, right: 0, top: 1, middle: 0.5, bottom: 0 } as const

/** A trace's legend-relevant, already-resolved attributes. */
export interface LegendTraceInput {
  index: number
  name: string
  /** `true`, or `'legendonly'` (drawn at half opacity); `visible: false` traces aren't passed. */
  visible: true | 'legendonly'
  showlegend: boolean
  legendgroup: string
  legendrank: number
  opacity: number
  kind: 'scatter' | 'bar'
  hasLines: boolean
  hasMarkers: boolean
  lineColor: string
  lineWidth: number
  dash: string
  markerColor: string
  markerSize: number
  markerOpacity: number
  markerLineColor: string
  markerLineWidth: number
  markerSymbol: MarkerSymbol
  /** A scatter with labels and nothing else: its first label's position and font (plotly's "Aa" sample). */
  /** The first point's `textposition` and `textfont`. */
  textSample: { position: string, color: string, family: string, shadow?: string } | null
  /** `fillcolor`, for a scatter with a `fill`. */
  fill: string | null
  /** `fill: 'tonextx'` or `'tonexty'` (reverses the legend by default). */
  fillsToNext: boolean
  barColor: string
  barPattern: PatternScene | null
  barLineColor: string
  barLineWidth: number
  /** `legendx` (with `legend.placement: 'x'`): the x it stands over, on its axis (a trace's `xaxis`, a shape's `xref`) */
  at: { axis: XAxisId | 'paper', x: unknown } | null
}

/** What a legend item's symbol shows (plotly's layers): a scatter's `'fill'`, `'line'` and `'marker'`, a bar's
 *  `'bar'` square, or `'text'` (plotly's "Aa", for a scatter with only labels). */
export type LegendSymbolKind = 'fill' | 'line' | 'bar' | 'marker' | 'text'

/** A legend entry, as a custom item renderer gets it (`<SvgPlot legendItem>`). Colors and `opacity` are the drawn
 *  trace's, so a faded trace's entry has them faded (the default fade lowers `opacity`). */
export interface LegendEntry {
  /** Index into the plot's traces. */
  trace: number
  name: string
  legendgroup: string
  /** What plotly's symbol would show, bottom layer first. */
  kinds: LegendSymbolKind[]
  /** The symbol's main color: a bar's fill, else the line's, the marker's, or the fill's. */
  color: string
  colors: { fill?: string, line?: string, bar?: string, marker?: string }
  /** The line's `line.dash` (a plotly dash name or px list), when it has one other than `'solid'`. */
  dash: string | null
  /** The trace's `opacity`. */
  opacity: number
  /** `visible: 'legendonly'` (plotly draws the item at half opacity, which pltly applies around it too). */
  hidden: boolean
}

/** A custom legend item's size, px: its box in the legend's rows or column, in place of plotly's symbol and text.
 *  Items keep plotly's `itemGap` (5px) between them, and the box gets no other padding. */
export type LegendItemSize = (entry: LegendEntry) => { width: number, height: number }

export function legendEntry(t: LegendTraceInput): LegendEntry {
  const scatter = t.kind === 'scatter'
  const colors: LegendEntry['colors'] = {
    ...scatter && t.fill && { fill: t.fill },
    ...scatter && t.hasLines && { line: t.lineColor },
    ...!scatter && { bar: t.barColor },
    ...scatter && t.hasMarkers && { marker: t.markerColor },
  }
  const kinds: LegendSymbolKind[] = [
    ...colors.fill ? ['fill' as const] : [],
    ...colors.line ? ['line' as const] : [],
    ...colors.bar ? ['bar' as const] : [],
    ...colors.marker ? ['marker' as const] : [],
    ...scatter && t.textSample && !colors.fill && !colors.line && !colors.marker ? ['text' as const] : [],
  ]
  return {
    trace: t.index,
    name: t.name,
    legendgroup: t.legendgroup,
    kinds,
    color: colors.bar ?? colors.line ?? colors.marker ?? colors.fill ?? t.textSample?.color ?? t.lineColor,
    colors,
    dash: colors.line && t.dash && t.dash !== 'solid' ? t.dash : null,
    opacity: t.opacity,
    hidden: t.visible === 'legendonly',
  }
}

export interface LegendItemScene {
  /** Index into `data`. */
  trace: number
  name: string
  /** Item origin (plotly's `g.traces` translate, absolute): the row's vertical center, left edge. */
  x: number
  y: number
  /** Row height (plotly `d[0].height`). */
  height: number
  /** `0.5` for `visible: 'legendonly'` entries, else `1` (plotly `g.traces` opacity). */
  opacity: number
  /** The trace's `opacity`, applied to the symbol (plotly `g.layers` opacity). */
  symbolOpacity: number
  /** Text anchor point (`text-anchor: start`), absolute. */
  text: { x: number, y: number, lines: string[] }
  /** A scatter's fill, under its line. */
  fill: { x: number, y: number, width: number, height: number, color: string } | null
  line: { x1: number, x2: number, y: number, color: string, width: number, dasharray: string } | null
  /** `lineWidth` 0: no outline. */
  marker: { x: number, y: number, r: number, symbol: MarkerSymbol, color: string, opacity: number, lineColor: string, lineWidth: number } | null
  bar: { x: number, y: number, width: number, height: number, fill: string, pattern: PatternScene | null, stroke: string | null, strokeWidth: number } | null
  /** plotly's "Aa", for a scatter with labels and nothing else. */
  sample: { x: number, y: number, anchor: 'start' | 'middle' | 'end', lines: string[], font: { family: string, size: number, color: string, shadow?: string } } | null
  /** Hover/click target (plotly's `legendtoggle` rect), absolute. */
  hit: { x: number, y: number, width: number, height: number }
  /** A custom item (`legendItemSize`): its entry, and its box (absolute), drawn in place of the symbol and text
   *  (which are then empty). */
  custom: { entry: LegendEntry, x: number, y: number, width: number, height: number } | null
  /** `legend.placement: 'x'`: the line from its symbol (`y1`) down to the plot (`y2`), at its x */
  pole: { x: number, y1: number, y2: number, color: string } | null
  /** `legendButtons`, in place of the symbol (which is then empty): each button's left edge (flipped, mirrored: the first
   *  rightmost), their top (absolute), size, and the item's color (its symbol's) */
  buttons: { xs: number[], y: number, size: number, color: string } | null
  /** `legend.placement: 'x'`, near the right end: its text first, its symbol after; `edge`, the x between them (where
   *  its label's hit region ends and its swatch's starts) */
  flipped: { edge: number } | null
}

export interface LegendScene {
  /** Legend box: plotly `legend` translate + `_width` / `_effHeight`. */
  x: number
  y: number
  width: number
  height: number
  bg: { x: number, y: number, width: number, height: number, fill: string, stroke: string, strokeWidth: number }
  font: { family: string, size: number, color: string }
  items: LegendItemScene[]
  /** When the items don't all fit (`maxheight`). */
  scroll: LegendScroll | null
  /** `placement: 'x'`: each item's tier and flip, for the next layout (`LayoutSceneOpts.legendStrip`) */
  strip?: StripTier[]
  /** `placement: 'x'`: how many tiers it's tall (`LayoutSceneOpts.legendStripTiers`, zoomed) */
  tiers?: number
}

interface Rect { x: number, y: number, width: number, height: number }

export interface LegendScroll {
  /** How far the items scroll, px. */
  max: number
  /** The visible part. */
  clip: Rect
  /** The scrollbar at the top, and how far it moves. */
  bar: Rect
  barMax: number
  /** `legend.scrollstart: 'end'` (pltly's): scrolled to the end until scrolled by hand. */
  startAtEnd: boolean
}

type XAnchor = 'left' | 'center' | 'right'
type YAnchor = 'top' | 'middle' | 'bottom'

export interface ResolvedLegend {
  /** pltly's `'x'`: a strip over the plot, each item over its x (`legendx`) */
  placement: 'box' | 'x'
  orientation: 'v' | 'h'
  x: number
  y: number
  /** `'paper'`: `x` / `y` are plot-area fractions; `'container'`: figure fractions. */
  xref: 'paper' | 'container'
  yref: 'paper' | 'container'
  xanchor: XAnchor
  yanchor: YAnchor
  grouped: boolean
  font: { family: string, size: number, color: string }
  bgcolor: string
  bordercolor: string
  borderwidth: number
  maxheight: number | undefined
  overflow: 'scroll' | 'shrink'
  scrollstart: 'start' | 'end'
  entrywidth: number | undefined
  entrywidthmode: 'pixels' | 'fraction'
  /** The symbols' slot (plotly's, at least 30; pltly's, down to `MIN_LEGEND_ITEM_WIDTH`). */
  itemwidth: number
  /** `legendButtons`, in the symbols' slot (which is then as wide as they are) */
  buttons: LegendButtonsLayout | null
  /** pltly's: px from each entry's drawn symbol to its text; `undefined`: plotly's text position. */
  itemtextgap: number | undefined
  /** pltly's, for horizontal legends: `'balanced'` spreads entries evenly over the rows, `'fill'` also spreads
   *  each row across the legend's width; `undefined`: plotly's rows. */
  rows: 'balanced' | 'fill' | undefined
  tracegroupgap: number
  /** Entries in draw order, grouped (plotly `legendData`). */
  groups: LegendTraceInput[][]
}

/** plotly: plots.ts `supplyDataDefaults` — unnamed traces are called `trace <index>`. */
export function traceName(name: string | undefined, index: number): string {
  return name ?? `trace ${index}`
}

/** Whether plotly draws a legend (defaults.ts#groupDefaults: `legend.visible`, and the `showlegend` default). */
export function showsLegend(data: readonly Trace[], layout: Layout): boolean {
  if (layout.legend?.visible === false) return false
  if (layout.showlegend !== undefined) return layout.showlegend
  let count = 0
  let reallyHasATrace = false
  for (const t of data) {
    // (heatmaps' `showlegend` defaults to false)
    if (t.visible === false || !(t.showlegend ?? t.type !== 'heatmap')) continue
    count++
    reallyHasATrace = true
    if (t.showlegend === true) count++
  }
  // (a shape's item: its `showlegend` is always explicit)
  for (const s of layout.shapes ?? []) {
    if (!s.showlegend || s.visible === false) continue
    count += 2
    reallyHasATrace = true
  }
  return reallyHasATrace && count > 1
}

const isRightAnchor = (a: string, x: number) => a === 'right' || (a === 'auto' && x >= 2 / 3)
const isCenterAnchor = (a: string, x: number) => a === 'center' || (a === 'auto' && x > 1 / 3 && x < 2 / 3)
const isBottomAnchor = (a: string, y: number) => a === 'bottom' || (a === 'auto' && y <= 1 / 3)
const isMiddleAnchor = (a: string, y: number) => a === 'middle' || (a === 'auto' && y > 1 / 3 && y < 2 / 3)

/** plotly: defaults.ts#groupDefaults — `traceorder`, defaulting to `reversed` for stacked bars and
 *  `grouped` with any legendgroup. */
export function legendTraceorder(inputs: readonly LegendTraceInput[], legend: LegendLayout, barmode: string): string {
  let reversedDflt = false
  let groupedDflt = false
  for (const t of inputs) {
    if ((t.kind === 'bar' && barmode === 'stack') || t.fillsToNext) reversedDflt = true
    if (t.legendgroup !== '') groupedDflt = true
  }
  return legend.traceorder ?? ([reversedDflt && 'reversed', groupedDflt && 'grouped'].filter(Boolean).join('+') || 'normal')
}

/**
 * plotly: get_legend_data.ts — entries grouped by legendgroup (when `grouped`), groups sorted by
 * their min `legendrank`, entries by `legendrank`; `reversed` reverses each group's entries, not the groups' order
 * (all entries, when they make one group: not `grouped`, or no legendgroups).
 */
export function legendGroups<T extends { legendgroup: string, legendrank: number }>(entries: readonly T[], traceorder: string): T[][] {
  const grouped = traceorder.includes('grouped')
  const reversed = traceorder.includes('reversed')
  const lgroups: string[] = []
  const byGroup = new Map<string, T[]>()
  let hasOneNonBlankGroup = false
  let unique = 0
  for (const t of entries) {
    if (t.legendgroup === '' || !grouped) {
      const key = `~~i${unique++}`
      lgroups.push(key)
      byGroup.set(key, [t])
    } else if (!byGroup.has(t.legendgroup)) {
      lgroups.push(t.legendgroup)
      hasOneNonBlankGroup = true
      byGroup.set(t.legendgroup, [t])
    } else {
      byGroup.get(t.legendgroup)!.push(t)
    }
  }
  let groups: T[][] = lgroups.map(g => byGroup.get(g)!)
  if (!hasOneNonBlankGroup || !grouped) groups = groups.length ? [groups.map(g => g[0])] : []
  const minRank = (g: T[]) => min(...g.map(t => t.legendrank))
  groups = groups.map((g, k) => ({ g, k })).sort((a, b) => (minRank(a.g) - minRank(b.g)) || (a.k - b.k)).map(({ g }) => g)
  return groups.map(g => {
    const sorted = g.map((t, k) => ({ t, k })).sort((a, b) => (a.t.legendrank - b.t.legendrank) || (a.k - b.k)).map(({ t }) => t)
    return reversed ? sorted.reverse() : sorted
  })
}

/** plotly: defaults.ts#groupDefaults + get_legend_data.ts. */
export function resolveLegend(
  inputs: readonly LegendTraceInput[],
  legend: LegendLayout,
  opts: { font: { family: string, size: number, color: string }, paperBg: string, borderDefault: string, barmode: string, buttons?: LegendButtonsLayout },
): ResolvedLegend {
  const traceorder = legendTraceorder(inputs, legend, opts.barmode)
  const grouped = traceorder.includes('grouped') && legend.placement !== 'x'

  const placement = legend.placement ?? 'box'
  // (a strip: a row's anchors, not a column's)
  const orientation = placement === 'x' ? 'h' : legend.orientation ?? 'v'
  const isH = orientation === 'h'
  // paper-referenced defaults (xref/yref other than 'paper' are rejected by the schema)
  const x = legend.x ?? (isH ? 0 : 1.02)
  const y = legend.y ?? (isH ? -0.1 : 1)
  const xanchorIn = legend.xanchor ?? 'left'
  const yanchorIn = legend.yanchor ?? (isH ? 'top' : 'auto')
  const xanchor: XAnchor = isRightAnchor(xanchorIn, x) ? 'right' : isCenterAnchor(xanchorIn, x) ? 'center' : 'left'
  const yanchor: YAnchor = isBottomAnchor(yanchorIn, y) ? 'bottom' : isMiddleAnchor(yanchorIn, y) ? 'middle' : 'top'

  // get_legend_data.ts: one entry per `showlegend` trace
  const entries = inputs.filter(t => t.showlegend)
  const groups = legendGroups(entries, traceorder)
  // `showall`: "Hide all" / "Show all", last (a group of its own in a grouped legend)
  if (legend.showall && (togglesTraces(legendTargets(legend)) || !!opts.buttons?.toggles) && groups.length) {
    const all = showAllInput(entries.every(t => t.visible === 'legendonly'))
    if (grouped && groups.length > 1) groups.push([all])
    else groups[groups.length - 1].push(all)
  }

  const font = {
    family: legend.font?.family ?? opts.font.family,
    size: legend.font?.size ?? opts.font.size,
    color: legend.font?.color ?? opts.font.color,
  }
  return {
    placement,
    orientation,
    x,
    y,
    xref: legend.xref ?? 'paper',
    yref: legend.yref ?? 'paper',
    xanchor,
    yanchor,
    grouped,
    font,
    bgcolor: legend.bgcolor ?? opts.paperBg,
    bordercolor: legend.bordercolor ?? opts.borderDefault,
    borderwidth: legend.borderwidth ?? 0,
    maxheight: legend.maxheight,
    overflow: legend.overflow ?? 'scroll',
    scrollstart: legend.scrollstart ?? 'start',
    entrywidth: legend.entrywidth,
    entrywidthmode: legend.entrywidthmode ?? 'pixels',
    itemwidth: legend.itemwidth ?? (placement === 'x' ? STRIP_ITEM_WIDTH : ITEM_WIDTH),
    buttons: opts.buttons?.count ? opts.buttons : null,
    itemtextgap: legend.itemtextgap,
    rows: legend.rows,
    tracegroupgap: legend.tracegroupgap ?? TRACE_GROUP_GAP,
    groups,
  }
}

export interface LegendLayoutResult {
  scene: LegendScene
  /** A paper-referenced legend's margin push. */
  push: MarginPush | null
  /** A container-referenced one's reserved margin, on one side. */
  reserved: Partial<Margins> | null
}

/** plotly: lib/index.ts#constrain — with the bounds swapped (a legend bigger than the figure), `v`
 *  still lands between them. */
function constrain(v: number, lo: number, hi: number): number {
  return lo > hi ? max(hi, min(lo, v)) : max(lo, min(hi, v))
}

/**
 * Lay the legend out against plot size `gs` (plotly draws it with the margins current at draw time;
 * see `layoutWithLegend`).
 */
export function layoutLegend(
  L: ResolvedLegend,
  gs: PlotSize,
  size: { width: number, height: number },
  autoexpand: boolean,
  measure: MeasureText,
  itemSize?: LegendItemSize,
  /** `placement: 'x'`: an item's x, in px (absolute); `null`, none; `'off'`, off its axis's range (it's left out) */
  at?: (t: LegendTraceInput) => number | null | 'off',
  /** `placement: 'x'`: the last layout's tiers and flips (`scene.legend.strip`), kept while they still work */
  prior?: readonly StripTier[],
  /** `placement: 'x'`: at least this many tiers tall (the unzoomed strip's, while zoomed: the plot doesn't move) */
  minTiers = 1,
): LegendLayoutResult {
  const isVertical = L.orientation !== 'h'
  const isFraction = L.entrywidthmode === 'fraction'
  const bw = L.borderwidth
  const bw2 = 2 * bw
  const itemGap = ITEM_GAP
  // (`legendButtons`: in the symbol's place, as wide as they are; not on custom items, nor on "Hide all")
  const B = itemSize ? null : L.buttons
  const iw = B ? B.count * B.size + (B.count - 1) * LEGEND_BUTTON_GAP : L.itemwidth
  const hasButtons = (t: LegendTraceInput) => !!B && t.index !== SHOW_ALL_TRACE
  const extent = (t: LegendTraceInput) => hasButtons(t) ? itemGap + iw : symbolExtent(t, iw)
  /** An item's buttons, the first's left edge at `x0`, centered on `oy` */
  const buttonsAt = (t: LegendTraceInput, x0: number, oy: number): LegendItemScene['buttons'] => B && {
    xs: Array.from({ length: B.count }, (_, k) => x0 + k * (B.size + LEGEND_BUTTON_GAP)),
    y: oy - B.size / 2,
    size: B.size,
    color: poleGeometry(t, null, L.itemwidth).color,
  }
  /** Where an item's pole meets it: its first button's middle (flipped, its last's), from the buttons' foot */
  const poleOf = (t: LegendTraceInput, custom: { width: number, height: number } | null): PoleGeometry => B && !custom && hasButtons(t)
    ? { at: itemGap + B.size / 2, drawn: itemGap, end: itemGap + iw, top: B.size / 2, color: poleGeometry(t, null, L.itemwidth).color }
    : poleGeometry(t, custom, iw)
  // plotly's text position; with `itemtextgap`, each entry's text sits that far past its drawn symbol, and in
  // columns (vertical or grouped legends) at the farthest of them
  const textGap = iw + itemGap * 2
  // (custom items: their box is the whole item)
  // ("Hide all" has no symbol: its text starts where symbols do, except in a column)
  const ownTextX = (t: LegendTraceInput) =>
    itemSize ? 0 : t.index === SHOW_ALL_TRACE ? itemGap : L.itemtextgap === undefined ? textGap : extent(t) + L.itemtextgap
  const columnTextX = max(0, ...L.groups.flat().map(ownTextX))
  const textX = (t: LegendTraceInput) => isVertical || L.grouped ? columnTextX : ownTextX(t)
  const endPad = 2 * (bw + itemGap)

  const isBelow = L.y < 0 || (L.y === 0 && L.yanchor === 'top')
  const isAbove = L.y > 1 || (L.y === 1 && L.yanchor === 'bottom')
  const useFullLayoutHeight = isBelow || isAbove || !isVertical
  const maxheight = L.maxheight || (useFullLayoutHeight ? 0.5 : 1)
  const maxHeight = max(maxheight > 1 ? maxheight : maxheight * (useFullLayoutHeight ? size.height : gs.h), 30)

  // computeTextDimensions: a row is its text's height, plus the space plotly leaves (to at least 16px, + 3)
  const rowsIn = (font: ResolvedLegend['font']) => L.groups.map(g => g.map(t => {
    // ("Hide all" is text, in custom legends too)
    if (itemSize && t.index !== SHOW_ALL_TRACE) {
      const entry = legendEntry(t)
      const box = itemSize(entry)
      return { t, entry, lines: [] as string[], width: box.width, text: box.height, space: 0 }
    }
    const lines = splitLines(t.name)
    const width = max(0, ...lines.map(l => measureLine(l, font, measure).width))
    const text = font.size * LINE_SPACING * lines.length
    // (buttons taller than the text make the row as tall)
    return { t, entry: null, lines, width, text, space: max(text, 16, B ? B.size : 0) + 3 - text }
  }))
  let font = L.font
  let rowsAt = rowsIn(font)
  // `overflow: 'shrink'` (pltly's): a vertical legend taller than `maxheight` loses its rows' space, then its font
  // (not custom items': their size is theirs)
  let spacing = 1
  if (L.overflow === 'shrink' && isVertical && !itemSize) {
    const all = rowsAt.flat()
    const gaps = L.grouped ? (rowsAt.length - 1) * L.tracegroupgap : 0
    const room = floor(maxHeight) - endPad - gaps
    // (less a hair, so the `ceil` below stays within it)
    const avail = room - 1e-6
    const text = all.reduce((s, r) => s + r.text, 0)
    const space = all.reduce((s, r) => s + r.space, 0)
    if (text + space > room) {
      if (text <= avail) spacing = (avail - text) / space
      else {
        spacing = 0
        font = { ...L.font, size: max(min(L.font.size, LEGEND_SHRINK_MIN_FONT), L.font.size * avail / text) }
        rowsAt = rowsIn(font)
      }
    }
  }
  const fs = font.size
  const lineHeight = fs * LINE_SPACING
  const rows = rowsAt.map(g => g.map(({ space, text, ...r }) => ({ ...r, height: text + spacing * space })))
  type Row = typeof rows[number][number]
  const traceWidth = (r: Row) => {
    const entry = L.entrywidth
    if (isFraction) return legendMaxWidth * (entry ?? 0)
    return textX(r.t) + (entry || r.width)
  }

  const isLeftOf = L.x < 0 || (L.x === 0 && L.xanchor === 'right')
  const isRightOf = L.x > 1 || (L.x === 1 && L.xanchor === 'left')
  const hw = size.width / 2
  // (pltly's `rows`, on a container-referenced legend: as far as the figure's edge from its anchor)
  const containerWidth = L.xanchor === 'left' ? size.width * (1 - L.x) : L.xanchor === 'right' ? size.width * L.x : 2 * size.width * min(L.x, 1 - L.x)
  const legendMaxWidth = max(
    L.rows && L.xref === 'container' ? containerWidth
      : isLeftOf ? ((isBelow || isAbove) && L.xanchor === 'left' ? gs.l + gs.w : hw)
        : isRightOf ? ((isBelow || isAbove) && L.xanchor === 'right' ? gs.r + gs.w : hw)
          : gs.w,
    2 * textGap,
  )

  /** An item at origin `(ox, oy)` (its left edge, its row's middle), its hit region `hitW` wide */
  const itemAt = (r: Row, ox: number, oy: number, hitW: number): LegendItemScene => {
    const t = r.t
    return {
      trace: t.index,
      name: t.name,
      x: ox,
      y: oy,
      height: r.height,
      opacity: t.visible === 'legendonly' ? 0.5 : 1,
      symbolOpacity: t.opacity,
      text: { x: ox + textX(t), y: oy - lineHeight * ((r.lines.length - 1) / 2 - 0.3), lines: r.lines },
      ...r.entry || hasButtons(t) ? NO_SYMBOL : legendSymbol(t, ox, oy, undefined, iw),
      hit: { x: ox, y: oy - r.height / 2, width: hitW, height: r.height },
      custom: r.entry && { entry: r.entry, x: ox, y: oy - r.height / 2, width: r.width, height: r.height },
      pole: null,
      flipped: null,
      buttons: !r.entry && hasButtons(t) ? buttonsAt(t, ox + itemGap, oy) : null,
    }
  }
  /** The same, mirrored: its text from `ox`, its symbol at the right end (drawn where its unflipped one would be,
   *  mirrored) */
  const flippedAt = (r: Row, ox: number, oy: number, w: number): LegendItemScene => {
    const item = itemAt(r, ox, oy, w)
    if (r.entry) return { ...item, flipped: { edge: ox + w / 2 } }
    const t = r.t
    const g = poleOf(t, null)
    const sx = ox + w - (g.drawn + extent(t))
    // (buttons mirrored too: the first at the end, on the pole)
    const b = hasButtons(t) && buttonsAt(t, sx + itemGap, oy)
    const symbol = b ? { buttons: { ...b, xs: [...b.xs].reverse() } } : legendSymbol(t, sx, oy, undefined, iw)
    return { ...item, ...symbol, text: { ...item.text, x: ox }, flipped: { edge: (ox + r.width + sx + g.drawn) / 2 } }
  }

  if (L.placement === 'x') {
    // (an item whose x is off the range, zoomed in, is left out: anywhere else, it would seem to stand over an x it
    // doesn't)
    const xOf = new Map(rows.flat().map(r => [r, r.t.index === SHOW_ALL_TRACE ? null : at?.(r.t) ?? null]))
    const all = rows.flat().filter(r => xOf.get(r) !== 'off')
    // (by name; items of one name in order)
    const unused = [...prior ?? []]
    const priorOf = all.map(r => {
      const k = unused.findIndex(p => p.name === r.t.name)
      return k < 0 ? undefined : unused.splice(k, 1)[0]
    })
    const placed = stripTiers(all.map(r => ({
      width: traceWidth(r),
      x: xOf.get(r) as number | null,
      pole: poleOf(r.t, r.entry ? { width: r.width, height: r.height } : null),
    })), {
      lo: bw,
      hi: size.width - bw,
      gap: 2 * itemGap,
      start: L.xref === 'paper' ? gs.l + gs.w * L.x : size.width * L.x,
      fromRight: L.xanchor === 'right',
    }, prior && priorOf)
    const tiers = max(minTiers, ...placed.map(s => s.tier + 1))
    const rowH = max(0, ...rows.flat().map(r => r.height))
    const height = ceil(tiers * rowH + 2 * bw + itemGap + POLE_PAD)
    const ly = gs.t - height
    // (in the order of the x's they stand over, however they flip: the keys step through them so; one with none, by
    // where it starts; over one x, the legend's order, not their tiers, which hold over from earlier layouts)
    const items = placed.map((s, i) => ({ s, r: all[i] }))
      .sort((a, b) => (a.s.pole ?? a.s.left) - (b.s.pole ?? b.s.left))
      .map(({ s, r }) => {
        const oy = ly + bw + itemGap + (tiers - 1 - s.tier + 0.5) * rowH
        const item = (s.flip ? flippedAt : itemAt)(r, s.left, oy, s.right - s.left)
        return s.pole === null ? item : { ...item, pole: { x: s.pole, y1: oy + s.poleTop, y2: gs.t, color: s.poleColor } }
      })
    const lx = placed.length ? min(...placed.map(s => s.left)) - bw - itemGap : gs.l
    const width = placed.length ? max(...placed.map(s => s.right)) + bw + itemGap - lx : 0
    const scene: LegendScene = {
      x: lx,
      y: ly,
      width,
      height,
      bg: { x: lx + bw / 2, y: ly + bw / 2, width: width - bw, height: height - POLE_PAD - bw, fill: L.bgcolor, stroke: L.bordercolor, strokeWidth: bw },
      font,
      items,
      scroll: null,
      strip: placed.flatMap((s, i) => s.pole === null ? [] : [{ name: all[i].t.name, tier: s.tier, flip: s.flip }]),
      tiers,
    }
    return { scene, push: autoexpand ? { x: 0.5, y: 1, l: 0, r: 0, t: height, b: 0 } : null, reserved: null }
  }

  // Item translates, relative to the legend origin (group translate folded in)
  const pos = new Map<Row, [number, number]>()
  let width = 0
  let height = 0
  let toggleRectWidth = 0
  const groupWidths = new Map<string, number>()
  /** With `rows`: each item's hit width, to the next item in its row. */
  const rowHits = new Map<Row, number>()
  if (isVertical) {
    rows.forEach((g, gi) => {
      const gy = L.grouped ? gi * L.tracegroupgap : 0
      for (const r of g) {
        pos.set(r, [bw, gy + bw + height + r.height / 2 + itemGap])
        height += r.height
        width = max(width, r.width)
      }
    })
    toggleRectWidth = columnTextX + width
    width += itemGap + columnTextX + bw2
    height += endPad
    if (L.grouped) height += (rows.length - 1) * L.tracegroupgap
  } else if (L.grouped) {
    let maxRowWidth = 0
    let maxGroupHeightInRow = 0
    let groupOffsetX = 0
    let groupOffsetY = 0
    for (const g of rows) {
      let maxWidthInGroup = 0
      let offsetY = 0
      const local: [Row, number][] = []
      for (const r of g) {
        local.push([r, bw + itemGap + r.height / 2 + offsetY])
        offsetY += r.height
        maxWidthInGroup = max(maxWidthInGroup, traceWidth(r))
        groupWidths.set(r.t.legendgroup, maxWidthInGroup)
      }
      const next = maxWidthInGroup + itemGap
      if (groupOffsetX > 0 && next + bw + groupOffsetX > legendMaxWidth) {
        maxRowWidth = max(maxRowWidth, groupOffsetX)
        groupOffsetX = 0
        groupOffsetY += maxGroupHeightInRow + L.tracegroupgap
        maxGroupHeightInRow = offsetY
      } else {
        maxGroupHeightInRow = max(maxGroupHeightInRow, offsetY)
      }
      for (const [r, ly] of local) pos.set(r, [groupOffsetX, groupOffsetY + ly])
      groupOffsetX += next
    }
    width = max(maxRowWidth, groupOffsetX) + bw
    height = groupOffsetY + maxGroupHeightInRow + endPad
  } else if (L.rows && !isFraction) {
    // pltly's `rows`: plotly's count per row (fixed `maxItemWidth + itemGap` columns, or one row when all fit),
    // spread evenly over the rows; `'fill'` justifies each row to the legend's width
    const all = rows.flat()
    const widths = all.map(traceWidth)
    const maxItemWidth = max(0, ...widths)
    const pitch = maxItemWidth + itemGap
    const combined = widths.reduce((a, b) => a + b, 0)
    const oneRow = combined + bw2 + (all.length - 1) * itemGap < legendMaxWidth
    let perRow = all.length
    if (!oneRow) {
      perRow = 1
      while ((perRow + 1) * pitch + bw - itemGap < legendMaxWidth) perRow++
    }
    const nRows = ceil(all.length / perRow)
    const counts = Array.from({ length: nRows }, (_, k) => floor(all.length / nRows) + (k < all.length % nRows ? 1 : 0))
    const fill = L.rows === 'fill'
    const innerWidth = legendMaxWidth - bw2 - itemGap
    let start = 0
    let maxRowWidth = 0
    for (const count of counts) {
      const row = all.slice(start, start + count)
      const rowWidths = widths.slice(start, start + count)
      start += count
      const gap = fill && count > 1 ? (innerWidth - rowWidths.reduce((a, b) => a + b, 0)) / (count - 1) : itemGap
      let x = 0
      row.forEach((r, j) => {
        pos.set(r, [bw + x, bw + height + r.height / 2 + itemGap])
        const next = fill || oneRow ? rowWidths[j] + gap : pitch
        // (to the next item; the last, `itemGap` past its own width)
        rowHits.set(r, j < count - 1 ? next : rowWidths[j] + itemGap)
        if (j === count - 1) maxRowWidth = max(maxRowWidth, x + rowWidths[j] + itemGap)
        x += next
      })
      height += max(0, ...row.map(r => r.height))
    }
    width = fill ? legendMaxWidth : maxRowWidth + bw2
    height += endPad
  } else {
    const all = rows.flat()
    let maxItemWidth = 0
    let combined = 0
    for (const r of all) {
      const w = traceWidth(r)
      maxItemWidth = max(maxItemWidth, w)
      combined += w
    }
    const oneRow = combined + bw2 + (all.length - 1) * itemGap < legendMaxWidth
    let maxItemHeightInRow = 0
    let offsetX = 0
    let offsetY = 0
    let rowWidth = 0
    let maxRowWidth = 0
    for (const r of all) {
      const w = traceWidth(r)
      let next = oneRow ? w : maxItemWidth
      if (!isFraction) next += itemGap
      if (next + bw + offsetX - itemGap >= legendMaxWidth) {
        maxRowWidth = max(maxRowWidth, rowWidth)
        offsetX = 0
        offsetY += maxItemHeightInRow
        height += maxItemHeightInRow
        maxItemHeightInRow = 0
      }
      pos.set(r, [bw + offsetX, bw + offsetY + r.height / 2 + itemGap])
      rowWidth = offsetX + w + itemGap
      offsetX += next
      maxItemHeightInRow = max(maxItemHeightInRow, r.height)
    }
    if (oneRow) {
      width = offsetX + bw2
      height = maxItemHeightInRow + endPad
    } else {
      width = max(maxRowWidth, rowWidth) + bw2
      height += maxItemHeightInRow + endPad
    }
  }
  width = ceil(max(width, 2 * (bw + TITLE_PAD)))
  height = ceil(max(height, 2 * (bw + itemGap)))
  const effHeight = min(height, maxHeight)

  // drawOne: anchoring (paper or container x/y), the autoexpand constraint (paper refs only)
  const paperX = L.xref === 'paper'
  const paperY = L.yref === 'paper'
  let lx = (paperX ? gs.l + gs.w * L.x : size.width * L.x) - FROM_TL[L.xanchor] * width
  let ly = (paperY ? gs.t + gs.h * (1 - L.y) : size.height * (1 - L.y)) - FROM_TL[L.yanchor] * effHeight
  // (expandMargin reserves from the unconstrained position)
  const reservable = { r: size.width - lx, l: lx + width, b: size.height - ly, t: ly + effHeight }
  if (autoexpand) {
    if (paperX) lx = constrain(lx, 0, size.width - width)
    if (paperY) ly = constrain(ly, 0, size.height - effHeight)
  }

  // setupTraceToggle / computeLegendDimensions toggle rects
  const items: LegendItemScene[] = []
  for (const g of rows) {
    for (const r of g) {
      const [px, py] = pos.get(r)!
      const t = r.t
      let hitW = rowHits.get(r) ?? (toggleRectWidth || (L.grouped && t.legendgroup !== '' && groupWidths.has(t.legendgroup) ? groupWidths.get(t.legendgroup)! : traceWidth(r)))
      if (!isVertical && !isFraction && !rowHits.has(r)) hitW += itemGap
      items.push(itemAt(r, lx + px, ly + py, hitW))
    }
  }

  const scene: LegendScene = {
    x: lx,
    y: ly,
    width,
    height: effHeight,
    bg: { x: lx + bw / 2, y: ly + bw / 2, width: width - bw, height: effHeight - bw, fill: L.bgcolor, stroke: L.bordercolor, strokeWidth: bw },
    font,
    items,
    scroll: null,
  }
  if (height > maxHeight) {
    // (the scrollbar is drawn past the legend's width, which the margins don't make room for)
    scene.bg.width = width - bw2 + SCROLLBAR_WIDTH + SCROLLBAR_MARGIN
    const barHeight = max(SCROLLBAR_MIN_HEIGHT, effHeight * effHeight / height)
    scene.scroll = {
      max: height - effHeight,
      clip: { x: lx + bw, y: ly + bw, width: scene.bg.width, height: effHeight - bw2 },
      bar: { x: lx + width, y: ly + SCROLLBAR_MARGIN, width: SCROLLBAR_WIDTH, height: barHeight },
      barMax: effHeight - barHeight - 2 * SCROLLBAR_MARGIN,
      startAtEnd: L.scrollstart === 'end',
    }
  }
  // expandMargin: paper x and y push; otherwise the legend reserves one side, by its container-referenced position
  if (paperX && paperY) {
    const push: MarginPush = {
      x: L.x,
      y: L.y,
      l: width * FROM_TL[L.xanchor],
      r: width * FROM_BR[L.xanchor],
      b: effHeight * FROM_BR[L.yanchor],
      t: effHeight * FROM_TL[L.yanchor],
    }
    return { scene, push, reserved: null }
  }
  const sideY = L.y < 0.5 ? 'b' : 't'
  const sideX = L.x < 0.5 ? 'l' : 'r'
  const side = paperX ? sideY : paperY ? sideX : isVertical ? sideX : sideY
  return { scene, push: null, reserved: { [side]: reservable[side] } }
}

/** `placement: 'x'`: px between an item's pole and an item it passes; below the strip's lowest tier, for the poles;
 *  a custom item's pole, from its left edge */
const POLE_CLEAR = 2
const POLE_PAD = 6
const POLE_INSET = 8

/** Where an item's pole meets it, from its origin: `at` (x), `drawn` and `end` (where its symbol starts and ends:
 *  nothing left of it is drawn, and a pole moved along it still meets it), `top` (y, from its row's middle), and its
 *  color (the symbol's) */
export interface PoleGeometry { at: number, drawn: number, end: number, top: number, color: string }

export function poleGeometry(t: LegendTraceInput, custom: { width: number, height: number } | null, iw: number): PoleGeometry {
  const color = t.lineColor || t.markerColor || t.barColor
  if (custom) {
    const at = min(POLE_INSET, custom.width / 2)
    return { at, drawn: 0, end: at, top: custom.height / 2, color }
  }
  const s = legendSymbol(t, 0, 0, undefined, iw)
  const end = symbolExtent(t, iw)
  if (s.line) return { at: s.line.x1, drawn: min(s.line.x1, s.fill?.x ?? s.line.x1), end, top: s.line.y, color: s.line.color }
  if (s.fill) return { at: s.fill.x, drawn: s.fill.x, end, top: s.fill.y + s.fill.height, color: s.fill.color }
  if (s.marker) {
    const { x, r, color: fill, lineColor, lineWidth } = s.marker
    const clear = (parseColor(fill)?.a ?? 1) === 0
    return { at: x, drawn: x - r - lineWidth / 2, end, top: r + lineWidth / 2, color: clear && lineWidth ? lineColor : fill }
  }
  if (s.bar) return { at: s.bar.x + s.bar.width / 2, drawn: s.bar.x, end, top: s.bar.y + s.bar.height, color: s.bar.fill }
  if (s.sample) return { at: s.sample.x, drawn: s.sample.x - TEXT_SAMPLE_SIZE / 2, end, top: TEXT_SAMPLE_SIZE / 2, color: s.sample.font.color }
  return { at: ITEM_GAP, drawn: ITEM_GAP, end, top: 0, color }
}

/** An item in the strip: its box (`left`–`right`), what's drawn of it (`drawn`: nothing outside), its pole's x (`null`:
 *  none), its tier (0: nearest the plot), and whether it's `flip`ped (its text first, its symbol after, the pole at the
 *  symbol's right end) */
export interface StripSlot {
  left: number
  right: number
  drawn: [number, number]
  pole: number | null
  poleTop: number
  poleColor: string
  tier: number
  flip: boolean
}

/** Items with an x up to which every choice of flips is tried (2ⁿ layouts); past it, each split (n + 1): those left of
 *  it unflipped, the rest flipped */
const STRIP_SEARCH = 8

type StripItem = { width: number, x: number | null, pole: PoleGeometry }
type StripBounds = { lo: number, hi: number, gap: number, start: number, fromRight: boolean }
/** An item's tier and flip in the strip, by its name: `LegendScene.strip`, for the next layout */
export interface StripTier { name: string, tier: number, flip: boolean }

/**
 * `legend.placement: 'x'`: each item's tier and box, in `items`' order.
 *
 * An item with an x stands over it, its symbol's left end at it (or, flipped, its right end), its pole down from
 * there. Each goes in the lowest tier where (a) it overlaps no item (within `gap`), (b) no pole from a higher tier
 * passes through what's drawn of it, and (c) its own pole passes through nothing drawn below it; where no tier has
 * all three (a crossing), the lowest with (a) and (b). Unflipped items go right to left, then flipped ones left to
 * right: each drawn from its pole away from those placed, the poles placed later clear them, so crossings come only
 * where items meet head on, or where one doesn't fit and moves to.
 *
 * An item that doesn't fit on its side of its x moves in from the end; where its pole then misses its symbol (through
 * its text, or off its end), that's a crossing too.
 *
 * Which items flip: with up to `STRIP_SEARCH` items, every choice; with more, each split, those left of it unflipped
 * and the rest flipped. The layout kept has the fewest crossings, then tiers, then flips. Items without an x then go
 * from `start` (or, `fromRight`, up to it), each in the lowest tier where (a) and (b) leave room.
 *
 * `prior`: each item's tier and flip in the last layout. Where every item with an x has one, and they still give a
 * layout with (a) (an empty tier closed up), with no more crossings or tiers than the search's, it stands: an x that
 * moves a little doesn't swap items' tiers.
 */
export function stripTiers(items: readonly StripItem[], b: StripBounds, prior?: readonly ({ tier: number, flip: boolean } | undefined)[]): StripSlot[] {
  const placed = items.map((it, i) => ({ it, i })).filter(({ it }) => it.x !== null)
  const n = placed.length
  const rank = placed.map(({ it }) => it.x!).sort((p, q) => p - q)
  const choices = n <= STRIP_SEARCH
    ? Array.from({ length: 2 ** n }, (_, mask) => placed.map((_, k) => !!(mask >> k & 1)))
    : Array.from({ length: n + 1 }, (_, split) => placed.map(({ it }) => split < n && it.x! >= rank[split]))
  let best: { slots: (StripSlot & { i: number })[], score: [number, number, number] } | null = null
  for (const flips of choices) {
    const r = stripGreedy(placed, flips, b)
    const score: [number, number, number] = [r.crossings, max(0, ...r.slots.map(s => s.tier + 1)), flips.filter(Boolean).length]
    if (!best || score[0] < best.score[0] || (score[0] === best.score[0] && (score[1] < best.score[1] || (score[1] === best.score[1] && score[2] < best.score[2])))) {
      best = { slots: r.slots, score }
    }
  }
  const kept = best && prior && stripKept(placed, placed.map(({ i }) => prior[i]), b)
  const slots = kept && kept.crossings <= best!.score[0] && max(0, ...kept.slots.map(s => s.tier + 1)) <= best!.score[1] ? kept.slots : best?.slots ?? []
  const free = stripFree(slots, b.gap)
  items.forEach((it, i) => {
    if (it.x !== null) return
    const w = it.width
    for (let k = 0; ; k++) {
      let left = max(b.lo, min(b.fromRight ? b.start - w : b.start, b.hi - w))
      const put = () => slots.push({ i, left, right: left + w, drawn: [left, left + w], pole: null, poleTop: 0, poleColor: '', tier: k, flip: false })
      // (a tier with nothing in or above it takes it as is)
      if (k >= max(0, ...slots.map(s => s.tier + 1))) return put()
      for (let guard = 0; guard <= 2 * slots.length + 1 && left >= b.lo - 0.5 && left + w <= b.hi + 0.5; guard++) {
        const item = free.overlaps(left, left + w, k)
        const pole = free.poleThrough([left, left + w], k)?.pole ?? null
        if (!item && pole === null) return put()
        left = b.fromRight
          ? min(item ? item.left - b.gap : Infinity, pole !== null ? pole - POLE_CLEAR - 1 : Infinity) - w
          : max(item ? item.right + b.gap : -Infinity, pole !== null ? pole + POLE_CLEAR + 1 : -Infinity)
      }
    }
  })
  return slots.sort((p, q) => p.i - q.i).map(({ i: _, ...s }) => s)
}

/** What a tier has room for, among `slots` */
function stripFree(slots: readonly StripSlot[], gap: number) {
  return {
    /** (a) An item in tier `k` within `gap` of `left`–`right` */
    overlaps: (left: number, right: number, k: number) => slots.find(s => s.tier === k && left < s.right + gap && right > s.left - gap),
    /** (b) A pole from above tier `k` through `drawn` */
    poleThrough: ([d0, d1]: [number, number], k: number) =>
      slots.find(s => s.tier > k && s.pole !== null && s.pole >= d0 - POLE_CLEAR && s.pole <= d1 + POLE_CLEAR),
    /** (c) Whether a pole at `x` from tier `k` passes nothing drawn below it */
    clearBelow: (x: number, k: number) => slots.every(s => s.tier >= k || x < s.drawn[0] - POLE_CLEAR || x > s.drawn[1] + POLE_CLEAR),
  }
}

/** An item standing over its x (flipped or not): its box, what's drawn of it, and whether its pole misses its symbol
 *  (moved in from an end: a crossing) */
function stripBox(it: StripItem, flip: boolean, b: StripBounds) {
  const x = it.x!
  const w = it.width
  const g = it.pole
  // (unflipped, the pole `at` from the left; flipped, as far from the right)
  const left = max(b.lo, min(flip ? x + g.at - w : x - g.at, b.hi - w))
  const right = left + w
  const drawn: [number, number] = flip ? [left, right - g.drawn] : [left + g.drawn, right]
  const [s0, s1] = flip ? [right - g.end, right - g.drawn] : [left + g.drawn, left + g.end]
  return { left, right, drawn, miss: x < s0 - 0.5 || x > s1 + 0.5 }
}

/** The items with an x at the tiers and flips they had (`prior`; empty tiers closed up), if every one has them and
 *  they give a layout with (a); and its crossings, as the search counts them (each item whose pole misses its symbol,
 *  and each whose pole passes through an item below: (b) and (c)) */
function stripKept(placed: readonly { it: StripItem, i: number }[], prior: readonly ({ tier: number, flip: boolean } | undefined)[], b: StripBounds) {
  if (prior.some(p => p === undefined)) return null
  // (a tier left empty, by an item gone, closes up)
  const used = [...new Set(prior.map(p => p!.tier))].sort((p, q) => p - q)
  const slots = placed.map(({ it, i }, k): StripSlot & { i: number, miss: boolean } => {
    const { tier, flip } = prior[k]!
    return { i, ...stripBox(it, flip, b), pole: it.x!, poleTop: it.pole.top, poleColor: it.pole.color, tier: used.indexOf(tier), flip }
  })
  const through = (s: StripSlot, o: StripSlot) => o.pole! >= s.drawn[0] - POLE_CLEAR && o.pole! <= s.drawn[1] + POLE_CLEAR
  let crossings = 0
  for (const s of slots) {
    // (a)
    if (slots.some(o => o !== s && o.tier === s.tier && s.left < o.right + b.gap && s.right > o.left - b.gap)) return null
    if (s.miss) crossings++
    // ((b) and (c): its pole through an item below it)
    if (slots.some(o => o.tier < s.tier && through(o, s))) crossings++
  }
  return { slots: slots.map(({ miss: _, ...s }) => s), crossings }
}

/** The items with an x, flipped as `flips` says: unflipped right to left, then flipped left to right, each in the
 *  lowest tier with (a), (b) and (c), else (a crossing) with (a) and (b) */
function stripGreedy(placed: readonly { it: StripItem, i: number }[], flips: readonly boolean[], b: StripBounds) {
  const slots: (StripSlot & { i: number })[] = []
  const free = stripFree(slots, b.gap)
  let crossings = 0
  const order = placed.map((p, k) => ({ ...p, flip: flips[k] }))
    .sort((p, q) => Number(p.flip) - Number(q.flip) || (p.flip ? p.it.x! - q.it.x! : q.it.x! - p.it.x!) || p.i - q.i)
  for (const { it, i, flip } of order) {
    const x = it.x!
    // (moved in from an end, its pole may miss its symbol)
    const { left, right, drawn, miss } = stripBox(it, flip, b)
    if (miss) crossings++
    const ks = Array.from({ length: max(0, ...slots.map(s => s.tier + 1)) + 1 }, (_, k) => k)
    const fits = (k: number) => !free.overlaps(left, right, k) && !free.poleThrough(drawn, k)
    let tier = ks.find(k => fits(k) && free.clearBelow(x, k))
    if (tier === undefined) {
      crossings++
      tier = ks.find(fits)!
    }
    slots.push({ i, left, right, drawn, pole: x, poleTop: it.pole.top, poleColor: it.pole.color, tier, flip })
  }
  return { slots, crossings }
}

/**
 * A legend item's symbol, at item origin `(ox, oy)` (the row's left edge, vertical center).
 * plotly: legend/style.ts — line `M5,0h30` (width capped at 10), fill `M5,0h30v6h-30z` under it (both raised 2px
 * without markers, the fill 3px without a line too), marker at `(itemwidth + textgap) / 2` (size clamped to 2–16,
 * opacity at least 0.2), bar square `M6,6H-6V-6H6Z` (outline capped at 5). `barColor` overrides the bar fill (unified
 * hover uses the hovered bar's color).
 */
const NO_SYMBOL: Pick<LegendItemScene, 'fill' | 'line' | 'marker' | 'bar' | 'sample'> = { fill: null, line: null, marker: null, bar: null, sample: null }

/** plotly: legend/style.ts#stylePoints — the "Aa" sample's font size. */
const TEXT_SAMPLE_SIZE = 10

export function legendSymbol(t: LegendTraceInput, ox: number, oy: number, barColor?: string, iw = ITEM_WIDTH): Pick<LegendItemScene, 'fill' | 'line' | 'marker' | 'bar' | 'sample'> {
  const centerX = (iw + ITEM_GAP * 2) / 2
  const lw = min(t.lineWidth, MAX_LINE_WIDTH)
  const barLw = t.barLineWidth > 0 ? min(t.barLineWidth, MAX_MARKER_LINE_WIDTH) : 0
  const scatterFill = t.kind === 'scatter' ? t.fill : null
  const y0 = oy + (t.hasMarkers || !scatterFill ? 0 : t.hasLines ? -2 : -3)
  const side = barSide(iw)
  return {
    fill: scatterFill ? { x: ox + 5, y: y0, width: iw, height: 6, color: scatterFill } : null,
    line: t.kind === 'scatter' && t.hasLines
      ? { x1: ox + 5, x2: ox + 5 + iw, y: y0, color: t.lineColor, width: lw, dasharray: dashStyle(t.dash, lw) }
      : null,
    marker: t.kind === 'scatter' && t.hasMarkers
      ? { x: ox + centerX, y: oy, r: markerRadius(t, iw), symbol: t.markerSymbol, color: t.markerColor, opacity: max(t.markerOpacity, 0.2), lineColor: t.markerLineColor, lineWidth: min(t.markerLineWidth, MAX_MARKER_LINE_WIDTH) }
      : null,
    bar: t.kind === 'bar'
      ? { x: ox + centerX - side / 2, y: oy - side / 2, width: side, height: side, fill: barColor ?? t.barColor, pattern: t.barPattern && { ...t.barPattern, x: ox + centerX, y: oy }, stroke: barLw ? t.barLineColor : null, strokeWidth: barLw }
      : null,
    sample: t.kind === 'scatter' && t.textSample && !t.hasMarkers && !t.hasLines && !scatterFill ? textSample(t.textSample, ox + centerX, oy) : null,
  }
}

/** plotly's bar square (12px), narrowed to fit a narrower slot. */
const barSide = (iw: number) => min(BAR_SQUARE, iw)

/** plotly: the marker's size bounded to 2–16 (and here to the slot), halved. */
const markerRadius = (t: LegendTraceInput, iw: number) => max(min(max(t.markerSize, 2), MAX_MARKER_SIZE, iw) / 2, 1)

/** How far right of the item's origin its symbol is drawn: a line or fill's slot end, else a marker or bar square's
 *  right edge (its outline included). */
function symbolExtent(t: LegendTraceInput, iw: number): number {
  const slotEnd = 5 + iw
  const centerX = (iw + ITEM_GAP * 2) / 2
  if (t.kind === 'bar') return centerX + barSide(iw) / 2 + (t.barLineWidth > 0 ? min(t.barLineWidth, MAX_MARKER_LINE_WIDTH) / 2 : 0)
  if (t.hasLines || t.fill || !t.hasMarkers) return slotEnd
  return centerX + markerRadius(t, iw) + min(t.markerLineWidth, MAX_MARKER_LINE_WIDTH) / 2
}

function textSample({ position, color, family, shadow }: NonNullable<LegendTraceInput['textSample']>, x: number, y: number): LegendItemScene['sample'] {
  const { dx, dy, anchor } = pointTextOffset(position, TEXT_SAMPLE_SIZE, 0, 1)
  const s = textShadow(shadow, color)
  return { x: x + dx, y: y + dy, anchor, lines: ['Aa'], font: s ? { family, size: TEXT_SAMPLE_SIZE, color, shadow: s } : { family, size: TEXT_SAMPLE_SIZE, color } }
}

/** The `trace` of the legend's "Hide all" / "Show all" entry (`legend.showall`) */
export const SHOW_ALL_TRACE = -1

/** A shape's legend item's `trace` (`layout.shapes[i].showlegend`): below `SHOW_ALL_TRACE`, so never a trace's */
export const shapeItemTrace = (i: number) => -2 - i
/** The shape an item is (its index in `layout.shapes`), if it's a shape's */
export const itemShape = (trace: number): number | null => trace <= -2 ? -2 - trace : null

/** A shape's legend item (plotly's): a line shape's line, else a square in its fill, outlined in its line (plotly
 *  draws a path's as a hexagon) */
export function shapeLegendInput(s: ShapeLayout, i: number, dfltLineColor: string): LegendTraceInput | null {
  if (!s.showlegend || s.visible === false) return null
  const color = s.line?.color ?? dfltLineColor
  const width = s.line?.width ?? 2
  const own = { name: s.name ?? `shape ${i}`, visible: s.visible, showlegend: true, legendgroup: s.legendgroup, legendrank: s.legendrank, opacity: s.opacity } as Trace
  const input = legendInput(own, shapeItemTrace(i), (s.type ?? (s.path ? 'path' : 'rect')) === 'line'
    ? { kind: 'scatter', hasLines: true, lineColor: color, lineWidth: width, dash: s.line?.dash ?? 'solid' }
    : { kind: 'scatter', hasMarkers: true, markerColor: s.fillcolor ?? 'rgba(0,0,0,0)', markerSize: 12, markerLineColor: color, markerLineWidth: width, markerSymbol: 'square' })
  return input && { ...input, at: s.legendx === undefined || s.legendx === null ? null : { axis: s.xref ?? 'x', x: s.legendx } }
}

/** The legend items of `layout.shapes` */
export const shapeLegendInputs = (shapes: readonly ShapeLayout[] | undefined, dfltLineColor: string): LegendTraceInput[] =>
  (shapes ?? []).flatMap((s, i) => shapeLegendInput(s, i, dfltLineColor) ?? [])

/** "Show all" when every trace is hidden, else "Hide all": text, no symbol */
function showAllInput(allHidden: boolean): LegendTraceInput {
  return {
    index: SHOW_ALL_TRACE, name: allHidden ? 'Show all' : 'Hide all', visible: true, showlegend: true, legendgroup: '', legendrank: Infinity,
    opacity: 1, kind: 'scatter', hasLines: false, hasMarkers: false, lineColor: '', lineWidth: 0, dash: 'solid', markerColor: '', markerSize: 0,
    markerOpacity: 1, markerLineColor: '', markerLineWidth: 0, markerSymbol: 'circle', textSample: null, fill: null, fillsToNext: false,
    barColor: '', barPattern: null, barLineColor: '', barLineWidth: 0, at: null,
  }
}

/** The legend symbol/visibility inputs for a trace (plotly `supplyDefaults` subset). */
export function legendInput(
  t: Trace,
  index: number,
  r: {
    kind: 'scatter' | 'bar', hasLines?: boolean, hasMarkers?: boolean, lineColor?: string, lineWidth?: number, dash?: string,
    markerColor?: string, markerSize?: number, markerOpacity?: number, markerLineColor?: string, markerLineWidth?: number, markerSymbol?: MarkerSymbol,
    textSample?: LegendTraceInput['textSample'], fill?: string | null, fillsToNext?: boolean, color?: string | string[],
    pattern?: PatternLayout, barLineColor?: string, barLineWidth?: number,
  },
): LegendTraceInput | null {
  if (t.visible === false) return null
  const firstColor = (c: string | string[] | undefined) => (Array.isArray(c) ? c[0] : c) ?? ''
  return {
    index,
    name: traceName(t.name, index),
    visible: t.visible === 'legendonly' ? 'legendonly' : true,
    showlegend: t.showlegend ?? true,
    legendgroup: t.legendgroup ?? '',
    legendrank: t.legendrank ?? 1000,
    opacity: t.opacity ?? 1,
    kind: r.kind,
    hasLines: !!r.hasLines,
    hasMarkers: !!r.hasMarkers,
    lineColor: r.lineColor ?? '',
    lineWidth: r.lineWidth ?? 0,
    dash: r.dash ?? 'solid',
    markerColor: r.markerColor ?? '',
    markerSize: r.markerSize ?? 6,
    markerOpacity: r.markerOpacity ?? 1,
    markerLineColor: r.markerLineColor ?? '',
    markerLineWidth: r.markerLineWidth ?? 0,
    markerSymbol: r.markerSymbol ?? 'circle',
    textSample: r.textSample ?? null,
    fill: r.fill ?? null,
    fillsToNext: !!r.fillsToNext,
    barColor: firstColor(r.color),
    barPattern: patternScene(r.pattern, 0, r.color ?? '', { x: 0, y: 0 }, { legend: true }),
    barLineColor: r.barLineColor ?? '',
    barLineWidth: r.barLineWidth ?? 0,
    at: t.legendx === undefined || t.legendx === null ? null : { axis: (t as { xaxis?: XAxisId }).xaxis ?? 'x', x: t.legendx },
  }
}

