/**
 * Hover label text and geometry (pure): a `HoverResult` → positioned boxes, texts and spike lines,
 * in absolute SVG pixels. Text widths come from the injected `measureText` (plus the font's
 * ascent/descent: plotly measures hover text with `getBoundingClientRect`, which spans
 * `baseline − ascent … baseline + descent` per line).
 *
 * Provenance (tripwire rule; paths in the `runsascoded/plotly.js` fork's `src/`):
 * - `components/fx/hover.ts#getHoverLabelText`: common-label elision, `(x, y)` pairs, text lines,
 *   name truncation (`plainText` + `namelength`), `hovertemplate` + `<extra>` extraction.
 * - `components/fx/hover.ts#createHoverText`: unified box = the legend drawn as a hover (a mock
 *   legend: title = the common x/y label, font/bg/border from `hoverlabel`, `borderwidth` 1,
 *   `tracegroupgap` 7, the main legend's `traceorder`, entries sorted by trace index), its
 *   placement (`pointWon`, right/left/top/bottom flips, paper clamping); per-point labels (colors via
 *   `Color.combine`/`contrast`, name box, `anchor` start/end/middle flips, `txTotalWidth`); the `x`
 *   common axis label (arrow path, `tooltipMidX` clamping).
 * - `components/legend/draw.ts#computeTextDimensions` / `#computeLegendDimensions` (vertical,
 *   grouped, with a top title) and `legend/style.ts` (symbols, via `legend.ts#legendSymbol`), as the
 *   unified box uses them.
 * - `components/fx/hover.ts#hoverAvoidOverlaps` (verbatim group/push/constrain loop, axis-label
 *   avoidance), `#getHoverLabelOffsets`, `#getTextShiftX`, `#alignHoverText` (paths, text and name
 *   positions, `hoverlabel.align`).
 * - `components/fx/hover.ts#createSpikelines`, `plots/cartesian/axes.ts#getPxPosition`,
 *   `components/color/index.ts` (`combine`, `contrast`, `addOpacity`), tinycolor2 `readability`.
 * - constants: `components/fx/constants.ts` (`HOVERARROWSIZE` 6, `HOVERTEXTPAD` 3, font 13px Arial),
 *   `components/legend/constants.ts` (`itemGap` 5, `titlePad` 2), `constants/alignment.ts`
 *   (`LINE_SPACING` 1.3).
 */
import { legendGroups, legendSymbol, type LegendItemScene, type MeasureText } from './legend'
import { BACKGROUND, DEFAULT_LINE, addOpacity, combine, contrast, opacity, parseColor, rgbOf, toRgbString } from '../core/color'
import { LINE_SPACING, plainText, splitLines, templateString, textBox, type TextBox } from './text'
import { dashStyle } from './dash'
import { axisById, eventPoint, xAxisOf, yAxisOf, type HoverAxis, type HoverModel, type HoverPoint, type HoverResult, type SpikePoint } from './hover'

const { abs, ceil, max, min, round } = Math

// plotly: components/fx/constants.ts
const HOVERARROWSIZE = 6
const HOVERTEXTPAD = 3
const HOVERFONTSIZE = 13
const HOVERFONT = 'Arial, sans-serif'
// plotly: constants/alignment.ts, components/legend/constants.ts, legend/attributes.ts
const ITEM_GAP = 5
const TITLE_PAD = 2
const ITEM_WIDTH = 30
// plotly: fx/hover.ts `createHoverText` mock legend
const UNIFIED_BORDER = 1
const UNIFIED_GROUP_GAP = 7

export interface HoverFont {
  family: string
  size: number
  color: string
  /** CSS `text-shadow` (scatter labels' `textfont.shadow`). */
  shadow?: string
}

export interface HoverText {
  /** `<text>` x/y (first line's baseline), relative to the containing group. */
  x: number
  y: number
  anchor: 'start' | 'middle' | 'end'
  lines: string[]
  font: HoverFont
}

/** A per-point label (plotly `g.hovertext`). Coordinates relative to `(x, y)`. */
export interface PointLabel {
  trace: number
  index: number | null
  /** Group translate (absolute): the label's data anchor. */
  x: number
  y: number
  path: string
  fill: string
  stroke: string
  nums: HoverText
  name: HoverText | null
  nameRect: { x: number, y: number, width: number, height: number, fill: string } | null
}

/** One label beside a box, not tied to a trace (annotation `hovertext`). */
export type LoneLabel = Pick<PointLabel, 'x' | 'y' | 'path' | 'fill' | 'stroke'> & { text: HoverText }

/** The `x` mode's common axis label (plotly `g.axistext`). Coordinates relative to `(x, y)`. */
export interface CommonLabel {
  x: number
  y: number
  path: string
  fill: string
  stroke: string
  text: HoverText
}

/** Unified hover box (plotly's `g.legend` in the hover layer). Coordinates relative to `(x, y)`. */
export interface UnifiedBox {
  x: number
  y: number
  bg: { x: number, y: number, width: number, height: number, fill: string, stroke: string, strokeWidth: number }
  title: HoverText | null
  items: {
    trace: number
    /** Item origin (row's left edge, vertical center), relative. */
    x: number
    y: number
    text: HoverText
    symbol: Pick<LegendItemScene, 'fill' | 'line' | 'marker' | 'bar' | 'sample'>
    symbolOpacity: number
  }[]
}

export type SpikeMark =
  | { kind: 'line', x1: number, y1: number, x2: number, y2: number, stroke: string, width: number, dasharray: string | null }
  | { kind: 'circle', cx: number, cy: number, r: number, fill: string }

export interface HoverScene {
  unified: UnifiedBox | null
  labels: PointLabel[]
  common: CommonLabel | null
  /** In plotly's DOM order (inserted as first children: last-drawn first). */
  spikes: SpikeMark[]
}

// ---------------------------------------------------------------------------
// Colors (plotly: components/color/index.ts, tinycolor2)

/** `Color.combine` on strings: opaque `front` as-is (normalized), else over `back`. */
function combineStr(front: string, back: string): string {
  return toRgbString(combine(rgbOf(front), parseColor(back) ?? undefined))
}

/** tinycolor2 `readability` (WCAG contrast ratio). */
function readability(c1: string, c2: string): number {
  const lum = (c: string) => {
    const { r, g, b } = rgbOf(c)
    const ch = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)
  }
  const l1 = lum(c1)
  const l2 = lum(c2)
  return (max(l1, l2) + 0.05) / (min(l1, l2) + 0.05)
}

// ---------------------------------------------------------------------------
// Text

const EXTRA_STRING_REGEX = /<extra>([\s\S]*)<\/extra>/

/**
 * plotly: fx/hover.ts#getHoverLabelText. `removeIfEmpty` is plotly's `g` argument (per-point
 * labels): an empty text and name drop the label.
 */
export function labelTexts(d: HoverPoint, showCommonLabel: boolean, mode: string, t0: string | undefined, removeIfEmpty: boolean): { text: string, name: string, removed: boolean } {
  let name = ''
  let text = ''
  if (d.name) name = plainText(d.name, d.nameLength)
  const h0 = mode.charAt(0) as 'x' | 'y'
  const h1 = h0 === 'x' ? 'y' : 'x'
  const label = (l: 'x' | 'y') => l === 'x' ? d.xLabel : d.yLabel
  if (d.zLabel !== undefined) {
    if (d.xLabel !== undefined) text += 'x: ' + d.xLabel + '<br>'
    if (d.yLabel !== undefined) text += 'y: ' + d.yLabel + '<br>'
    text += (text ? 'z: ' : '') + d.zLabel
  } else if (showCommonLabel && label(h0) === t0) text = label(h1) || ''
  else if (d.xLabel === undefined) text = d.yLabel !== undefined ? d.yLabel : ''
  else if (d.yLabel === undefined) text = d.xLabel
  else text = '(' + d.xLabel + ', ' + d.yLabel + ')'
  if (d.text !== undefined && d.text !== '') text += (text ? '<br>' : '') + d.text
  let removed = false
  if (removeIfEmpty && text === '' && !d.hovertemplate) {
    if (name === '') removed = true
    text = name
  }
  if (d.hovertemplate) {
    const labels: Record<string, unknown> = { xLabel: d.xLabel, yLabel: d.yLabel, zLabel: d.zLabel, xVal: d.xVal, yVal: d.yVal, text: d.text, name: d.name }
    if (label(h0) !== t0) {
      labels[h0 + 'other'] = h0 === 'x' ? d.xVal : d.yVal
      labels[h0 + 'otherLabel'] = label(h0)
    }
    const ev = eventPoint(d) as unknown as Record<string, unknown>
    text = templateString(d.hovertemplate, ev, labels)
    text = text.replace(EXTRA_STRING_REGEX, (_, extra: string) => {
      name = plainText(extra, d.nameLength)
      return ''
    })
  }
  return { text, name, removed }
}

// ---------------------------------------------------------------------------
// Layout

const isUnified = (mode: string) => mode === 'x unified' || mode === 'y unified'

function mean(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length
}

/** plotly: axes.ts#getPxPosition — the plot area's edge on the axis's side. */
function pxPosition(ax: HoverAxis, counter: HoverAxis): number {
  return ax.side === 'left' ? counter.offset : counter.offset + counter.length
}

/** Resolve a hover label's font (point fields, else defaults). */
function pointFont(d: HoverPoint, color: string): HoverFont {
  return { family: d.fontFamily || HOVERFONT, size: d.fontSize || HOVERFONTSIZE, color: d.fontColor || color }
}

export interface HoverLabelOpts {
  /** Top of the `'x unified'` box (not in plotly, which places it by the points). */
  unifiedHoverY?: number
}

/**
 * Hover label layout for `result`. `measure` supplies text widths and font metrics (see
 * `measure.ts`).
 */
export function hoverLabels(result: HoverResult, model: HoverModel, measure: MeasureText, opts: HoverLabelOpts = {}): HoverScene {
  const spikes = layoutSpikes(result, model)
  const hoverData = result.points
  if (!hoverData.length) return { unified: null, labels: [], common: null, spikes }
  const mode = result.mode
  const c0 = hoverData[0]
  const axLetter = mode.charAt(0) as 'x' | 'y'
  const t0 = axLetter === 'x' ? c0.xLabel : c0.yLabel
  if (isUnified(mode)) {
    const unified = layoutUnified(result, model, measure, t0)
    const y = axLetter === 'x' ? opts.unifiedHoverY : undefined
    return { unified: unified && y !== undefined ? { ...unified, y } : unified, labels: [], common: null, spikes }
  }
  const { labels, common } = layoutPointLabels(result, model, measure, t0)
  return { unified: null, labels, common, spikes }
}

function layoutUnified(result: HoverResult, model: HoverModel, measure: MeasureText, t0: string | undefined): UnifiedBox | null {
  const mode = result.mode
  const axLetter = mode.charAt(0)
  const grouped = result.points.filter(d => d.hoverinfo !== 'none')
  if (!grouped.length) return null
  // plotly `createHoverText`: the first point's axes
  const [xa, ya] = [xAxisOf(model, result.points[0].trace), yAxisOf(model, result.points[0].trace)]
  const hl = model.hoverlabel
  const font: HoverFont = { family: hl.font.family!, size: hl.font.size!, color: hl.font.color! }
  const bw = UNIFIED_BORDER

  // `hoverplacement: 'title'` traces' text goes on the title line, not in rows (pltly's); the box still sits by
  // all the points, as plotly places it with them in rows
  const onTitle = (pt: HoverPoint) => pt.trace.input.hoverplacement === 'title'

  // entries: "name : text", sorted by trace index, then the legend's order
  const entries = grouped.filter(pt => !onTitle(pt)).map(pt => {
    const { text, name } = labelTexts(pt, true, mode, t0, false)
    return { pt, text: name !== '' ? name + ' : ' + text : text, legendgroup: pt.trace.legend.legendgroup, legendrank: pt.trace.legend.legendrank }
  }).sort((a, b) => a.pt.trace.index - b.pt.trace.index)
  const groups = legendGroups(entries, model.legendTraceorder)
  const isGrouped = model.legendTraceorder.includes('grouped')

  // legend/draw.ts: title (side 'top') and item text dimensions. plotly fx/hover.ts#createHoverText (≥3.1): the
  // hovered axis' `unifiedhovertitle` template, over the first point's raw value, replaces the label
  const c0 = result.points[0]
  const template = (axLetter === 'x' ? xa : yAxisOf(model, c0.trace)).unifiedHoverTitle
  const lineHeight = font.size * LINE_SPACING
  // `layout.groupmeans` (pltly): the position's mean, from its first bar that has one
  const groupmean = grouped.map(pt => pt.trace.kind === 'bar' && pt.index !== null ? pt.trace.groupmean?.flat[pt.index] : undefined).find(v => v !== undefined)
  const meanData = groupmean === undefined ? {} : { groupmean }
  const label = template ? templateString(template, { ...axLetter === 'x' ? { x: c0.xVal } : { y: c0.yVal }, ...meanData }, {}) : t0 ?? ''
  const meanText = model.groupMeanHovertemplate !== undefined && groupmean !== undefined ? templateString(model.groupMeanHovertemplate, { x: c0.xVal, y: c0.yVal, groupmean }, {}) : ''
  const extras = grouped.filter(onTitle).sort((a, b) => a.trace.index - b.trace.index).map(pt => labelTexts(pt, true, mode, t0, false).text)
  const titleText = [label, meanText, ...extras].filter(t => t !== '').join(' · ')
  const titleLines = titleText ? splitLines(titleText) : []
  const titleWidth = titleText ? textBox(titleText, font, measure).width : 0
  const titleHeight = lineHeight * titleLines.length
  const textGap = ITEM_WIDTH + 2 * ITEM_GAP
  let width = 0
  let height = 0
  const items: UnifiedBox['items'] = []
  groups.forEach((g, gi) => {
    const gy = isGrouped ? gi * UNIFIED_GROUP_GAP : 0
    for (const e of g) {
      const box = textBox(e.text, font, measure)
      const h = max(lineHeight * box.lines.length, 16) + 3
      const x = bw
      const y = gy + bw + titleHeight + height + h / 2 + ITEM_GAP
      height += h
      width = max(width, box.width)
      const t = e.pt.trace
      const own = Array.isArray(e.pt.color) ? pointColor(e.pt.color, e.pt.index) : undefined
      const barColor = t.kind === 'bar' ? own : undefined
      // (a scatter line's segment: its color, on the markers too where they take the line's)
      const legend = t.kind === 'scatter' && own && t.legend.kind === 'scatter'
        ? { ...t.legend, lineColor: own, ...t.legend.markerColor === t.legend.lineColor && { markerColor: own } }
        : t.legend
      items.push({
        trace: t.index,
        x,
        y,
        text: { x: textGap, y: -lineHeight * ((box.lines.length - 1) / 2 - 0.3), anchor: 'start', lines: box.lines, font },
        symbol: legendSymbol(legend, 0, 0, barColor),
        symbolOpacity: t.legend.opacity,
      })
    }
  })
  width += ITEM_GAP + textGap + 2 * bw
  height += 2 * (bw + ITEM_GAP)
  if (isGrouped) height += (groups.length - 1) * UNIFIED_GROUP_GAP
  width = ceil(max(width, titleWidth + 2 * (bw + TITLE_PAD)))
  height = ceil(max(height + titleHeight, titleHeight + 2 * (bw + ITEM_GAP)))

  // fx/hover.ts: position. `getBoundingClientRect(g.legend)` is the bg rect's box (no stroke).
  const tWidth = width - bw + 2 * HOVERTEXTPAD
  const tHeight = height - bw + 2 * HOVERTEXTPAD
  const win = grouped[0]
  const avgX = (win.x0 + win.x1) / 2
  const avgY = (win.y0 + win.y1) / 2
  const pointWon = win.trace.kind !== 'bar'
  let lyBottom: number, lyTop: number, lxRight: number, lxLeft: number
  if (axLetter === 'y') {
    if (pointWon) {
      lyTop = avgY - HOVERTEXTPAD
      lyBottom = avgY + HOVERTEXTPAD
    } else {
      lyTop = min(...grouped.map(c => min(c.y0, c.y1)))
      lyBottom = max(...grouped.map(c => max(c.y0, c.y1)))
    }
  } else {
    lyTop = lyBottom = mean(grouped.map(c => (c.y0 + c.y1) / 2)) - tHeight / 2
  }
  if (axLetter === 'x') {
    if (pointWon) {
      lxRight = avgX + HOVERTEXTPAD
      lxLeft = avgX - HOVERTEXTPAD
    } else {
      lxRight = max(...grouped.map(c => max(c.x0, c.x1)))
      lxLeft = min(...grouped.map(c => min(c.x0, c.x1)))
    }
  } else {
    lxRight = lxLeft = mean(grouped.map(c => (c.x0 + c.x1) / 2)) - tWidth / 2
  }
  const xOffset = xa.offset
  const yOffset = ya.offset
  lyBottom += yOffset
  lxRight += xOffset
  lxLeft += xOffset - tWidth
  lyTop += yOffset - tHeight
  const outerWidth = model.width
  const outerHeight = model.height
  let lx: number
  if (lxRight + tWidth < outerWidth && lxRight >= 0) lx = lxRight
  else if (lxLeft + tWidth < outerWidth && lxLeft >= 0) lx = lxLeft
  else if (xOffset + tWidth < outerWidth) lx = xOffset
  else lx = lxRight - avgX < avgX - lxLeft + tWidth ? outerWidth - tWidth : 0
  lx += HOVERTEXTPAD
  let ly: number
  if (lyBottom + tHeight < outerHeight && lyBottom >= 0) ly = lyBottom
  else if (lyTop + tHeight < outerHeight && lyTop >= 0) ly = lyTop
  else if (yOffset + tHeight < outerHeight) ly = yOffset
  else ly = lyBottom - avgY < avgY - lyTop + tHeight ? outerHeight - tHeight : 0
  ly += HOVERTEXTPAD

  return {
    x: lx - 1,
    y: ly - 1,
    bg: { x: bw / 2, y: bw / 2, width: width - bw, height: height - bw, fill: hl.bgcolor!, stroke: hl.bordercolor!, strokeWidth: bw },
    title: titleText ? { x: bw + TITLE_PAD, y: bw + lineHeight, anchor: 'start', lines: titleLines, font } : null,
    items,
  }
}

type Anchor = 'start' | 'middle' | 'end'

/** plotly: createHoverText — a label goes right of its target (`dx` wide, centered on `x`) if it fits
 *  there, else left of it, else centered and kept within the width. */
function anchorLabel(x: number, dx: number, labelWidth: number, outerWidth: number): { anchor: Anchor, x: number } {
  const startOK = x + dx / 2 + labelWidth <= outerWidth
  const endOK = x - dx / 2 - labelWidth >= 0
  if (startOK) return { anchor: 'start', x: x + dx / 2 }
  if (endOK) return { anchor: 'end', x: x - dx / 2 }
  const half = labelWidth / 2
  const overflowR = x + half - outerWidth
  const overflowL = x - half
  return { anchor: 'middle', x: x - max(overflowR, 0) - min(overflowL, 0) }
}

/** plotly: alignHoverText — the label's outline: a box, pointing at `(0, 0)` unless centered.
 *  `nameWidth`: the secondary label's, beside it. */
function labelPath(anchor: Anchor, bx: number, by: number, offsetY: number, nameWidth: number): string {
  if (anchor === 'middle') return 'M-' + (bx / 2 + nameWidth / 2) + ',' + (offsetY - by / 2) + 'h' + bx + 'v' + by + 'h-' + bx + 'Z'
  const sign = anchor === 'end' ? -1 : 1
  return 'M0,0L' + sign * HOVERARROWSIZE + ',' + (HOVERARROWSIZE + offsetY) +
    'v' + (by / 2 - HOVERARROWSIZE) + 'h' + (sign * bx) + 'v-' + by +
    'H' + sign * HOVERARROWSIZE + 'V' + (offsetY - HOVERARROWSIZE) + 'Z'
}

/** plotly: fx/hover.ts#loneHover — a label for the box from `x0` to `x1`, centered on `y`. */
export function loneLabel(
  { x0, x1, y, text, fill, stroke, font }: { x0: number, x1: number, y: number, text: string, fill: string, stroke: string, font?: Partial<HoverFont> },
  outerWidth: number,
  measure: MeasureText,
): LoneLabel {
  const f: HoverFont = { family: font?.family || HOVERFONT, size: font?.size || HOVERFONTSIZE, color: font?.color || stroke }
  const box = textBox(text, f, measure)
  const { anchor, x } = anchorLabel((x0 + x1) / 2, abs(x1 - x0), box.width + HOVERARROWSIZE + HOVERTEXTPAD, outerWidth)
  const by = box.height + 2 * HOVERTEXTPAD
  return {
    x,
    y,
    path: labelPath(anchor, box.width + 2 * HOVERTEXTPAD, by, 0, 0),
    fill: combineStr(opacity(fill) ? fill : DEFAULT_LINE, BACKGROUND),
    stroke,
    text: {
      x: { start: 1, middle: 0, end: -1 }[anchor] * (HOVERARROWSIZE + HOVERTEXTPAD),
      y: box.ascent - by / 2 + HOVERTEXTPAD,
      anchor,
      lines: box.lines,
      font: f,
    },
  }
}

interface LabelState {
  d: HoverPoint
  removed: boolean
  htx: number
  hty: number
  anchor: Anchor
  bx: number
  by: number
  ty0: number
  txwidth: number
  tx2width: number
  offset: number
  del: boolean
  pos: number
  crossPos: number
  numsBox: TextBox
  nameBox: TextBox | null
  fill: string
  stroke: string
  numsFont: HoverFont
  nameFont: HoverFont
  nameBg: string
}

function layoutPointLabels(result: HoverResult, model: HoverModel, measure: MeasureText, t0: string | undefined): { labels: PointLabel[], common: CommonLabel | null } {
  const mode = result.mode
  const hoverData = result.points
  const c0 = hoverData[0]
  // plotly `createHoverText`: the first point's axes (each label is at its own point's)
  const [xa, ya] = [xAxisOf(model, c0.trace), yAxisOf(model, c0.trace)]
  const outerWidth = model.width
  const outerHeight = model.height
  const bgColor = model.bgColor
  const hoverdistance = model.hoverdistance === -1 ? Infinity : model.hoverdistance

  // common label (x mode): every trace's hoverinfo must include 'x'
  let showCommonLabel = t0 !== undefined && c0.distance <= hoverdistance && mode === 'x'
  if (showCommonLabel) {
    for (const d of hoverData) {
      const parts = d.hoverinfo.split('+')
      if (!parts.includes('all') && !parts.includes(mode)) {
        showCommonLabel = false
        break
      }
    }
    // (x / y / z labels hold everything)
    if (hoverData.every(d => d.zLabel !== undefined)) showCommonLabel = false
  }
  let common: CommonLabel | null = null
  const commonRect = { minX: 0, maxX: 0, minY: 0, maxY: 0 }
  if (showCommonLabel) {
    const cl = model.hoverlabel
    const bg = cl.bgcolor || DEFAULT_LINE
    const stroke = cl.bordercolor || contrast(bg)
    const font: HoverFont = { family: cl.font.family || HOVERFONT, size: cl.font.size || HOVERFONTSIZE, color: cl.font.color || contrast(bg) }
    const tbb = textBox(t0!, font, measure)
    // x branch (bottom axis)
    let lx = xa.offset + (c0.x0 + c0.x1) / 2
    const ly = ya.offset + ya.length
    const halfWidth = tbb.width / 2 + HOVERTEXTPAD
    let mid = lx
    if (lx < halfWidth) mid = halfWidth
    else if (lx > outerWidth - halfWidth) mid = outerWidth - halfWidth
    const path = 'M' + (lx - mid) + ',0L' + (lx - mid + HOVERARROWSIZE) + ',' + HOVERARROWSIZE +
      'H' + halfWidth + 'v' + (HOVERTEXTPAD * 2 + tbb.height) + 'H' + -halfWidth + 'V' + HOVERARROWSIZE +
      'H' + (lx - mid - HOVERARROWSIZE) + 'Z'
    lx = mid
    commonRect.minX = lx - halfWidth
    commonRect.maxX = lx + halfWidth
    commonRect.minY = ly + HOVERTEXTPAD
    commonRect.maxY = ly + (HOVERTEXTPAD * 2 + tbb.height)
    common = {
      x: lx,
      y: ly,
      path,
      fill: bg,
      stroke,
      text: { x: 0, y: tbb.ascent + HOVERARROWSIZE + HOVERTEXTPAD, anchor: 'middle', lines: tbb.lines, font },
    }
  }

  // createHoverText: per-point texts, sizes, anchors
  const states: LabelState[] = hoverData.map(d => {
    const dColor = pointColor(d.color, d.index)
    const color0 = d.bgcolor || dColor
    const numsColor = combineStr(opacity(color0) ? color0 : DEFAULT_LINE, bgColor)
    const nameColor = combineStr(opacity(dColor) ? dColor : DEFAULT_LINE, bgColor)
    const contrastColor = d.borderColor || contrast(numsColor)
    const { text, name, removed } = labelTexts(d, showCommonLabel, mode, t0, true)
    const numsFont = pointFont(d, contrastColor)
    const nameFont: HoverFont = { ...numsFont, color: nameColor }
    // a removed label (plotly `g.remove()` before sizing) measures as an empty, detached box
    // but still takes part in `hoverAvoidOverlaps`
    const numsBox = removed ? { width: 0, height: 0, ascent: 0, lines: [text] } : textBox(text, numsFont, measure)
    let nameBox: TextBox | null = null
    let tx2width = 0
    let tx2height = 0
    if (name && name !== text) {
      nameBox = textBox(name, nameFont, measure)
      tx2width = nameBox.width + 2 * HOVERTEXTPAD
      tx2height = nameBox.height + 2 * HOVERTEXTPAD
    }
    const hty = yAxisOf(model, d.trace).offset + (d.y0 + d.y1) / 2
    const dx = abs(d.x1 - d.x0)
    const bx = numsBox.width + 2 * HOVERTEXTPAD
    const by = max(numsBox.height + 2 * HOVERTEXTPAD, tx2height)
    const txTotalWidth = numsBox.width + HOVERARROWSIZE + HOVERTEXTPAD + tx2width
    const { anchor, x: htx } = anchorLabel(xa.offset + (d.x0 + d.x1) / 2, dx, txTotalWidth, outerWidth)
    return {
      d, removed, htx, hty, anchor, bx, by, ty0: numsBox.ascent, txwidth: numsBox.width, tx2width,
      offset: 0, del: false, pos: hty, crossPos: htx, numsBox, nameBox, fill: numsColor, stroke: contrastColor, numsFont, nameFont,
      // the name's tag: the plot's background (plotly), or, where the page shows through it (so plotly's is white,
      // a guess), the box's own background (`hoverlabel.bgcolor`, e.g. the page's: `withHoverLabelDefaults`)
      nameBg: model.seeThrough && d.bgcolor && opacity(d.bgcolor) === 1 ? d.bgcolor : bgColor,
    }
  })

  avoidOverlaps(states, model, commonRect, mode)

  // alignHoverText
  const labels: PointLabel[] = []
  for (const s of states) {
    if (s.del || s.removed) continue
    const { d, anchor, bx, by, offset } = s
    const alignShift = anchor === 'start' ? 1 : anchor === 'end' ? -1 : 0
    let textShiftX = alignShift * (HOVERARROWSIZE + HOVERTEXTPAD)
    let text2ShiftX = textShiftX + alignShift * (s.txwidth + HOVERTEXTPAD)
    const isMiddle = anchor === 'middle'
    if (isMiddle) {
      textShiftX -= s.tx2width / 2
      text2ShiftX += s.txwidth / 2 + HOVERTEXTPAD
    }
    let posX = textShiftX
    const posY = offset + s.ty0 - by / 2 + HOVERTEXTPAD
    let numsAnchor: HoverText['anchor'] = anchor
    if (d.textAlign !== 'auto') {
      if (d.textAlign === 'left' && anchor !== 'start') {
        numsAnchor = 'start'
        posX = isMiddle ? -bx / 2 - s.tx2width / 2 + HOVERTEXTPAD : -bx - HOVERTEXTPAD
      } else if (d.textAlign === 'right' && anchor !== 'end') {
        numsAnchor = 'end'
        posX = isMiddle ? bx / 2 - s.tx2width / 2 - HOVERTEXTPAD : bx + HOVERTEXTPAD
      }
    }
    labels.push({
      trace: d.trace.index,
      index: d.index,
      x: s.htx,
      y: s.hty,
      path: labelPath(anchor, bx, by, offset, s.tx2width),
      fill: s.fill,
      stroke: s.stroke,
      nums: { x: posX, y: posY, anchor: numsAnchor, lines: s.numsBox.lines, font: s.numsFont },
      name: s.nameBox && s.tx2width
        ? { x: text2ShiftX + alignShift * HOVERTEXTPAD, y: posY, anchor, lines: s.nameBox.lines, font: s.nameFont }
        : null,
      nameRect: s.nameBox && s.tx2width
        ? { x: text2ShiftX + (alignShift - 1) * s.tx2width / 2, y: offset - by / 2 - 1, width: s.tx2width, height: by + 2, fill: addOpacity(s.nameBg, 0.8) }
        : null,
    })
  }
  return { labels, common }
}

/** plotly: fx/hover.ts#hoverAvoidOverlaps (not rotated: labels stack along y). */
function avoidOverlaps(states: LabelState[], model: HoverModel, commonRect: { minX: number, maxX: number }, mode: string): void {
  const nLabels = states.length
  let axSign = 1
  type Pt = { s: LabelState, traceIndex: number, dp: number, pos: number, posref: number, size: number, pmin: number, pmax: number, del?: boolean }
  const pointgroups: Pt[][] = states.map((s, k) => {
    const rng = yAxisOf(model, s.d.trace).range
    // y is not the x axis: a non-reversed y (range[0] < range[1]) keeps axSign 1
    if (k === 0 && rng && (rng[0] > rng[1]) !== false) axSign = -1
    let pmin = 0
    let pmax = model.height
    if (mode === 'x') {
      const horzSign = s.anchor === 'end' ? -1 : 1
      let labelMin: number, labelMax: number
      if (s.anchor === 'middle') {
        labelMin = s.crossPos + (s.bx / 2 + s.tx2width / 2)
        labelMax = labelMin + s.bx
      } else {
        const startX = horzSign * HOVERARROWSIZE + 0
        const endX = startX + horzSign * s.bx
        labelMin = s.crossPos + min(startX, endX)
        labelMax = s.crossPos + max(startX, endX)
      }
      if (min(labelMax, commonRect.maxX) - max(labelMin, commonRect.minX) > 1) {
        // has at least 1 pixel overlap with the axis label (x axis at the bottom)
        pmax = xAxisOf(model, s.d.trace).mainLinePosition
      }
    }
    return [{ s, traceIndex: s.d.trace.index, dp: 0, pos: s.pos, posref: s.d.posref, size: s.by / 2, pmin, pmax }]
  })
  pointgroups.sort((a, b) => a[0].posref - b[0].posref || axSign * (b[0].traceIndex - a[0].traceIndex))

  let donepositioning = false
  let nummoves = 0
  const constrainGroup = (grp: Pt[]) => {
    const minPt = grp[0]
    const maxPt = grp[grp.length - 1]
    const topOverlap = minPt.pmin - minPt.pos - minPt.dp + minPt.size
    let bottomOverlap = maxPt.pos + maxPt.dp + maxPt.size - minPt.pmax
    if (topOverlap > 0.01) {
      for (let j = grp.length - 1; j >= 0; j--) grp[j].dp += topOverlap
      donepositioning = false
    }
    if (bottomOverlap < 0.01) return
    if (topOverlap < -0.01) {
      for (let j = grp.length - 1; j >= 0; j--) grp[j].dp -= bottomOverlap
      donepositioning = false
    }
    if (!donepositioning) return
    let deleteCount = 0
    for (const p of grp) if (p.pos + p.dp + p.size > minPt.pmax) deleteCount++
    for (let i = grp.length - 1; i >= 0; i--) {
      if (deleteCount <= 0) break
      const p = grp[i]
      if (p.pos > minPt.pmax - 1) {
        p.del = true
        deleteCount--
      }
    }
    for (let i = 0; i < grp.length; i++) {
      if (deleteCount <= 0) break
      const p = grp[i]
      if (p.pos < minPt.pmin + 1) {
        p.del = true
        deleteCount--
        bottomOverlap = p.size * 2
        for (let j = grp.length - 1; j >= 0; j--) grp[j].dp -= bottomOverlap
      }
    }
    for (let i = grp.length - 1; i >= 0; i--) {
      if (deleteCount <= 0) break
      const p = grp[i]
      if (p.pos + p.dp + p.size > minPt.pmax) {
        p.del = true
        deleteCount--
      }
    }
  }
  while (!donepositioning && nummoves <= nLabels) {
    nummoves++
    donepositioning = true
    let i = 0
    while (i < pointgroups.length - 1) {
      const g0 = pointgroups[i]
      const g1 = pointgroups[i + 1]
      const p0 = g0[g0.length - 1]
      const p1 = g1[0]
      const topOverlap = p0.pos + p0.dp + p0.size - p1.pos - p1.dp + p1.size
      if (topOverlap > 0.01) {
        for (let j = g1.length - 1; j >= 0; j--) g1[j].dp += topOverlap
        g0.push(...g1)
        pointgroups.splice(i + 1, 1)
        let sumdp = 0
        for (let j = g0.length - 1; j >= 0; j--) sumdp += g0[j].dp
        const avg = sumdp / g0.length
        for (let j = g0.length - 1; j >= 0; j--) g0[j].dp -= avg
        donepositioning = false
      } else i++
    }
    pointgroups.forEach(constrainGroup)
  }
  for (const grp of pointgroups) {
    for (const p of grp) {
      p.s.offset = p.dp
      p.s.del = !!p.del
    }
  }
}

/** plotly: fx/hover.ts#createSpikelines */
function layoutSpikes(result: HoverResult, model: HoverModel): SpikeMark[] {
  /** plotly `getPxPosition`: the plot area's edge on the axis's side, along its anchor. */
  const edgeOf = (ax: HoverAxis) => pxPosition(ax, axisById(model, ax.anchor))
  const contrastColor = model.bgColor
  const out: SpikeMark[] = []
  const dfltColor = (p: SpikePoint) => {
    const c = pointColor(p.color, p.pointNumber)
    return readability(c, contrastColor) < 1.5 ? contrast(contrastColor) : c
  }
  const h = result.hLinePoint
  const hAxis = h && axisById(model, h.yaxis)
  if (h && hAxis?.spikes) {
    const sp = hAxis.spikes
    const [px, py] = sp.snap === 'cursor' ? [result.pointer.x, result.pointer.y] : [axisById(model, h.xaxis).offset + h.x, hAxis.offset + h.y]
    const color = sp.color || dfltColor(h)
    const xEdge = edgeOf(hAxis)
    const marks: SpikeMark[] = []
    if (sp.mode.includes('toaxis') || sp.mode.includes('across')) {
      let x1 = 0
      let x2 = 0
      if (sp.mode.includes('toaxis')) { x1 = xEdge; x2 = px }
      if (sp.mode.includes('across')) [x1, x2] = hAxis.across
      marks.push({ kind: 'line', x1, y1: py, x2, y2: py, stroke: color, width: sp.thickness, dasharray: dashStyle(sp.dash, sp.thickness) || null })
      marks.push({ kind: 'line', x1, y1: py, x2, y2: py, stroke: contrastColor, width: sp.thickness + 2, dasharray: null })
    }
    if (sp.mode.includes('marker')) marks.push({ kind: 'circle', cx: xEdge + (hAxis.side === 'right' ? -sp.thickness : sp.thickness), cy: py, r: sp.thickness, fill: color })
    out.unshift(...marks.reverse())
  }
  const v = result.vLinePoint
  const vAxis = v && axisById(model, v.xaxis)
  if (v && vAxis?.spikes) {
    const sp = vAxis.spikes
    const [px, py] = sp.snap === 'cursor' ? [result.pointer.x, result.pointer.y] : [vAxis.offset + v.x, axisById(model, v.yaxis).offset + v.y]
    const color = sp.color || dfltColor(v)
    const yEdge = edgeOf(vAxis)
    const marks: SpikeMark[] = []
    if (sp.mode.includes('toaxis') || sp.mode.includes('across')) {
      let y1 = 0
      let y2 = 0
      if (sp.mode.includes('toaxis')) { y1 = yEdge; y2 = py }
      if (sp.mode.includes('across')) [y1, y2] = vAxis.across
      marks.push({ kind: 'line', x1: px, y1, x2: px, y2, stroke: color, width: sp.thickness, dasharray: dashStyle(sp.dash, sp.thickness) || null })
      marks.push({ kind: 'line', x1: px, y1, x2: px, y2, stroke: contrastColor, width: sp.thickness + 2, dasharray: null })
    }
    if (sp.mode.includes('marker')) marks.push({ kind: 'circle', cx: px, cy: yEdge - sp.thickness, r: sp.thickness, fill: color })
    out.unshift(...marks.reverse())
  }
  return out
}

/** A point's color: its entry in per-point colors (bars', whose points all have an index), else the trace's. */
function pointColor<C extends string | undefined>(color: C | C[], i: number | null): C {
  return Array.isArray(color) ? color[i!] : color
}
