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
 *   constraint, bg rect), `expandMargin`, `setupTraceToggle` rect.
 * - `components/legend/style.ts`: symbol geometry (`M5,0h30` line, marker at `(itemwidth +
 *   textgap) / 2`, `M6,6H-6V-6H6Z` bar square) and width/size bounds.
 * - `components/legend/constants.ts` (`itemGap` 5), `attributes.ts` (`itemwidth` 30,
 *   `tracegroupgap` 10, `bordercolor`, `borderwidth`), `constants/alignment.ts` (`FROM_TL`/`FROM_BR`).
 * - `plots/plots.ts#autoMargin` + `#doAutoMargin`: push → margins (the l/r and t/b pair solve, 12px
 *   pad, `minreducedwidth/height` clamps, rounding) and `_doPlot`'s `marginPushers` /
 *   `marginPushersAgain` two-pass sequence.
 */
import { dashStyle } from './dash'
import type { Layout, LegendLayout, Trace } from './schema'

const { abs, ceil, max, min, round } = Math

/** Text measurement: `width` of `text` (one line) in `font`. (`height` is informational; plotly
 *  sizes legend rows from the font size, not measured height.) Hover labels also need the font's
 *  `ascent`/`descent` (an SVG text box spans baseline − ascent to baseline + descent per line);
 *  without them, `0.8·size` / `0.2·size`. */
export type MeasureText = (text: string, font: { family: string, size: number }) => { width: number, height: number, ascent?: number, descent?: number }

// plotly: components/legend/constants.ts, attributes.ts, style.ts
const ITEM_GAP = 5
const ITEM_WIDTH = 30
const TRACE_GROUP_GAP = 10
const TITLE_PAD = 2
const LINE_SPACING = 1.3
const MAX_LINE_WIDTH = 10
const MAX_MARKER_LINE_WIDTH = 5
// plotly: constants/alignment.ts
const FROM_TL = { left: 0, center: 0.5, right: 1, top: 0, middle: 0.5, bottom: 1 } as const
const FROM_BR = { left: 1, center: 0.5, right: 0, top: 1, middle: 0.5, bottom: 0 } as const
// plotly: plots/layout_attributes.ts (`minreducedwidth` / `minreducedheight`), plots.ts
const MIN_REDUCED = 64
const MIN_SPECIFIED = 2

export interface Margins { l: number, r: number, t: number, b: number }
/** plotly `_fullLayout._size`. */
export interface PlotSize extends Margins { w: number, h: number }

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
  barColor: string
  barLineColor: string
  barLineWidth: number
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
  line: { x1: number, x2: number, y: number, color: string, width: number, dasharray: string } | null
  marker: { x: number, y: number, r: number, color: string } | null
  bar: { x: number, y: number, width: number, height: number, fill: string, stroke: string | null, strokeWidth: number } | null
  /** Hover/click target (plotly's `legendtoggle` rect), absolute. */
  hit: { x: number, y: number, width: number, height: number }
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
}

type XAnchor = 'left' | 'center' | 'right'
type YAnchor = 'top' | 'middle' | 'bottom'

export interface ResolvedLegend {
  orientation: 'v' | 'h'
  x: number
  y: number
  xanchor: XAnchor
  yanchor: YAnchor
  grouped: boolean
  font: { family: string, size: number, color: string }
  bgcolor: string
  bordercolor: string
  borderwidth: number
  entrywidth: number | undefined
  entrywidthmode: 'pixels' | 'fraction'
  tracegroupgap: number
  /** Entries in draw order, grouped (plotly `legendData`). */
  groups: LegendTraceInput[][]
}

/** plotly: plots.ts `supplyDataDefaults` — unnamed traces are called `trace <index>`. */
export function traceName(name: string | undefined, index: number): string {
  return name ?? `trace ${index}`
}

/** Whether plotly draws a legend (defaults.ts#groupDefaults `showlegend` default). */
export function showsLegend(data: readonly Trace[], layout: Layout): boolean {
  if (layout.showlegend !== undefined) return layout.showlegend
  let count = 0
  let reallyHasATrace = false
  for (const t of data) {
    if (t.visible === false || t.showlegend === false) continue
    count++
    reallyHasATrace = true
    if (t.showlegend === true) count++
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
    if (t.kind === 'bar' && barmode === 'stack') reversedDflt = true
    if (t.legendgroup !== '') groupedDflt = true
  }
  return legend.traceorder ?? ([reversedDflt && 'reversed', groupedDflt && 'grouped'].filter(Boolean).join('+') || 'normal')
}

/**
 * plotly: get_legend_data.ts — entries grouped by legendgroup (when `grouped`), groups sorted by
 * their min `legendrank`, entries by `legendrank`, both reversed for `reversed`.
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
  if (reversed) groups.reverse()
  return groups.map(g => {
    const sorted = g.map((t, k) => ({ t, k })).sort((a, b) => (a.t.legendrank - b.t.legendrank) || (a.k - b.k)).map(({ t }) => t)
    return reversed ? sorted.reverse() : sorted
  })
}

/** plotly: defaults.ts#groupDefaults + get_legend_data.ts. */
export function resolveLegend(
  inputs: readonly LegendTraceInput[],
  legend: LegendLayout,
  opts: { font: { family: string, size: number, color: string }, paperBg: string, borderDefault: string, barmode: string },
): ResolvedLegend {
  const traceorder = legendTraceorder(inputs, legend, opts.barmode)
  const grouped = traceorder.includes('grouped')

  const orientation = legend.orientation ?? 'v'
  const isH = orientation === 'h'
  // paper-referenced defaults (xref/yref other than 'paper' are rejected by the schema)
  const x = legend.x ?? (isH ? 0 : 1.02)
  const y = legend.y ?? (isH ? -0.1 : 1)
  const xanchorIn = legend.xanchor ?? 'left'
  const yanchorIn = legend.yanchor ?? (isH ? 'top' : 'auto')
  const xanchor: XAnchor = isRightAnchor(xanchorIn, x) ? 'right' : isCenterAnchor(xanchorIn, x) ? 'center' : 'left'
  const yanchor: YAnchor = isBottomAnchor(yanchorIn, y) ? 'bottom' : isMiddleAnchor(yanchorIn, y) ? 'middle' : 'top'

  // get_legend_data.ts: one entry per `showlegend` trace
  const groups = legendGroups(inputs.filter(t => t.showlegend), traceorder)

  const font = {
    family: legend.font?.family ?? opts.font.family,
    size: legend.font?.size ?? opts.font.size,
    color: legend.font?.color ?? opts.font.color,
  }
  return {
    orientation,
    x,
    y,
    xanchor,
    yanchor,
    grouped,
    font,
    bgcolor: legend.bgcolor ?? opts.paperBg,
    bordercolor: legend.bordercolor ?? opts.borderDefault,
    borderwidth: legend.borderwidth ?? 0,
    entrywidth: legend.entrywidth,
    entrywidthmode: legend.entrywidthmode ?? 'pixels',
    tracegroupgap: legend.tracegroupgap ?? TRACE_GROUP_GAP,
    groups,
  }
}

function splitLines(text: string): string[] {
  return text.split(/<br\s*\/?>/i)
}

/** Legend `o` for `autoMargin` (paper-referenced x and y). */
export interface MarginPush { x: number, y: number, l: number, r: number, t: number, b: number }

export interface LegendLayoutResult {
  scene: LegendScene
  push: MarginPush
}

/**
 * Lay the legend out against plot size `gs` (plotly draws it with the margins current at draw time;
 * see `layoutWithLegend`). Throws via `report` when the legend would need a scrollbar.
 */
export function layoutLegend(
  L: ResolvedLegend,
  gs: PlotSize,
  size: { width: number, height: number },
  autoexpand: boolean,
  measure: MeasureText,
  report: (attr: string, detail?: string) => void,
): LegendLayoutResult {
  const isVertical = L.orientation !== 'h'
  const isFraction = L.entrywidthmode === 'fraction'
  const bw = L.borderwidth
  const bw2 = 2 * bw
  const itemGap = ITEM_GAP
  const symTextGap = itemGap * 2
  const textGap = ITEM_WIDTH + symTextGap
  const endPad = 2 * (bw + itemGap)
  const fs = L.font.size
  const lineHeight = fs * LINE_SPACING

  // computeTextDimensions
  const rows = L.groups.map(g => g.map(t => {
    const lines = splitLines(t.name)
    const width = max(0, ...lines.map(l => measure(l, L.font).width))
    return { t, lines, width, height: max(lineHeight * lines.length, 16) + 3 }
  }))
  type Row = typeof rows[number][number]
  const traceWidth = (r: Row) => {
    const entry = L.entrywidth
    if (isFraction) return legendMaxWidth * (entry ?? 0)
    return textGap + (entry || r.width)
  }

  const isBelow = L.y < 0 || (L.y === 0 && L.yanchor === 'top')
  const isAbove = L.y > 1 || (L.y === 1 && L.yanchor === 'bottom')
  const useFullLayoutHeight = isBelow || isAbove || !isVertical
  const maxHeight = max((useFullLayoutHeight ? 0.5 : 1) * (useFullLayoutHeight ? size.height : gs.h), 30)

  const isLeftOf = L.x < 0 || (L.x === 0 && L.xanchor === 'right')
  const isRightOf = L.x > 1 || (L.x === 1 && L.xanchor === 'left')
  const hw = size.width / 2
  const legendMaxWidth = max(
    isLeftOf ? ((isBelow || isAbove) && L.xanchor === 'left' ? gs.l + gs.w : hw)
      : isRightOf ? ((isBelow || isAbove) && L.xanchor === 'right' ? gs.r + gs.w : hw)
        : gs.w,
    2 * textGap,
  )

  // Item translates, relative to the legend origin (group translate folded in)
  const pos = new Map<Row, [number, number]>()
  let width = 0
  let height = 0
  let toggleRectWidth = 0
  const groupWidths = new Map<string, number>()
  if (isVertical) {
    rows.forEach((g, gi) => {
      const gy = L.grouped ? gi * L.tracegroupgap : 0
      for (const r of g) {
        pos.set(r, [bw, gy + bw + height + r.height / 2 + itemGap])
        height += r.height
        width = max(width, r.width)
      }
    })
    toggleRectWidth = textGap + width
    width += itemGap + textGap + bw2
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
  if (height > maxHeight) report('layout.legend', `legend needs scrolling (height ${height}px > max ${round(maxHeight)}px)`)
  const effHeight = min(height, maxHeight)

  // drawOne: anchoring (paper x/y), optional autoexpand constraint
  let lx = gs.l + gs.w * L.x - FROM_TL[L.xanchor] * width
  let ly = gs.t + gs.h * (1 - L.y) - FROM_TL[L.yanchor] * effHeight
  if (autoexpand) {
    lx = min(max(lx, 0), size.width - width)
    ly = min(max(ly, 0), size.height - effHeight)
  }

  // setupTraceToggle / computeLegendDimensions toggle rects
  const items: LegendItemScene[] = []
  for (const g of rows) {
    for (const r of g) {
      const [px, py] = pos.get(r)!
      const ox = lx + px
      const oy = ly + py
      const t = r.t
      let hitW = toggleRectWidth || (L.grouped && t.legendgroup !== '' && groupWidths.has(t.legendgroup) ? groupWidths.get(t.legendgroup)! : traceWidth(r))
      if (!isVertical && !isFraction) hitW += itemGap
      items.push({
        trace: t.index,
        name: t.name,
        x: ox,
        y: oy,
        height: r.height,
        opacity: t.visible === 'legendonly' ? 0.5 : 1,
        symbolOpacity: t.opacity,
        text: { x: ox + textGap, y: oy - lineHeight * ((r.lines.length - 1) / 2 - 0.3), lines: r.lines },
        ...legendSymbol(t, ox, oy),
        hit: { x: ox, y: oy - r.height / 2, width: hitW, height: r.height },
      })
    }
  }

  const scene: LegendScene = {
    x: lx,
    y: ly,
    width,
    height: effHeight,
    bg: { x: lx + bw / 2, y: ly + bw / 2, width: width - bw, height: effHeight - bw, fill: L.bgcolor, stroke: L.bordercolor, strokeWidth: bw },
    font: L.font,
    items,
  }
  // expandMargin (paper x and y)
  const push: MarginPush = {
    x: L.x,
    y: L.y,
    l: width * FROM_TL[L.xanchor],
    r: width * FROM_BR[L.xanchor],
    b: effHeight * FROM_BR[L.yanchor],
    t: effHeight * FROM_TL[L.yanchor],
  }
  return { scene, push }
}

/**
 * A legend item's symbol, at item origin `(ox, oy)` (the row's left edge, vertical center).
 * plotly: legend/style.ts — line `M5,0h30` (width capped at 10), marker at `(itemwidth + textgap) / 2`
 * (size clamped to 2–16), bar square `M6,6H-6V-6H6Z` (outline capped at 5). `barColor` overrides
 * the bar fill (unified hover uses the hovered bar's color).
 */
export function legendSymbol(t: LegendTraceInput, ox: number, oy: number, barColor?: string): Pick<LegendItemScene, 'line' | 'marker' | 'bar'> {
  const centerX = (ITEM_WIDTH + ITEM_GAP * 2) / 2
  const lw = min(t.lineWidth, MAX_LINE_WIDTH)
  const barLw = t.barLineWidth > 0 ? min(t.barLineWidth, MAX_MARKER_LINE_WIDTH) : 0
  return {
    line: t.kind === 'scatter' && t.hasLines
      ? { x1: ox + 5, x2: ox + 5 + ITEM_WIDTH, y: oy, color: t.lineColor, width: lw, dasharray: dashStyle(t.dash, lw) }
      : null,
    marker: t.kind === 'scatter' && t.hasMarkers
      ? { x: ox + centerX, y: oy, r: max(min(max(t.markerSize, 2), 16) / 2, 1), color: t.markerColor }
      : null,
    bar: t.kind === 'bar'
      ? { x: ox + centerX - 6, y: oy - 6, width: 12, height: 12, fill: barColor ?? t.barColor, stroke: barLw ? t.barLineColor : null, strokeWidth: barLw }
      : null,
  }
}

/** plotly: plots.ts#initMargins — the margins as requested, rounded. */
export function baseSize(margin: Margins, size: { width: number, height: number }): PlotSize {
  const l = round(margin.l), r = round(margin.r), t = round(margin.t), b = round(margin.b)
  return { l, r, t, b, w: round(size.width) - l - r, h: round(size.height) - t - b }
}

/** plotly: plots.ts#autoMargin (one pusher) + #doAutoMargin (`reservedMargin` is empty for a
 *  paper-referenced legend). */
export function autoMargins(margin: Margins, size: { width: number, height: number }, push: MarginPush | null): PlotSize {
  const { width, height } = size
  const constrain = (v: number, lo: number, hi: number) => min(max(v, lo), hi)
  const maxSpaceW = max(0, width - constrain(width - margin.l - margin.r, MIN_SPECIFIED, MIN_REDUCED))
  const maxSpaceH = max(0, height - constrain(height - margin.t - margin.b, MIN_SPECIFIED, MIN_REDUCED))
  type Side = { val: number, size: number }
  const pushes: { l: Side, r: Side, t: Side, b: Side }[] = [{
    l: { val: 0, size: margin.l },
    r: { val: 1, size: margin.r },
    t: { val: 1, size: margin.t },
    b: { val: 0, size: margin.b },
  }]
  if (push) {
    const pad = min(12, margin.l, margin.r, margin.t, margin.b)
    let { l, r, t, b } = push
    if (maxSpaceW) {
      const rW = (l + r) / maxSpaceW
      if (rW > 1) { l /= rW; r /= rW }
    }
    if (maxSpaceH) {
      const rH = (t + b) / maxSpaceH
      if (rH > 1) { t /= rH; b /= rH }
    }
    pushes.push({
      l: { val: push.x, size: l + pad },
      r: { val: push.x, size: r + pad },
      b: { val: push.y, size: b + pad },
      t: { val: push.y, size: t + pad },
    })
  }
  let { l: ml, r: mr, t: mt, b: mb } = margin
  for (const p1 of pushes) {
    const { val: fl, size: pl } = p1.l
    const { val: fb, size: pb } = p1.b
    for (const p2 of pushes) {
      const { val: fr, size: pr } = p2.r
      if (fr > fl) {
        const newL = (pl * fr + (pr - width) * fl) / (fr - fl)
        const newR = (pr * (1 - fl) + (pl - width) * (1 - fr)) / (fr - fl)
        if (newL + newR > ml + mr) { ml = newL; mr = newR }
      }
      const { val: ft, size: pt } = p2.t
      if (ft > fb) {
        const newB = (pb * ft + (pt - height) * fb) / (ft - fb)
        const newT = (pt * (1 - fb) + (pb - height) * (1 - ft)) / (ft - fb)
        if (newB + newT > mb + mt) { mb = newB; mt = newT }
      }
    }
  }
  if (maxSpaceW) {
    const rW = (ml + mr) / maxSpaceW
    if (rW > 1) { ml /= rW; mr /= rW }
  }
  if (maxSpaceH) {
    const rH = (mb + mt) / maxSpaceH
    if (rH > 1) { mb /= rH; mt /= rH }
  }
  const l = round(ml), r = round(mr), t = round(mt), b = round(mb)
  return { l, r, t, b, w: round(width) - l - r, h: round(height) - t - b }
}

/** plotly: plots.ts#didMarginChange (1px tolerance). */
function didMarginChange(a: PlotSize, b: PlotSize): boolean {
  return (['l', 'r', 't', 'b', 'w', 'h'] as const).some(k => abs(b[k] - a[k]) > 1)
}

/**
 * Margins + legend, following `_doPlot`: the legend is drawn against the current margins and pushes;
 * `doAutoMargin` applies the push; if that moved the margins by >1px, `marginPushersAgain` redraws
 * the legend against the new margins and pushes again. The plot area is the last `doAutoMargin`'s
 * result; the legend keeps the position of its last draw.
 */
export function layoutWithLegend(
  L: ResolvedLegend | null,
  margin: Margins & { autoexpand: boolean },
  size: { width: number, height: number },
  measure: MeasureText,
  report: (attr: string, detail?: string) => void,
): { gs: PlotSize, legend: LegendScene | null } {
  const gs0 = baseSize(margin, size)
  if (!L || !L.groups.length) return { gs: gs0, legend: null }
  const push = (r: LegendLayoutResult) => autoMargins(margin, size, margin.autoexpand ? r.push : null)
  const r0 = layoutLegend(L, gs0, size, margin.autoexpand, measure, report)
  const gs1 = push(r0)
  if (!didMarginChange(gs0, gs1)) return { gs: gs1, legend: r0.scene }
  const r1 = layoutLegend(L, gs1, size, margin.autoexpand, measure, report)
  return { gs: push(r1), legend: r1.scene }
}

/** The legend symbol/visibility inputs for a trace (plotly `supplyDefaults` subset). */
export function legendInput(
  t: Trace,
  index: number,
  r: { kind: 'scatter' | 'bar', hasLines?: boolean, hasMarkers?: boolean, lineColor?: string, lineWidth?: number, dash?: string, markerColor?: string, markerSize?: number, color?: string | string[], barLineColor?: string, barLineWidth?: number },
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
    barColor: firstColor(r.color),
    barLineColor: r.barLineColor ?? '',
    barLineWidth: r.barLineWidth ?? 0,
  }
}

