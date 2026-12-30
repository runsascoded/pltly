// Scene extraction for the scene-parity harness: the same "comparable" structure is built from
// our `Scene` (`fromScene`) and from a rendered plotly graph div (`fromPlotly`), then compared in
// `e2e/svg-scene-parity.spec.ts`. Runs in the browser (colors are normalized via computed styles).
import { marksInOrder, type AxisScene, type Scene } from '../../src/svg/scene'
import { heatmapCells } from '../../src/svg/heatmap'
import type { ShapeScene } from '../../src/svg/shapes'
import type { ImageScene } from '../../src/svg/images'
import type { PatternScene } from '../../src/svg/pattern'
import type { BarText } from '../../src/svg/barText'
import type { Trace } from '../../src/svg/schema'
import { rotateBox } from '../../src/svg/axisLabels'
import { canvasMeasureText } from '../../src/core/measure'
import { lineRuns, textBox } from '../../src/svg/text'
import { symbolPath, type MarkerSymbol } from '../../src/svg/symbols'

export type Pt = [number, number]
export interface Seg { x1: number, y1: number, x2: number, y2: number }

export interface AxisC {
  side: string
  /** Resolved range, linear space. */
  range: [number, number]
  /** Tick values (linear space) and labels, from `ax._vals` / `computeTicks`. */
  tickValues: number[]
  tickLabels: string[]
  /** Tick pixel positions (absolute). */
  tickPos: number[]
  /** Drawn (visible) labels: the text's anchor point after its transform, rotation angle,
   *  `text-anchor`, lines, and the rendered bounding box. */
  labels: LabelC[]
  tickMarks: { segments: Seg[], color: string, width: number } | null
  minorTickMarks: { segments: Seg[], color: string, width: number } | null
  /** `dash`: `stroke-dasharray`'s numbers (`null` when solid). */
  grid: GridC | null
  minorGrid: GridC | null
  /** One per panel that draws it. */
  zeroline: { segments: Seg[], color: string, width: number } | null
  line: { segment: Seg, color: string, width: number } | null
  title: { lines: string[], x: number, y: number, fontSize: number } | null
  font: { size: number, color: string } | null
}

export interface BoxC { left: number, top: number, right: number, bottom: number }

export interface GridC { segments: Seg[], color: string, width: number, dash: number[] | null }

export interface LabelC {
  x: number
  y: number
  angle: number
  anchor: string
  lines: string[]
  box: BoxC
}

export interface MainTitleC {
  lines: string[]
  x: number
  y: number
  dy: string
  anchor: string
  fontSize: number
  color: string
}

/** A bar label, as painted: its center, extent and angle, after its transform. */
export interface BarTextC {
  lines: string[]
  x: number
  y: number
  width: number
  height: number
  angle: number
  fontSize: number
  color: string
  /** CSS `text-shadow`, as the browser serializes it. */
  shadow: string | null
}

/** A bar's `marker.pattern`: the tile, where one starts, and its marks. */
export interface PatternC {
  width: number
  height: number
  x: number
  y: number
  scale: number
  bg: string | null
  /** With every opacity folded in. */
  color: string
  /** Path coordinates, or a circle's `cx`, `cy`, `r`. */
  mark: number[]
  strokeWidth: number | null
}

export interface BarsC {
  opacity: number
  texts: BarTextC[]
  /** `opacity`: the bar's own (`marker.opacity`). */
  rects: { x: number, y: number, width: number, height: number, fill: string, pattern: PatternC | null, opacity: number }[]
  lineWidth: number
  /** Only compared when `lineWidth > 0`. */
  lineColor: string | null
}

/** A fill path, by subpath: its bounding box, and the side of a square of its signed area (px; the sign is the
 *  winding, which decides holes). Tolerant of plotly dropping near-collinear points, unlike the path itself. */
export interface FillC {
  /** Whose fill (a `tonext*` fill is drawn with the trace before it). */
  trace: number
  color: string
  subpaths: { box: Box, side: number }[]
}

/** A scatter label, or the legend's "Aa": its first line's baseline (absolute), anchor, lines and font. */
export interface PointTextC {
  lines: string[]
  x: number
  y: number
  anchor: string
  fontSize: number
  fontFamily: string
  color: string
  /** CSS `text-shadow`, as the browser serializes it. */
  shadow: string | null
}

export interface ScatterC {
  opacity: number
  /** Drawn in this trace's group, under its line. */
  fills: FillC[]
  /** Line: all valid points in order (plotly: calcdata + `c2p`; see header note in the spec). */
  linePoints: Pt[] | null
  /** Line with a `line.shape`: the painted vertices, per segment. */
  steps: Pt[][] | null
  /** Line: per painted segment, first and last point (plotly: parsed `path.js-line` `d`). */
  segmentEnds: [Pt, Pt][] | null
  lineColor: string | null
  lineWidth: number | null
  dash: number[] | null
  /** Drawn markers (plotly hides out-of-range ones on a subplot with a `cliponaxis: false` trace). */
  markers: Pt[] | null
  /** Each drawn marker's circle radius, or another symbol's path. */
  markerR: (number | string)[] | null
  markerColor: string | null
  markerOpacity: number | null
  /** The first marker's outline (`color` only when it has a width). */
  markerLine: { color: string | null, width: number } | null
  texts: PointTextC[]
}

/** A `scattergl` trace (plotly: its WebGL scene's line and marker options, in px). */
export interface GlC {
  trace: number
  /** Per segment (split at gaps), its vertices. */
  line: { segments: Pt[][], color: string, width: number, dash: number[], opacity: number } | null
  /** `opacity`: each marker's (plotly multiplies the trace's in). */
  markers: { points: Pt[], r: number[], symbol: string, color: string, lineColor: string, lineWidth: number, opacity: number } | null
}

export interface Box { x: number, y: number, width: number, height: number }

/** A heatmap's `<image>`: where it goes, and its pixels (plotly's decoded from its PNG, ours painted from the scene's
 *  cells), a row each as runs of `r,g,b,a*n` (alpha 0–255). */
export interface HeatmapC {
  trace: number
  box: Box
  opacity: number
  pxSize: [number, number]
  rows: string[]
}

/** A colorbar (plotly `g.colorbar`), in absolute pixels. */
export interface ColorbarC {
  trace: number
  bg: Box & { fill: string, stroke: string | null, strokeWidth: number }
  /** Its gradient, from the bottom up. */
  fill: Box & { stops: { offset: number, color: string, opacity: number }[] }
  outline: Box & { stroke: string, strokeWidth: number }
  tickMarks: { segments: Seg[], color: string, width: number } | null
  labels: { x: number, y: number, anchor: string, lines: string[] }[]
  font: { size: number, color: string } | null
  title: { x: number, y: number, lines: string[], fontSize: number, color: string } | null
}

export interface LegendItemC {
  name: string
  lines: string[]
  /** Item origin (row center, left edge). */
  x: number
  y: number
  text: { x: number, y: number }
  fontSize: number
  color: string
  opacity: number
  symbolOpacity: number
  fill: Box & { color: string } | null
  line: { x1: number, x2: number, y: number, color: string, width: number, dash: number[] } | null
  /** `lineColor` only when there's a `lineWidth`. */
  marker: { x: number, y: number, r: number | string, color: string, opacity: number, lineColor: string | null, lineWidth: number } | null
  bar: Box & { fill: string, pattern: PatternC | null, stroke: string | null, strokeWidth: number } | null
  sample: PointTextC | null
  hit: Box
}

export interface LegendC {
  box: Box
  bg: Box & { fill: string, stroke: string | null, strokeWidth: number }
  items: LegendItemC[]
  /** With a scrollbar: where it is, and the visible part of the items. */
  scroll: { bar: Box, clip: Box } | null
}

/** A `layout.images` picture, with its clip rect. */
export interface ImageC {
  href: string
  x: number
  y: number
  width: number
  height: number
  preserveAspectRatio: string
  opacity: number
  clip: Box | null
}

/** A `layout.shapes` path, with its clip rect. */
export interface ShapeC {
  /** Path commands and coordinates. */
  commands: string
  coords: number[]
  clip: { x: number, y: number, width: number, height: number } | null
  fill: string | null
  stroke: string | null
  strokeWidth: number
  dash: number[]
  opacity: number
}

/** A `layout.annotations` item. Pixel coordinates are absolute. */
export interface AnnotationC {
  index: number
  opacity: number
  box: { x: number, y: number, width: number, height: number }
  fill: string
  stroke: string | null
  strokeWidth: number
  lines: string[]
  text: { x: number, y: number }
  anchor: string
  fontSize: number
  color: string
  captureEvents: boolean
  /** The text box's turn, about a point. */
  rotate: { angle: number, cx: number, cy: number } | null
  /** The visible part of the line. */
  line: { x1: number, y1: number, x2: number, y2: number, color: string, width: number } | null
}

export interface Comparable {
  size: { width: number, height: number }
  plot: { x: number, y: number, width: number, height: number }
  /** Every plot area (plotly subplot not overlaid on another), in plotly's order. */
  subplots: Box[]
  paperBg: string
  plotBg: string
  x: AxisC
  x2: AxisC | null
  /** `null` when nothing is on it: plotly has no such axis, ours is blank. */
  y: AxisC | null
  y2: AxisC | null
  /** Trace indices in paint order. */
  order: number[]
  bars: BarsC[]
  scatters: ScatterC[]
  /** `scattergl` traces, in data order (drawn over the others). */
  gl: GlC[]
  heatmaps: HeatmapC[]
  colorbars: ColorbarC[]
  shapes: { below: ShapeC[], above: ShapeC[] }
  /** In paint order: `below` on paper, `below` on the axes, `above`. */
  images: { belowPaper: ImageC[], belowAxes: ImageC[], above: ImageC[] }
  annotations: AnnotationC[]
  legend: LegendC | null
  title: MainTitleC | null
}

let colorProbe: HTMLDivElement | null = null
/** Any CSS color (incl. `var(--x, fallback)`) → computed `rgb(...)` / `rgba(...)`. */
export function normColor(c: string | null | undefined): string {
  if (!c) return ''
  if (!colorProbe) {
    colorProbe = document.createElement('div')
    colorProbe.style.display = 'none'
    document.body.appendChild(colorProbe)
  }
  colorProbe.style.color = ''
  colorProbe.style.color = c
  if (!colorProbe.style.color) throw new Error(`unparseable color ${JSON.stringify(c)}`)
  return getComputedStyle(colorProbe).color
}

const px = (s: string | null | undefined) => s ? parseFloat(s) : 0

/** A color as `r,g,b,a` (alpha 0–255), as a canvas stores it. */
function pixelKey(c: string): string {
  const m = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(normColor(c))
  if (!m) throw new Error(`unexpected color ${c}`)
  return `${m[1]},${m[2]},${m[3]},${Math.round((m[4] === undefined ? 1 : +m[4]) * 255)}`
}

/** Pixel rows (`r,g,b,a` keys), as runs: `key*count`, space-separated. */
function runRows(width: number, height: number, at: (x: number, y: number) => string): string[] {
  return Array.from({ length: height }, (_, y) => {
    const runs: [string, number][] = []
    for (let x = 0; x < width; x++) {
      const k = at(x, y)
      const last = runs[runs.length - 1]
      if (last && last[0] === k) last[1]++
      else runs.push([k, 1])
    }
    return runs.map(([k, n]) => `${k}*${n}`).join(' ')
  })
}

const CLEAR = '0,0,0,0'
export const dashNums = (s: string | null | undefined) => !s || s === 'none' ? [] : s.split(/[\s,]+/).filter(Boolean).map(parseFloat)

// ---------------------------------------------------------------------------
// Ours

export function fromScene(scene: Scene, data: readonly Trace[]): Comparable {
  const { plot } = scene
  const clipBox = (clip: ShapeScene['clip']): Box | null => {
    if (!clip) return null
    const [, x, y] = clip.match(/^(x2?)?(y2?)?$/)!
    const xs = scene.subplots.find(s => s.xaxis === x)
    const ys = scene.subplots.find(s => (s.yaxes as string[]).includes(y))
    return {
      ...(x ? { x: (xs ?? plot).x, width: (xs ?? plot).width } : { x: 0, width: scene.width }),
      ...(y ? { y: (ys ?? plot).y, height: (ys ?? plot).height } : { y: 0, height: scene.height }),
    }
  }
  const shape = ({ clip, dasharray, ...s }: ShapeScene): ShapeC => shapeC({ ...s, dash: dashNums(dasharray), clip: clipBox(clip) })
  const image = ({ i: _, clip, ...img }: ImageScene): ImageC => ({ ...img, clip: clipBox(clip) })
  const axis = (a: AxisScene): AxisC => ({
    side: a.side,
    range: a.range,
    tickValues: a.ticks.map(t => t.value),
    tickLabels: a.ticks.map(t => t.text),
    tickPos: a.ticks.map(t => t.pos),
    labels: a.ticks.flatMap(t => {
      const l = t.label
      if (!l) return []
      const [x, y] = l.rotate ? rotatePoint(l.x, l.y, l.rotate.angle, l.rotate.cx, l.rotate.cy) : [l.x, l.y]
      return [{ x, y, angle: l.rotate?.angle ?? 0, anchor: l.anchor, lines: canonLines(l.lines), box: l.box }]
    }),
    tickMarks: a.tickMarks && a.tickMarks.segments.length ? { segments: a.tickMarks.segments, color: normColor(a.tickMarks.color), width: a.tickMarks.width } : null,
    minorTickMarks: a.minorTickMarks && a.minorTickMarks.segments.length ? { segments: a.minorTickMarks.segments, color: normColor(a.minorTickMarks.color), width: a.minorTickMarks.width } : null,
    grid: a.grid && a.grid.segments.length ? { segments: a.grid.segments, color: normColor(a.grid.color), width: a.grid.width, dash: dashNums(a.grid.dasharray) } : null,
    minorGrid: a.minorGrid && a.minorGrid.segments.length ? { segments: a.minorGrid.segments, color: normColor(a.minorGrid.color), width: a.minorGrid.width, dash: dashNums(a.minorGrid.dasharray) } : null,
    zeroline: a.zeroline && { segments: a.zeroline.segments, color: normColor(a.zeroline.color), width: a.zeroline.width },
    line: a.line && { segment: a.line.segment, color: normColor(a.line.color), width: a.line.width },
    title: a.title && { lines: canonLines(a.title.lines), x: a.title.x, y: a.title.y, fontSize: a.title.font.size },
    font: a.font ? { size: a.font.size, color: normColor(a.font.color) } : null,
  })
  // (`scattergl`'s aren't SVG: `gl`)
  const marks = marksInOrder(scene).filter(m => !(m.kind === 'scatter' && m.gl))
  const stepped = (trace: number) => isStepped(data[trace])
  return {
    size: { width: scene.width, height: scene.height },
    plot: scene.plot,
    subplots: scene.subplots.map(({ x, y, width, height }) => ({ x, y, width, height })),
    paperBg: normColor(scene.paperBg),
    plotBg: normColor(scene.plotBg),
    x: axis(scene.xaxis),
    x2: scene.xaxis2 && axis(scene.xaxis2),
    y: scene.yaxis.ticks.length ? axis(scene.yaxis) : null,
    y2: scene.yaxis2 && axis(scene.yaxis2),
    order: marks.map(m => m.trace),
    bars: marks.filter(m => m.kind === 'bar').map(b => ({
      opacity: b.opacity,
      texts: b.texts.map(barTextC),
      rects: b.rects.map(r => ({ x: r.x, y: r.y, width: r.width, height: r.height, ...fillC(r), opacity: r.opacity })),
      lineWidth: b.line.width,
      lineColor: b.line.width > 0 ? normColor(b.line.color) : null,
    })),
    gl: scene.scatters.filter(s => s.gl).map(s => ({
      trace: s.trace,
      line: s.line && s.line.width > 0 ? { segments: s.line.segments, color: normColor(s.line.color), width: s.line.width, dash: dashNums(s.line.dasharray), opacity: s.opacity } : null,
      markers: s.markers && {
        points: s.markers.points.map(p => [p.x, p.y] as Pt),
        r: s.markers.points.map(p => p.r ?? s.markers!.r),
        symbol: s.markers.symbol,
        color: normColor(s.markers.color),
        lineColor: normColor(s.markers.line.color),
        lineWidth: s.markers.line.width,
        opacity: s.opacity * s.markers.opacity,
      },
    })),
    heatmaps: scene.heatmaps.map(({ trace, image, opacity }) => {
      // (plotly's image: a pixel a cell when `fast`, else a pixel a screen pixel)
      const [w, h] = image.fast ? [image.columns, image.rows] : [image.width, image.height]
      const [sx, sy] = [image.width / w, image.height / h]
      const px: string[] = new Array(w * h).fill(CLEAR)
      for (const c of heatmapCells(image, image)) {
        const k = pixelKey(c.color)
        const [x0, x1] = [Math.round((c.x - image.x) / sx), Math.round((c.x + c.width - image.x) / sx)]
        const [y0, y1] = [Math.round((c.y - image.y) / sy), Math.round((c.y + c.height - image.y) / sy)]
        for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) {
          for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) px[y * w + x] = k
        }
      }
      return {
        trace,
        box: { x: image.x, y: image.y, width: image.width, height: image.height },
        opacity,
        pxSize: [w, h],
        rows: runRows(w, h, (x, y) => px[y * w + x]),
      }
    }),
    colorbars: scene.colorbars.map(cb => ({
      trace: cb.trace,
      bg: { ...cb.bg, fill: normColor(cb.bg.fill), stroke: cb.bg.strokeWidth ? normColor(cb.bg.stroke) : null },
      fill: { ...cb.fill, stops: cb.fill.stops.map(st => ({ ...st, color: normColor(st.color) })) },
      outline: { ...cb.outline, stroke: normColor(cb.outline.stroke) },
      tickMarks: cb.tickMarks && { segments: cb.tickMarks.segments, color: normColor(cb.tickMarks.color), width: cb.tickMarks.width },
      labels: cb.labels.map(l => {
        const [x, y] = l.rotate ? rotatePoint(l.x, l.y, l.rotate.angle, l.rotate.cx, l.rotate.cy) : [l.x, l.y]
        return { x, y, anchor: l.anchor, lines: canonLines(l.lines) }
      }),
      font: cb.labels.length ? { size: cb.font.size, color: normColor(cb.font.color) } : null,
      title: cb.title && { x: cb.title.x, y: cb.title.y, lines: canonLines(cb.title.lines), fontSize: cb.title.font.size, color: normColor(cb.title.font.color) },
    })),
    scatters: marks.filter(m => m.kind === 'scatter').map(s => ({
      opacity: s.opacity,
      fills: s.fills.map(f => fillPathC(f.trace, f.d, normColor(f.color), [0, 0])),
      linePoints: s.line && !stepped(s.trace) ? s.line.segments.flat() : null,
      steps: s.line && stepped(s.trace) ? s.line.segments.map(vertices) : null,
      segmentEnds: s.line ? s.line.segments.map(seg => [seg[0], seg[seg.length - 1]] as [Pt, Pt]) : null,
      // (plotly reads these off the first drawn line)
      lineColor: s.line?.segments.length ? normColor(s.line.color) : null,
      lineWidth: s.line?.segments.length ? s.line.width : null,
      dash: s.line?.segments.length ? dashNums(s.line.dasharray) : null,
      markers: s.markers ? s.markers.points.map(p => [p.x, p.y] as Pt) : null,
      markerR: s.markers ? s.markers.points.map(p => markerShape(s.markers!.symbol, p.r ?? s.markers!.r)) : null,
      markerColor: s.markers ? normColor(s.markers.color) : null,
      markerOpacity: s.markers ? s.markers.opacity : null,
      markerLine: s.markers?.points.length ? { color: s.markers.line.width ? normColor(s.markers.line.color) : null, width: s.markers.line.width } : null,
      texts: s.texts.map(pointTextC),
    })),
    shapes: { below: scene.shapes.below.map(shape), above: scene.shapes.above.map(shape) },
    images: { belowPaper: scene.images.belowPaper.map(image), belowAxes: scene.images.belowAxes.map(image), above: scene.images.above.map(image) },
    annotations: scene.annotations.map(a => ({
      index: a.i,
      opacity: a.opacity,
      box: { x: a.x + a.bg.x, y: a.y + a.bg.y, width: a.bg.width, height: a.bg.height },
      fill: normColor(a.bg.fill),
      stroke: a.bg.strokeWidth ? normColor(a.bg.stroke) : null,
      strokeWidth: a.bg.strokeWidth,
      lines: canonLines(a.text.lines),
      text: { x: a.x + a.text.x, y: a.y + a.text.y },
      anchor: a.text.anchor,
      fontSize: a.text.font.size,
      color: normColor(a.text.font.color),
      captureEvents: a.captureEvents,
      rotate: a.rotate,
      line: a.arrow && { ...a.arrow, color: normColor(a.arrow.color) },
    })),
    title: scene.title && {
      lines: canonLines(scene.title.lines),
      x: scene.title.x,
      y: scene.title.y,
      dy: `${scene.title.dy}em`,
      anchor: scene.title.anchor,
      fontSize: scene.title.font.size,
      color: normColor(scene.title.font.color),
    },
    legend: scene.legend && {
      box: { x: scene.legend.x, y: scene.legend.y, width: scene.legend.width, height: scene.legend.height },
      bg: {
        x: scene.legend.bg.x,
        y: scene.legend.bg.y,
        width: scene.legend.bg.width,
        height: scene.legend.bg.height,
        fill: normColor(scene.legend.bg.fill),
        stroke: scene.legend.bg.strokeWidth ? normColor(scene.legend.bg.stroke) : null,
        strokeWidth: scene.legend.bg.strokeWidth,
      },
      items: scene.legend.items.map(i => ({
        // plotly's `textContent` joins the lines
        name: plain(i.text.lines),
        lines: canonLines(i.text.lines),
        x: i.x,
        y: i.y,
        text: { x: i.text.x, y: i.text.y },
        fontSize: scene.legend!.font.size,
        color: normColor(scene.legend!.font.color),
        opacity: i.opacity,
        symbolOpacity: i.symbolOpacity,
        fill: i.fill && { x: i.fill.x, y: i.fill.y, width: i.fill.width, height: i.fill.height, color: normColor(i.fill.color) },
        line: i.line && { x1: i.line.x1, x2: i.line.x2, y: i.line.y, color: normColor(i.line.color), width: i.line.width, dash: dashNums(i.line.dasharray) },
        marker: i.marker && { x: i.marker.x, y: i.marker.y, r: markerShape(i.marker.symbol, i.marker.r), color: normColor(i.marker.color), opacity: i.marker.opacity, lineColor: i.marker.lineWidth ? normColor(i.marker.lineColor) : null, lineWidth: i.marker.lineWidth },
        bar: i.bar && { x: i.bar.x, y: i.bar.y, width: i.bar.width, height: i.bar.height, ...fillC(i.bar), stroke: i.bar.stroke ? normColor(i.bar.stroke) : null, strokeWidth: i.bar.strokeWidth },
        sample: i.sample && pointTextC(i.sample),
        hit: i.hit,
      })),
      scroll: scene.legend.scroll && { bar: scene.legend.scroll.bar, clip: scene.legend.scroll.clip },
    },
  }
}

export const pointTextC = (t: { x: number, y: number, anchor: string, lines: string[], font: { family: string, size: number, color: string, shadow?: string } }): PointTextC =>
  ({ lines: canonLines(t.lines), x: t.x, y: t.y, anchor: t.anchor, fontSize: t.font.size, fontFamily: t.font.family.replace(/'/g, '"'), color: normColor(t.font.color), shadow: cssShadow(t.font.shadow) })

/** plotly's scatter labels and legend "Aa": a `<text>` (`x` / `y`, and a translate in the legend) in a `<g>` translated by
 *  the label's offset (drawing#textPointPosition). */
export function pointTextFromPlotly(t: SVGTextElement, [ox, oy]: Pt): PointTextC {
  const [gx, gy] = translateOf(t.parentElement)
  const [tx, ty] = translateOf(t)
  return {
    lines: lines(t),
    x: ox + gx + tx + px(t.getAttribute('x')),
    y: oy + gy + ty + px(t.getAttribute('y')),
    anchor: t.getAttribute('text-anchor') ?? 'start',
    fontSize: px(t.style.fontSize),
    fontFamily: t.style.fontFamily.replace(/'/g, '"'),
    color: normColor(t.style.fill),
    shadow: t.style.textShadow || null,
  }
}

const isStepped = (t: object) => ((t as { line?: { shape?: string } }).line?.shape ?? 'linear') !== 'linear'

/** A polyline's corners: without repeated points, or points along a horizontal or vertical run. */
function vertices(pts: readonly Pt[]): Pt[] {
  const near = (a: number, b: number) => Math.abs(a - b) < 0.02
  const out: Pt[] = []
  for (const p of pts) {
    const [a, b] = out.slice(-2)
    if (b && [0, 1].some(k => near(a[k], b[k]) && near(b[k], p[k]))) out.pop()
    else if (out.length && [0, 1].every(k => near(out[out.length - 1][k], p[k]))) out.pop()
    out.push(p)
  }
  return out
}

/** A fill, or the pattern in its place. */
function fillC({ fill, pattern }: { fill: string, pattern: PatternScene | null }): { fill: string, pattern: PatternC | null } {
  if (!pattern) return { fill: normColor(fill), pattern: null }
  const { bg, color, opacity, mark, ...tile } = pattern
  return {
    fill: 'pattern',
    pattern: {
      ...tile,
      bg: bg && normColor(bg),
      color: withOpacity(normColor(color), opacity),
      mark: 'd' in mark ? coordinates(mark.d) : [mark.cx, mark.cy, mark.r],
      strokeWidth: 'd' in mark ? mark.strokeWidth : null,
    },
  }
}

const coordinates = (d: string) => (d.match(/-?[\d.]+(e-?\d+)?/g) ?? []).map(Number)

function withOpacity(color: string, opacity: number): string {
  const m = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(color)
  if (!m) throw new Error(`unexpected color ${color}`)
  return normColor(`rgba(${m[1]}, ${m[2]}, ${m[3]}, ${(m[4] === undefined ? 1 : +m[4]) * opacity})`)
}

/** The same from the DOM (either backend's), for an element whose user space starts at `origin`. */
export function fillFromDom(el: SVGElement, origin: Pt): { fill: string, pattern: PatternC | null } {
  const id = /url\(["']?[^#]*#([^"')]+)/.exec(el.style.fill || el.getAttribute('fill') || '')?.[1]
  if (!id) return { fill: el.style.fill ? fillOf(el) : normColor(el.getAttribute('fill')), pattern: null }
  const pattern = document.getElementById(id) as unknown as SVGPatternElement | null
  if (!pattern) throw new Error(`no pattern ${id}`)
  const m = pattern.patternTransform.baseVal.consolidate()?.matrix ?? new DOMMatrix()
  const bg = pattern.querySelector('rect')
  const mark = pattern.querySelector('path, circle')!
  const n = (e: Element, name: string) => px(e.getAttribute(name))
  const path = mark.tagName === 'path'
  return {
    fill: 'pattern',
    pattern: {
      width: n(pattern, 'width'),
      height: n(pattern, 'height'),
      x: origin[0] + m.e,
      y: origin[1] + m.f,
      scale: m.a,
      bg: bg && withOpacity(normColor(bg.getAttribute('fill')), bg.hasAttribute('fill-opacity') ? n(bg, 'fill-opacity') : 1),
      color: withOpacity(normColor(mark.getAttribute(path ? 'stroke' : 'fill')), n(mark, 'opacity')),
      mark: path ? coordinates(mark.getAttribute('d')!) : ['cx', 'cy', 'r'].map(a => n(mark, a)),
      strokeWidth: path ? n(mark, 'stroke-width') : null,
    },
  }
}

/** `fill` / `stroke` aren't compared where they paint nothing (a line's fill, a 0-width outline). */
function shapeC({ d, clip, fill, stroke, strokeWidth, dash, opacity }: { d: string, clip: ShapeC['clip'], fill: string, stroke: string, strokeWidth: number, dash: number[], opacity: number }): ShapeC {
  return {
    commands: d.replace(/[^A-Z]/g, ''),
    coords: coordinates(d),
    clip,
    fill: d.endsWith('Z') ? normColor(fill) : null,
    stroke: strokeWidth ? normColor(stroke) : null,
    strokeWidth,
    dash,
    opacity,
  }
}

/** The painted box of a scene bar label: its own box, scaled and rotated about its center. */
function barTextC(t: BarText): BarTextC {
  const { width, height } = textBox(t.lines.join('<br>'), t.font, canvasMeasureText)
  const box = rotateBox({ left: -width / 2, right: width / 2, top: t.cy - height / 2, bottom: t.cy + height / 2 }, { angle: t.angle, cx: t.cx, cy: t.cy })
  return {
    lines: canonLines(t.lines),
    x: t.x + t.scale * t.cx,
    y: t.y + t.scale * t.cy,
    width: t.scale * (box.right - box.left),
    height: t.scale * (box.bottom - box.top),
    angle: t.angle,
    fontSize: t.font.size,
    color: normColor(t.font.color),
    shadow: cssShadow(t.font.shadow),
  }
}

/** A `text-shadow` as the browser serializes it (plotly's are read back from the DOM). */
function cssShadow(s: string | undefined): string | null {
  if (!s) return null
  const el = document.createElement('span')
  el.style.textShadow = s
  return el.style.textShadow || null
}

/** `(x, y)` after SVG `rotate(angle, cx, cy)`. */
function rotatePoint(x: number, y: number, angle: number, cx: number, cy: number): Pt {
  const a = angle * Math.PI / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]
}

// ---------------------------------------------------------------------------
// plotly

const TRANSLATE_RE = /translate\(\s*([-\d.e]+)[\s,]*([-\d.e]+)?\s*\)/g
/** Sum of all `translate(...)`s in an element's `transform` (plotly chains e.g. a multi-line shift). */
export function translateOf(el: Element | null): Pt {
  let x = 0
  let y = 0
  for (const m of (el?.getAttribute('transform') ?? '').matchAll(TRANSLATE_RE)) {
    x += parseFloat(m[1])
    y += parseFloat(m[2] ?? '0')
  }
  return [x, y]
}

/** plotly styles translucent paints as `fill: rgb(...)` + `fill-opacity`; fold them into one color. */
/** SVG path data (`M`, `L`, `H`, `V`, `Z`) → its subpaths' bounding boxes and signed areas, offset by `[dx, dy]`. */
function fillPathC(trace: number, d: string, color: string, [dx, dy]: [number, number]): FillC {
  const subpaths: Pt[][] = []
  let cur: Pt[] = []
  let at: Pt = [0, 0]
  for (const [, cmd, args] of d.matchAll(/([MLHVZ])([^MLHVZ]*)/g)) {
    const nums = args.split(/[ ,]+/).filter(Boolean).map(Number)
    if (cmd === 'M' || cmd === 'Z') {
      if (cur.length) subpaths.push(cur)
      cur = []
      if (cmd === 'Z') continue
    }
    at = cmd === 'H' ? [nums[0], at[1]] : cmd === 'V' ? [at[0], nums[0]] : [nums[0], nums[1]]
    cur.push(at)
  }
  if (cur.length) subpaths.push(cur)
  return {
    trace,
    color,
    subpaths: subpaths.map(pts => {
      const xs = pts.map(p => p[0] + dx)
      const ys = pts.map(p => p[1] + dy)
      let area = 0
      for (let i = 0; i < pts.length; i++) {
        const j = (i + 1) % pts.length
        area += xs[i] * ys[j] - xs[j] * ys[i]
      }
      area /= 2
      const x = Math.min(...xs)
      const y = Math.min(...ys)
      return { box: { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }, side: Math.sign(area) * Math.sqrt(Math.abs(area)) }
    }),
  }
}

export function fillOf(el: SVGElement, prop: 'fill' | 'stroke' = 'fill'): string {
  const c = normColor(el.style[prop])
  const op = el.style[`${prop}Opacity`]
  if (!op || +op === 1) return c
  const m = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(c)
  if (!m) throw new Error(`unexpected ${prop} ${c}`)
  return normColor(`rgba(${m[1]}, ${m[2]}, ${m[3]}, ${(m[4] === undefined ? 1 : +m[4]) * +op})`)
}

/** `M x,y v len` / `M x,y h len` → segment (plotly grid/tick/zeroline paths). */
function relSegment(d: string, [tx, ty]: Pt): Seg {
  const m = /^M([-\d.e]+),([-\d.e]+)([vh])([-\d.e]+)$/.exec(d)
  if (!m) throw new Error(`unexpected path ${JSON.stringify(d)}`)
  const x = parseFloat(m[1]) + tx
  const y = parseFloat(m[2]) + ty
  const len = parseFloat(m[4])
  return m[3] === 'v' ? { x1: x, y1: y, x2: x, y2: y + len } : { x1: x, y1: y, x2: x + len, y2: y }
}

/** `M x,y H x2` / `M x,y V y2` → segment (plotly axis lines). */
function absSegment(d: string): Seg {
  const m = /^M([-\d.e]+),([-\d.e]+)([VH])([-\d.e]+)$/.exec(d)
  if (!m) throw new Error(`unexpected axis line path ${JSON.stringify(d)}`)
  const x = parseFloat(m[1])
  const y = parseFloat(m[2])
  const v = parseFloat(m[4])
  return m[3] === 'V' ? { x1: x, y1: y, x2: x, y2: v } : { x1: x, y1: y, x2: v, y2: y }
}

/** `M x,y L x,y H x V y ...` → points. */
function polyline(d: string): Pt[] {
  if (!/^M[^A-Z]+([LHV][^A-Z]+)*$/.test(d)) throw new Error(`unexpected line path ${JSON.stringify(d)}`)
  const pts: Pt[] = []
  for (const [, command, args] of d.matchAll(/([MLHV])([^A-Z]+)/g)) {
    const [a, b] = args.split(',').map(parseFloat)
    const [x, y] = pts[pts.length - 1] ?? [a, b]
    pts.push(command === 'H' ? [a, y] : command === 'V' ? [x, a] : [a, b])
  }
  return pts
}

const BAR_RE = /^M([-\d.e]+),([-\d.e]+)V([-\d.e]+)H([-\d.e]+)V([-\d.e]+)Z$/

/** A `<text>`'s lines, with bold runs as `<b>…</b>` (as `splitLines` gives them). */
interface RunC { text: string, bold: boolean, size?: number, color?: string, shift?: 'sup' | 'sub' }

/** Runs as one string, adjacent runs in the same font merged: `<b>` for bold, `<sup>` / `<sub>`, a `<span style>`
 *  of `font-size` / `color` (normalized) for the rest; zero-width spaces (plotly's around `<sup>` / `<sub>`)
 *  dropped. Both sides of a comparison go through it. */
function fmtRuns(runs: RunC[]): string {
  const key = (r: RunC) => JSON.stringify([r.bold, r.size, r.color, r.shift])
  const merged: RunC[] = []
  for (const run of runs) {
    const r = { ...run, text: run.text.replace(/\u200b/g, '') }
    const last = merged[merged.length - 1]
    if (last && key(last) === key(r)) last.text += r.text
    else if (r.text) merged.push(r)
  }
  return merged.map(r => {
    const b = r.bold ? `<b>${r.text}</b>` : r.text
    const t = r.shift ? `<${r.shift}>${b}</${r.shift}>` : b
    const css = [r.size && `font-size: ${r.size}px`, r.color && `color: ${r.color}`].filter(Boolean).join('; ')
    return css ? `<span style="${css}">${t}</span>` : t
  }).join('')
}

/** A `<tspan>`'s `dy` that makes it a superscript or subscript (plotly `SHIFT_DY`; pltly's the same). */
const SHIFTS: Record<string, 'sup' | 'sub'> = { '-0.6em': 'sup', '0.3em': 'sub' }

/** Scene lines (`splitLines`' markup) in `lines`' form. */
export const canonLines = (ls: string[]): string[] =>
  ls.map(l => fmtRuns(lineRuns(l).map(r => ({ text: r.text, bold: r.bold, size: r.size, color: r.color && normColor(r.color), shift: r.shift }))))
const plain = (ls: string[]) => ls.map(l => lineRuns(l).map(r => r.text).join('')).join('')

/** A `<text>`'s lines (its `tspan.line`s, or itself), each in `fmtRuns`' form: the innermost `<tspan>` setting a
 *  font property wins, from its style (plotly) or attribute (pltly). */
export function lines(text: Element): string[] {
  const line = (el: Element) => {
    const runs: RunC[] = []
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const run: RunC = { text: walker.currentNode.textContent ?? '', bold: false }
      let weight: string | undefined
      for (let p = walker.currentNode.parentElement; p && p !== el && p.tagName === 'tspan'; p = p.parentElement) {
        const st = (p as unknown as SVGElement).style
        weight ??= st.fontWeight || p.getAttribute('font-weight') || undefined
        const size = st.fontSize || p.getAttribute('font-size')
        // (a `<sup>` / `<sub>`'s 70% is relative)
        if (run.size === undefined && size && !size.endsWith('%')) run.size = parseFloat(size)
        run.shift ??= SHIFTS[p.getAttribute('dy') ?? '']
        const fill = st.fill || p.getAttribute('fill')
        if (run.color === undefined && fill) run.color = normColor(fill)
      }
      run.bold = weight === 'bold' || Number(weight) >= 600
      runs.push(run)
    }
    return fmtRuns(runs)
  }
  const tspans = text.querySelectorAll('tspan.line')
  return tspans.length ? Array.from(tspans, line) : [line(text)]
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fromPlotly(gd: any): Promise<Comparable> {
  const fl = gd._fullLayout
  const mainY = fl.yaxis ?? fl.yaxis2
  // The plot area the axes and traces were drawn with. (After an automargin redraw plotly's `_size`
  // can hold a ≤1px newer value that `doAutoMargin` deemed too small to redraw for.)
  const gs = { l: fl.xaxis._offset, t: mainY._offset, w: fl.xaxis._length, h: mainY._length }
  const root: Element = gd
  const svgRect = root.querySelector('.main-svg')!.getBoundingClientRect()
  /** An axis by id (plotly's `getFromId`). */
  const axisOf = (id: string) => fl[`${id[0]}axis${id.slice(1)}`]
  const axis = (id: 'x' | 'x2' | 'y' | 'y2'): AxisC => {
    const letter = id[0]
    const ax = fl[`${letter}axis${id.slice(1)}`]
    // a hidden axis still computes ticks, but draws none (and `_vals` has the minor ones after the major ones)
    const vals: { x: number, text: string }[] = ax.visible ? ax._vals.filter((v: { minor?: boolean }) => !v.minor) : []
    // (d3 keeps each path's datum on it)
    const isMinor = (p: Element) => !!(p as Element & { __data__?: { minor?: boolean } }).__data__?.minor
    const allTickPaths = Array.from(root.querySelectorAll(`path.${id}tick`)) as SVGPathElement[]
    const marks = (paths: SVGPathElement[]) => paths.length
      ? { segments: paths.map(p => relSegment(p.getAttribute('d')!, translateOf(p))), color: fillOf(paths[0], 'stroke'), width: px(paths[0].style.strokeWidth) }
      : null
    const gridOf = (paths: SVGPathElement[]): GridC | null => paths.length
      ? { ...marks(paths)!, dash: dashNums(paths[0].style.strokeDasharray) }
      : null
    const zls = Array.from(root.querySelectorAll(`.zerolinelayer path.${id}zl`)) as SVGPathElement[]
    const zl = zls[0] as SVGPathElement | undefined
    // drawn with its main subplot; an overlaying axis's, with the subplot it overlays
    const lineEl = root.querySelector(ax.overlaying ? `.overlines-above path.${ax._mainSubplot}-${letter}` : `.subplot.${ax._mainSubplot} path.${letter}lines-above`) as SVGPathElement | null
    const lineD = lineEl?.getAttribute('d') ?? ''
    const titleEl = root.querySelector(`text.${id}title`)
    const [titleDx, titleDy] = translateOf(titleEl?.parentElement ?? null)
    const labelEls = Array.from(root.querySelectorAll(`g.${id}tick text`) as NodeListOf<SVGTextElement>)
      // hidden by `ticklabeloverflow`: `display: none` in the fork (3.3.1), `opacity: 0` in stock 2.35.3
      .filter(t => t.style.display !== 'none' && t.style.opacity !== '0')
    return {
      side: ax.side,
      range: [ax._rl[0], ax._rl[1]],
      tickValues: vals.map(v => v.x),
      // (as drawn: stock 2.x's `'power'` label for 10⁰ is the number 1)
      tickLabels: vals.map(v => String(v.text)),
      tickPos: vals.map(v => ax._offset + ax.l2p(v.x)),
      labels: labelEls.map(t => {
        const m = t.transform.baseVal.consolidate()?.matrix ?? new DOMMatrix()
        const x0 = px(t.getAttribute('x'))
        const y0 = px(t.getAttribute('y'))
        const rot = /rotate\(\s*([-\d.e]+)/.exec(t.getAttribute('transform') ?? '')
        const r = t.parentElement!.getBoundingClientRect()
        return {
          x: m.a * x0 + m.c * y0 + m.e,
          y: m.b * x0 + m.d * y0 + m.f,
          angle: rot ? parseFloat(rot[1]) : 0,
          anchor: t.getAttribute('text-anchor') ?? '',
          lines: lines(t),
          box: { left: r.left - svgRect.left, top: r.top - svgRect.top, right: r.right - svgRect.left, bottom: r.bottom - svgRect.top },
        }
      }),
      tickMarks: marks(allTickPaths.filter(p => !isMinor(p))),
      minorTickMarks: marks(allTickPaths.filter(isMinor)),
      grid: gridOf(Array.from(root.querySelectorAll(`.gridlayer path.${id}grid`))),
      minorGrid: gridOf(Array.from(root.querySelectorAll(`.minor-gridlayer path.${id}grid`))),
      zeroline: zl ? { segments: zls.map(z => relSegment(z.getAttribute('d')!, translateOf(z))), color: normColor(zl.style.stroke), width: px(zl.style.strokeWidth) } : null,
      line: lineEl && lineD && lineD !== 'M0,0'
        ? { segment: absSegment(lineD), color: normColor(lineEl.style.stroke), width: px(lineEl.style.strokeWidth) }
        : null,
      title: titleEl
        ? { lines: lines(titleEl), x: px(titleEl.getAttribute('x')) + titleDx, y: px(titleEl.getAttribute('y')) + titleDy, fontSize: px((titleEl as SVGTextElement).style.fontSize) }
        : null,
      // (plotly drops `tickfont` when `showticklabels: false`)
      font: ax.showticklabels ? { size: ax.tickfont.size, color: normColor(ax.tickfont.color) } : null,
    }
  }

  // one layer per `zorder` and type, in paint order: `heatmaplayer`, `barlayer`, `scatterlayer`, `barlayer2`, …
  const traceEls = Array.from(root.querySelectorAll('g.mlayer:not(.rangeplot)')).flatMap(l => Array.from(l.querySelectorAll('g.hm, .trace.bars, .trace.scatter')))
  /** A trace's plot-area offsets: its x axis's and its y axis's. */
  const offsetsOf = (tr: Element): [number, number] => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { xaxis, yaxis } = (tr as any).__data__[0].trace
    return [axisOf(xaxis)._offset, axisOf(yaxis)._offset]
  }
  const bars: BarsC[] = traceEls.filter(el => el.matches('.bars')).map(tr => {
    const [ox, oy] = offsetsOf(tr)
    const paths = Array.from(tr.querySelectorAll('g.point > path')) as SVGPathElement[]
    const rects = paths.flatMap(p => {
      const d = p.getAttribute('d') ?? ''
      // blank bars (missing / zero size, no outline) are painted as zero-extent paths; skip them
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if ((p.parentNode as any).__data__?.isBlank) return []
      const m = BAR_RE.exec(d)
      if (!m) throw new Error(`unexpected bar path ${JSON.stringify(d)}`)
      const [x0, y0, y1, x1] = [m[1], m[2], m[3], m[4]].map(parseFloat)
      return [{
        x: ox + Math.min(x0, x1),
        y: oy + Math.min(y0, y1),
        width: Math.abs(x1 - x0),
        height: Math.abs(y1 - y0),
        ...fillFromDom(p, [ox, oy]),
        opacity: opacityOf(p),
      }]
    })
    const first = paths[0]
    const lineWidth = first ? px(first.style.strokeWidth) : 0
    const texts = (Array.from(tr.querySelectorAll('g.point > text')) as SVGTextElement[])
      .filter(t => t.style.display !== 'none' && t.getAttribute('display') !== 'none')
      .map(t => {
        // Chrome rounds the glyph height of scaled text, so measure without the transform, then apply it
        const m = t.getScreenCTM()!
        const transform = t.getAttribute('transform') ?? ''
        t.removeAttribute('transform')
        const b = t.getBBox()
        t.setAttribute('transform', transform)
        const corners = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]
          .map(([x, y]) => new DOMPoint(x, y).matrixTransform(m))
        const xs = corners.map(p => p.x)
        const ys = corners.map(p => p.y)
        const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
        const rot = /rotate\(\s*([-\d.e]+)/.exec(t.getAttribute('transform') ?? '')
        return {
          lines: lines(t),
          x: (left + right) / 2 - svgRect.left,
          y: (top + bottom) / 2 - svgRect.top,
          width: right - left,
          height: bottom - top,
          angle: rot ? parseFloat(rot[1]) : 0,
          fontSize: px(t.style.fontSize),
          color: fillOf(t),
          shadow: t.style.textShadow || null,
        }
      })
    return { opacity: opacityOf(tr), texts, rects, lineWidth, lineColor: lineWidth > 0 ? normColor(first.style.stroke) : null }
  })

  // calcdata (for line points) by trace index, for the visible scatter traces in draw order
  // (subplots in plotly's order: `xy`, `xy2`, `x2y`, `x2y2`)
  const rank = ({ xaxis, yaxis }: { xaxis: string, yaxis: string }) => 2 * (xaxis.length - 1) + yaxis.length - 1
  const scatterCd = (gd.calcdata as { trace: { type: string, visible: unknown, mode: string, zorder?: number, xaxis: string, yaxis: string } }[][])
    .filter(cd => cd[0].trace.type === 'scatter' && cd[0].trace.visible === true)
    .sort((a, b) => (a[0].trace.zorder ?? 0) - (b[0].trace.zorder ?? 0) || rank(a[0].trace) - rank(b[0].trace))
  const scatters: ScatterC[] = traceEls.filter(el => el.matches('.scatter')).map((tr, k) => {
    const trace = scatterCd[k][0].trace
    const [xa, ya] = [axisOf(trace.xaxis), axisOf(trace.yaxis)]
    const [ox, oy] = offsetsOf(tr)
    const hasLines = trace.mode.includes('lines')
    const hasMarkers = trace.mode.includes('markers')
    const linePaths = Array.from(tr.querySelectorAll('path.js-line')) as SVGPathElement[]
    const segs = linePaths.map(p => polyline(p.getAttribute('d')!).map(([x, y]) => [x + ox, y + oy] as Pt))
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const validPts = (scatterCd[k] as any[])
      .filter(di => typeof di.x === 'number' && typeof di.y === 'number')
      .map(di => [xa._offset + xa.c2p(di.x), ya._offset + ya.c2p(di.y)] as Pt)
    const shown = (el: Element) => el.getAttribute('display') !== 'none'
    const pointPaths = (Array.from(tr.querySelectorAll('g.points path.point')) as SVGPathElement[]).filter(shown)
    const textEls = (Array.from(tr.querySelectorAll('g.text g.textpoint')) as SVGGElement[]).filter(shown)
      .map(g => g.querySelector('text')).filter((t): t is SVGTextElement => !!t)
    const firstLine = linePaths[0]
    const firstPoint = pointPaths[0]
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fills = (Array.from(tr.querySelectorAll('g.fills path.js-fill')) as any[])
      .filter(p => p.getAttribute('d') && p.getAttribute('d') !== 'M0,0Z')
      .map(p => fillPathC(p.__data__[0].trace.index, p.getAttribute('d'), fillOf(p), [ox, oy]))
    return {
      opacity: opacityOf(tr),
      fills,
      linePoints: hasLines && !isStepped(trace) ? validPts : null,
      steps: hasLines && isStepped(trace) ? segs.map(vertices) : null,
      segmentEnds: hasLines ? segs.map(s => [s[0], s[s.length - 1]] as [Pt, Pt]) : null,
      lineColor: hasLines && firstLine ? fillOf(firstLine, 'stroke') : null,
      lineWidth: hasLines && firstLine ? px(firstLine.style.strokeWidth) : null,
      dash: hasLines && firstLine ? dashNums(firstLine.style.strokeDasharray) : null,
      markers: hasMarkers ? pointPaths.map(p => { const [x, y] = translateOf(p); return [x + ox, y + oy] as Pt }) : null,
      markerR: hasMarkers ? pointPaths.map(plotlyMarkerShape) : null,
      markerColor: hasMarkers && firstPoint ? fillOf(firstPoint) : null,
      markerOpacity: hasMarkers && firstPoint ? opacityOf(firstPoint) : null,
      markerLine: hasMarkers && firstPoint ? { color: px(firstPoint.style.strokeWidth) ? fillOf(firstPoint, 'stroke') : null, width: px(firstPoint.style.strokeWidth) } : null,
      // (plotly keeps a `<text>` whose template comes out empty: it checks for no text before filling the template)
      texts: textEls.map(t => pointTextFromPlotly(t, [ox, oy])).filter(t => t.lines.some(Boolean)),
    }
  })

  // `scattergl`: its subplot's WebGL scene options (positions in linear coordinates, sizes and widths in CSS px but
  // `plotGlPixelRatio`'s line thickness and dashes), split at NaN gaps
  const glRatio = gd._context.plotGlPixelRatio
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gl: GlC[] = (gd.calcdata as any[][]).filter(cd => cd[0].trace.type === 'scattergl' && cd[0].trace.visible === true).map(cd => {
    const { trace, t } = cd[0]
    const [xa, ya] = [axisOf(trace.xaxis), axisOf(trace.yaxis)]
    const scene = t._scene
    const toPts = (positions: ArrayLike<number>): Pt[][] => {
      const segs: Pt[][] = [[]]
      for (let i = 0; i < positions.length; i += 2) {
        const [x, y] = [positions[i], positions[i + 1]]
        if (isNaN(x) || isNaN(y)) { if (segs[segs.length - 1].length) segs.push([]) } else segs[segs.length - 1].push([xa._offset + xa.l2p(x), ya._offset + ya.l2p(y)])
      }
      return segs.filter(s => s.length)
    }
    const rgba = (c: ArrayLike<number>) => normColor(`rgba(${c[0]}, ${c[1]}, ${c[2]}, ${c[3] / 255})`)
    const lo = scene.lineOptions[t.index]
    const mo = scene.markerOptions[t.index]
    const points = mo && toPts(mo.positions).flat()
    return {
      trace: trace.index,
      line: lo?.thickness > 0 ? { segments: toPts(lo.positions), color: normColor(lo.color), width: lo.thickness / glRatio, dash: lo.dashes.length > 1 ? lo.dashes.map((d: number) => d / glRatio) : [], opacity: lo.opacity } : null,
      markers: !mo ? null : {
        points,
        // (per point: `sizes`, but missing ones are 0; NaN-positioned points aren't drawn)
        r: mo.sizes ? Array.from(mo.sizes as number[]).filter((_, i) => !isNaN(mo.positions[2 * i]) && !isNaN(mo.positions[2 * i + 1])).map(v => v / 2) : points.map(() => mo.size / 2),
        symbol: trace.marker.symbol,
        color: rgba(mo.color ?? mo.colors[0]),
        lineColor: rgba(mo.borderColor ?? mo.borderColors[0]),
        lineWidth: mo.borderSizes?.[0] ?? mo.borderSizes,
        opacity: mo.opacity,
      },
    }
  })

  // heatmaps: each `g.hm`'s `<image>` (none when it's off the plot), in the subplot's group; its PNG's pixels
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const heatmaps: HeatmapC[] = await Promise.all((Array.from(root.querySelectorAll('g.heatmaplayer g.hm')) as any[]).flatMap(g => {
    const image = g.querySelector('image') as SVGImageElement | null
    if (!image) return []
    const trace = g.__data__[0].trace
    const [xa, ya] = [axisOf(trace.xaxis), axisOf(trace.yaxis)]
    return [imagePixels(image.getAttribute('href') ?? image.getAttribute('xlink:href')!).then(({ width, height, data }) => ({
      trace: trace.index as number,
      box: { x: xa._offset + attr(image, 'x'), y: ya._offset + attr(image, 'y'), width: attr(image, 'width'), height: attr(image, 'height') },
      opacity: opacityOf(image),
      pxSize: [width, height] as [number, number],
      rows: runRows(width, height, (x, y) => Array.from(data.subarray(4 * (y * width + x), 4 * (y * width + x) + 4)).join(',')),
    }))]
  }))

  return {
    size: { width: fl.width, height: fl.height },
    plot: { x: gs.l, y: gs.t, width: gs.w, height: gs.h },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    // (not overlaid ones, nor `zorder`'s layers: `xyz2`, …)
    subplots: (fl._subplots.cartesian as string[]).filter(id => !fl._plots[id].mainplot && !/z\d+$/.test(id)).map(id => {
      const { xaxis, yaxis } = fl._plots[id]
      return { x: xaxis._offset, y: yaxis._offset, width: xaxis._length, height: yaxis._length }
    }),
    paperBg: normColor(fl.paper_bgcolor),
    plotBg: normColor(fl.plot_bgcolor),
    x: axis('x'),
    x2: fl.xaxis2 ? axis('x2') : null,
    y: fl.yaxis ? axis('y') : null,
    y2: fl.yaxis2 ? axis('y2') : null,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    order: traceEls.map(el => (el as any).__data__[0].trace.index),
    bars,
    scatters,
    gl,
    heatmaps,
    colorbars: colorbarsFromPlotly(gd),
    legend: legendFromPlotly(gd),
    shapes: shapesFromPlotly(root),
    images: imagesFromPlotly(root),
    annotations: annotationsFromPlotly(root),
    title: mainTitleFromPlotly(root),
  }
}

/** An image's pixels (RGBA), decoded. */
async function imagePixels(href: string): Promise<{ width: number, height: number, data: Uint8ClampedArray }> {
  const img = new Image()
  img.src = href
  await img.decode()
  const { naturalWidth: width, naturalHeight: height } = img
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0)
  return { width, height, data: ctx.getImageData(0, 0, width, height).data }
}

/** An element's box in the root `<svg>`'s pixels (its own and its groups' translates). */
function absBox(el: SVGGraphicsElement): Box {
  const m = el.getCTM()!
  return { x: m.e + attr(el, 'x'), y: m.f + attr(el, 'y'), width: attr(el, 'width'), height: attr(el, 'height') }
}

/** A `<text>`'s `x` / `y` in the root `<svg>`'s pixels (through its transform and its groups'). */
function absTextPoint(t: SVGGraphicsElement): Pt {
  const m = t.getCTM()!
  const [x, y] = [attr(t, 'x'), attr(t, 'y')]
  return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]
}

/** plotly's colorbars (`g.colorbar` in the info layer, each bound to its options, `_id` `cb<trace uid>`). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function colorbarsFromPlotly(gd: any): ColorbarC[] {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (Array.from(gd.querySelectorAll('.infolayer g.colorbar')) as any[]).map(g => {
    const id: string = g.__data__._id
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const trace = (gd._fullData as any[]).find(t => `cb${t.uid}` === id)
    if (!trace) throw new Error(`no trace for colorbar ${id}`)
    const axId = `y${id}`
    const bgEl = g.querySelector('rect.cbbg') as SVGRectElement
    const fillEl = g.querySelector('rect.cbfill') as SVGRectElement
    const outlineEl = g.querySelector('rect.cboutline') as SVGRectElement
    const gradId = /url\(["']?[^#]*#([^"')]+)/.exec(fillEl.style.fill)?.[1]
    const grad = gradId ? document.getElementById(gradId) : null
    if (!grad) throw new Error(`colorbar ${id}: no gradient`)
    if (['x1', 'y1', 'x2', 'y2'].map(a => grad.getAttribute(a)).join() !== '0,1,0,0') throw new Error(`colorbar ${id}: not bottom to top`)
    const tickPaths = Array.from(g.querySelectorAll(`path.${axId}tick`)) as SVGPathElement[]
    const labelEls = (Array.from(g.querySelectorAll(`g.${axId}tick text`)) as SVGTextElement[])
      .filter(t => t.style.display !== 'none' && t.style.opacity !== '0')
    const titleEl = g.querySelector('.cbtitle text') as SVGTextElement | null
    const bgStroke = px(bgEl.style.strokeWidth)
    return {
      trace: trace.index,
      bg: { ...absBox(bgEl), fill: fillOf(bgEl), stroke: bgStroke ? fillOf(bgEl, 'stroke') : null, strokeWidth: bgStroke },
      fill: {
        ...absBox(fillEl),
        stops: Array.from(grad.querySelectorAll('stop'), st => ({
          offset: parseFloat(st.getAttribute('offset')!) / 100,
          color: normColor(st.getAttribute('stop-color')),
          opacity: parseFloat(st.getAttribute('stop-opacity') ?? '1'),
        })),
      },
      outline: { ...absBox(outlineEl), stroke: fillOf(outlineEl, 'stroke'), strokeWidth: px(outlineEl.style.strokeWidth) },
      tickMarks: tickPaths.length
        ? {
            segments: tickPaths.map(p => { const m = p.getCTM()!; return relSegment(p.getAttribute('d')!, [m.e, m.f]) }),
            color: fillOf(tickPaths[0], 'stroke'),
            width: px(tickPaths[0].style.strokeWidth),
          }
        : null,
      labels: labelEls.map(t => {
        const [x, y] = absTextPoint(t)
        return { x, y, anchor: t.getAttribute('text-anchor') ?? '', lines: lines(t) }
      }),
      font: labelEls.length ? { size: px(labelEls[0].style.fontSize), color: fillOf(labelEls[0]) } : null,
      title: titleEl && titleEl.textContent && !titleEl.classList.contains('js-placeholder')
        ? (() => {
            const [x, y] = absTextPoint(titleEl)
            return { x, y, lines: lines(titleEl), fontSize: px(titleEl.style.fontSize), color: fillOf(titleEl) }
          })()
        : null,
    }
  })
}

/** `rotate(angle, cx, cy)`, or `null` for none. */
function rotationOf(el: Element): AnnotationC['rotate'] {
  const [angle, cx, cy] = coordinates(/^rotate\((.*)\)$/.exec(el.getAttribute('transform') ?? '')?.[1] ?? '0')
  return angle ? { angle, cx, cy } : null
}

/** plotly's `g.annotation`s (out-of-range ones are left empty; skipped). */
function annotationsFromPlotly(root: Element): AnnotationC[] {
  return Array.from(root.querySelectorAll<SVGGElement>('.infolayer g.annotation[data-index]')).flatMap(g => {
    const inner = g.querySelector<SVGGElement>('.annotation-text-g > g')
    if (!inner) return []
    const num = (el: Element, attr: string) => parseFloat(el.getAttribute(attr)!)
    const [tx, ty] = translateOf(inner)
    const bg = inner.querySelector<SVGRectElement>('rect.bg')!
    const text = inner.querySelector<SVGTextElement>('text.annotation-text')!
    const strokeWidth = px(bg.style.strokeWidth)
    return [{
      index: num(g, 'data-index'),
      opacity: +g.style.opacity,
      box: { x: tx + num(bg, 'x'), y: ty + num(bg, 'y'), width: num(bg, 'width'), height: num(bg, 'height') },
      fill: fillOf(bg),
      stroke: strokeWidth ? fillOf(bg, 'stroke') : null,
      strokeWidth,
      lines: lines(text),
      text: { x: tx + num(text, 'x'), y: ty + num(text, 'y') },
      anchor: text.getAttribute('text-anchor')!,
      fontSize: px(text.style.fontSize),
      color: fillOf(text),
      captureEvents: inner.style.pointerEvents === 'all',
      rotate: rotationOf(inner.parentNode as Element),
      line: annotationLine(g),
    }]
  })
}

/** plotly hides the line's `standoff` with dashes (`0px,0px,<visible>px,…`), or all of it (`0px,100px`). */
function annotationLine(g: SVGGElement): AnnotationC['line'] {
  const p = g.querySelector<SVGPathElement>('.annotation-arrow-g > path')
  if (!p) return null
  const [[x1, y1], [x2, y2]] = polyline(p.getAttribute('d')!)
  const dash = dashNums(p.style.strokeDasharray)
  if (dash.length === 2) return null
  const k = dash.length ? dash[2] / Math.hypot(x2 - x1, y2 - y1) : 1
  return { x1, y1, x2: x1 + (x2 - x1) * k, y2: y1 + (y2 - y1) * k, color: fillOf(p, 'stroke'), width: px(p.style.strokeWidth) }
}

/** plotly's shapes, in paint order: `layer-below` and the subplot's layer, then `layer-above`. */
function shapesFromPlotly(root: Element): Comparable['shapes'] {
  const num = (el: Element, attr: string) => parseFloat(el.getAttribute(attr)!)
  const draw = (layer: string) => Array.from(root.querySelectorAll<SVGPathElement>(`${layer} > .shapelayer path[data-index]`), p => {
    const clipId = /url\(["']?[^#]*#([^"')]+)/.exec(p.closest('.shape-group')!.getAttribute('clip-path') ?? '')?.[1]
    const rect = clipId ? root.querySelector(`[id="${clipId}"] > rect`) : null
    if (clipId && !rect) throw new Error(`no clip rect for ${clipId}`)
    return shapeC({
      d: p.getAttribute('d')!,
      clip: rect && { x: num(rect, 'x'), y: num(rect, 'y'), width: num(rect, 'width'), height: num(rect, 'height') },
      fill: fillOf(p),
      stroke: fillOf(p, 'stroke'),
      strokeWidth: px(p.style.strokeWidth),
      dash: dashNums(p.style.strokeDasharray),
      opacity: +p.style.opacity,
    })
  })
  return { below: [...draw('.layer-below'), ...draw('.layer-subplot')], above: draw('.layer-above') }
}

/** plotly's images, by layer (`images/draw.ts`). */
function imagesFromPlotly(root: Element): Comparable['images'] {
  const num = (el: Element, attr: string) => parseFloat(el.getAttribute(attr)!)
  const draw = (layer: string) => Array.from(root.querySelectorAll(`${layer} > .imagelayer image`), img => {
    const clipId = /url\(["']?[^#]*#([^"')]+)/.exec(img.getAttribute('clip-path') ?? '')?.[1]
    const rect = clipId ? root.querySelector(`[id="${clipId}"] > rect`) : null
    if (clipId && !rect) throw new Error(`no clip rect for ${clipId}`)
    return {
      href: img.getAttribute('href') ?? img.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ?? '',
      x: num(img, 'x'),
      y: num(img, 'y'),
      width: num(img, 'width'),
      height: num(img, 'height'),
      preserveAspectRatio: img.getAttribute('preserveAspectRatio') ?? '',
      opacity: num(img, 'opacity'),
      clip: rect && { x: num(rect, 'x'), y: num(rect, 'y'), width: num(rect, 'width'), height: num(rect, 'height') },
    }
  })
  return { belowPaper: draw('.layer-below'), belowAxes: draw('.layer-subplot'), above: draw('.layer-above') }
}

/** plotly's `text.gtitle` (`drawMainTitle`). */
function mainTitleFromPlotly(root: Element): MainTitleC | null {
  const t = root.querySelector('.infolayer text.gtitle') as SVGTextElement | null
  if (!t || !t.textContent) return null
  return {
    lines: lines(t),
    x: px(t.getAttribute('x')),
    y: px(t.getAttribute('y')),
    dy: t.getAttribute('dy') ?? '',
    anchor: t.getAttribute('text-anchor') ?? '',
    fontSize: px(t.style.fontSize),
    color: normColor(t.style.fill),
  }
}

const opacityOf = (el: Element | null) => parseFloat((el as SVGElement | null)?.style.opacity || '1')
const attr = (el: Element | null, name: string) => px(el?.getAttribute(name))

/** plotly's legend (`g.legend` in the info layer): translates of `g.legend` / `g.groups` / `g.traces`,
 *  text + symbol attributes, `rect.legendtoggle` / `rect.bg`, and `_fullLayout.legend._width` /
 *  `_effHeight` for the box. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function legendScroll(gd: any, lg: Element, [x, y]: Pt): LegendC['scroll'] {
  const box = (r: Element): Box => ({ x: x + attr(r, 'x'), y: y + attr(r, 'y'), width: attr(r, 'width'), height: attr(r, 'height') })
  const bar = box(lg.querySelector('rect.scrollbar')!)
  if (!bar.height) return null
  return { bar, clip: box((gd as Element).querySelector(`[id="legend${gd._fullLayout._uid}"] > rect`)!) }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function legendFromPlotly(gd: any): LegendC | null {
  const root: Element = gd
  const lg = root.querySelector('.infolayer g.legend')
  const fl = gd._fullLayout
  if (!lg || !fl.showlegend) return null
  const [lx, ly] = translateOf(lg)
  const bg = lg.querySelector('rect.bg') as SVGRectElement
  const bgW = px(bg.style.strokeWidth)
  const items = Array.from(lg.querySelectorAll('g.traces')).map(tr => {
    const [gx, gy] = translateOf(tr.parentElement)
    const [tx, ty] = translateOf(tr)
    const ox = lx + gx + tx
    const oy = ly + gy + ty
    const text = tr.querySelector('text.legendtext') as SVGTextElement
    const lineEl = tr.querySelector('g.legendlines path') as SVGPathElement | null
    const pt = tr.querySelector('g.legendpoints path.scatterpts') as SVGPathElement | null
    const barEl = tr.querySelector('g.legendpoints path.legendundefined') as SVGPathElement | null
    const sampleEl = tr.querySelector('g.legendpoints g.pointtext text') as SVGTextElement | null
    const hit = tr.querySelector('rect.legendtoggle')
    const fillEl = tr.querySelector('g.legendfill path') as SVGPathElement | null
    let fill: LegendItemC['fill'] = null
    if (fillEl) {
      const m = /^M([-\d.]+),([-\d.]+)h([-\d.]+)v([-\d.]+)h-[\d.]+z$/.exec(fillEl.getAttribute('d') ?? '')
      if (!m) throw new Error(`unexpected legend fill ${fillEl.getAttribute('d')}`)
      fill = { x: ox + parseFloat(m[1]), y: oy + parseFloat(m[2]), width: parseFloat(m[3]), height: parseFloat(m[4]), color: fillOf(fillEl) }
    }
    let line: LegendItemC['line'] = null
    if (lineEl) {
      const m = /^M([-\d.]+),([-\d.]+)h([-\d.]+)$/.exec(lineEl.getAttribute('d') ?? '')
      if (!m) throw new Error(`unexpected legend line ${lineEl.getAttribute('d')}`)
      const x1 = ox + parseFloat(m[1])
      line = { x1, x2: x1 + parseFloat(m[3]), y: oy + parseFloat(m[2]), color: fillOf(lineEl, 'stroke'), width: px(lineEl.style.strokeWidth), dash: dashNums(lineEl.style.strokeDasharray) }
    }
    let marker: LegendItemC['marker'] = null
    if (pt) {
      const [mx, my] = translateOf(pt)
      const lw = px(pt.style.strokeWidth)
      marker = { x: ox + mx, y: oy + my, r: plotlyMarkerShape(pt), color: fillOf(pt), opacity: opacityOf(pt), lineColor: lw ? fillOf(pt, 'stroke') : null, lineWidth: lw }
    }
    let bar: LegendItemC['bar'] = null
    if (barEl) {
      const [bx, by] = translateOf(barEl)
      if (barEl.getAttribute('d') !== 'M6,6H-6V-6H6Z') throw new Error(`unexpected legend bar ${barEl.getAttribute('d')}`)
      const sw = px(barEl.style.strokeWidth)
      bar = { x: ox + bx - 6, y: oy + by - 6, width: 12, height: 12, ...fillFromDom(barEl, [ox + bx, oy + by]), stroke: sw ? normColor(barEl.style.stroke) : null, strokeWidth: sw }
    }
    return {
      name: text.textContent ?? '',
      lines: lines(text),
      x: ox,
      y: oy,
      text: { x: ox + attr(text, 'x'), y: oy + attr(text, 'y') },
      fontSize: px(text.style.fontSize),
      color: normColor(text.style.fill),
      opacity: opacityOf(tr),
      symbolOpacity: opacityOf(tr.querySelector('g.layers')),
      fill,
      line,
      marker,
      bar,
      sample: sampleEl && pointTextFromPlotly(sampleEl, [ox, oy]),
      hit: { x: ox + attr(hit, 'x'), y: oy + attr(hit, 'y'), width: attr(hit, 'width'), height: attr(hit, 'height') },
    }
  })
  return {
    box: { x: lx, y: ly, width: fl.legend._width, height: fl.legend._effHeight },
    bg: {
      x: lx + attr(bg, 'x'),
      y: ly + attr(bg, 'y'),
      width: attr(bg, 'width'),
      height: attr(bg, 'height'),
      fill: fillOf(bg),
      stroke: bgW ? normColor(bg.style.stroke) : null,
      strokeWidth: bgW,
    },
    items,
    scroll: legendScroll(gd, lg, [lx, ly]),
  }
}

/** A circle marker's radius, or another symbol's path (as plotly draws it). */
/** (A circle's radius rounded as plotly's path, `round(r, 2)`.) */
function markerShape(symbol: MarkerSymbol, r: number): number | string {
  return symbolPath(symbol, r) ?? Math.round(r * 100) / 100
}

/** A plotly marker's radius (its circle path, `M<r>,0A…`), or its path. */
function plotlyMarkerShape(p: Element): number | string {
  const d = p.getAttribute('d')!
  const circle = /^M([\d.]+),0A/.exec(d)
  return circle ? parseFloat(circle[1]) : d
}
