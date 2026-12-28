/**
 * `layout.annotations`: text boxes on the axes or in paper coordinates, optionally with a plain line
 * to the point they label.
 *
 * Source (tripwire rule): plotly `src/components/annotations/` — `defaults.ts`,
 * `common_defaults.ts`, `calc_autorange.ts#calcAxisExpansion`, `draw.ts#drawRaw`
 * (`drawGraphicalElements`, `drawArrow`), `draw_arrow_head.ts` (`standoff`).
 *
 * Not covered (callers reject them): arrowheads (`arrowhead` other than 0, unless the arrow is transparent), `arrowside` /
 * `startstandoff`, fixed `width` / `height`, `clicktoshow`, `* domain` refs, links,
 * editing. Unlike plotly, an annotation without a usable `x` and `y` isn't drawn
 * (plotly centers it), and one with neither `text` nor a line is blank (plotly writes "new text").
 */
import { defined } from '../core/defined'
import { findExtremes, type AxisKind, type Extremes } from './autorange'
import { rotateBox, type LabelRotation } from './axisLabels'
import { contrast, DEFAULT_LINE, opacity, rgbOf, toRgbString } from '../core/color'
import { loneLabel, type LoneLabel } from './hoverLabels'
import type { MeasureText } from './legend'
import type { PlotSize } from './margins'
import { letterOf, type AnnotationLayout, type AxisId, type HoverLabel, type XAxisId, type YAxisId } from './schema'
import { paperPosition, type PositionRef, type ToCalc } from './shapes'
import { textBox, type TextBox } from './text'

const { PI, abs, cos, hypot, max, min, round, sin } = Math

type Letter = 'x' | 'y'
interface Font { family: string, size: number, color: string }

/** One axis's share of an annotation's placement. Pixels run right / down. */
interface Placement {
  ref: PositionRef
  /** In calc units, or plot-area fraction for `'paper'`. */
  v: number
  shift: number
  /** Extent of the text box, as rotated. */
  size: number
  /** From the position (or the line's far end) to the text box's center, without `shift`. */
  textShift: number
  /** The line's text end: pixels from the position, or a position of its own on the axis. */
  tail: { ref: 'pixel' | 'axis', v: number } | null
}

export interface ResolvedAnnotation {
  /** Index in `layout.annotations`. */
  i: number
  x: Placement
  y: Placement
  opacity: number
  box: TextBox
  /** Outer size of the text box, before rotation. */
  width: number
  height: number
  /** Degrees, clockwise about the box's center. */
  angle: number
  align: 'left' | 'center' | 'right'
  font: Font
  bg: string
  border: { color: string, width: number, pad: number }
  /** `drawn: false`: a head (`arrowhead` other than 0) on a transparent arrow, which nothing of shows (plotly hides
   *  one shorter than its head with dashes); it only pads the autoranges. */
  arrow: { color: string, width: number, size: number, standoff: number, drawn: boolean } | null
  captureEvents: boolean
  hovertext: string
  hoverlabel: NonNullable<AnnotationLayout['hoverlabel']> | undefined
}

export interface AnnotationScene {
  i: number
  /** The text box's top left corner; `bg` and `text` are relative to it. */
  x: number
  y: number
  /** Turns the text box. */
  rotate: LabelRotation | null
  opacity: number
  bg: { x: number, y: number, width: number, height: number, fill: string, stroke: string, strokeWidth: number }
  text: { lines: string[], x: number, y: number, anchor: 'start' | 'middle' | 'end', font: Font }
  /** From the text box's edge to the labeled point. */
  arrow: { x1: number, y1: number, x2: number, y2: number, color: string, width: number } | null
  /** Takes pointer events (`captureevents`, on by default with `hovertext`). */
  captureEvents: boolean
  /** The `hovertext` label. */
  hover: LoneLabel | null
}

/** plotly: draw.ts `shiftFraction` — `fraction` resolves an `'auto'` anchor. */
function shiftFraction(fraction: number, anchor: string): number {
  const a = anchor !== 'auto' ? anchor : fraction < 1 / 3 ? 'left' : fraction > 2 / 3 ? 'right' : 'center'
  return a === 'left' || a === 'top' ? 0.5 : a === 'right' || a === 'bottom' ? -0.5 : 0
}

/** plotly's attribute defaults, for what's unset (`fullAnnotation` in events). */
export const ANNOTATION_DEFAULTS = {
  visible: true,
  text: '',
  textangle: 0,
  opacity: 1,
  align: 'center',
  bgcolor: 'rgba(0,0,0,0)',
  bordercolor: 'rgba(0,0,0,0)',
  borderpad: 1,
  borderwidth: 1,
  showarrow: true,
  xanchor: 'auto',
  yanchor: 'auto',
  xshift: 0,
  yshift: 0,
} as const

export function resolveAnnotations(annotations: readonly AnnotationLayout[], opts: {
  toCalc: Record<AxisId, ToCalc>
  dfltXRef: XAxisId
  dfltYRef: YAxisId
  font: Font
  dfltLineColor: string
  measure: MeasureText
}): ResolvedAnnotation[] {
  const { toCalc, dfltXRef, dfltYRef, font: layoutFont, dfltLineColor, measure } = opts
  return annotations.flatMap((input, i) => {
    if (input.visible === false) return []
    const a = { ...ANNOTATION_DEFAULTS, xref: dfltXRef, yref: dfltYRef, ...defined(input), textangle: Number(input.textangle ?? ANNOTATION_DEFAULTS.textangle) }
    const font = { ...layoutFont, ...defined(a.font) }
    // plotly's default text with a line is a space (a small, blank box)
    const text = input.text ?? (a.showarrow ? ' ' : '')
    const box = text ? textBox(text, font, measure) : { width: 0, height: 0, ascent: 0, lines: [''] }
    const border = { color: a.bordercolor, width: a.borderwidth, pad: a.borderpad }
    const edge = 2 * (border.width + border.pad)
    const arrow = a.showarrow
    const [width, height] = [round(box.width + edge), round(box.height + edge)]
    const place = (letter: Letter): Placement | null => {
      const isX = letter === 'x'
      const ref = isX ? a.xref : a.yref
      if (ref !== 'paper' && ref.charAt(0) !== letter) return null
      const convert = ref === 'paper' ? paperPosition : toCalc[ref]
      const v = convert(isX ? a.x : a.y)
      if (v === undefined) return null
      // the box's width and height along this axis, signed
      const theta = (a.textangle - (isX ? 0 : 90)) * PI / 180
      const [w, h] = a.textangle ? [width * cos(theta), height * sin(theta)] : isX ? [width, 0] : [0, -height]
      const size = abs(w) + abs(h)
      const fraction = arrow || ref !== 'paper' ? 0.5 : isX ? v : 1 - v
      let tail: Placement['tail'] = null
      if (arrow) {
        const onAxis = ref !== 'paper' && (isX ? a.axref : a.ayref) === ref
        const end = isX ? a.ax : a.ay
        const t = onAxis ? convert(end) : Number(end ?? (isX ? -10 : -30))
        if (t === undefined || !isFinite(t)) return null
        tail = { ref: onAxis ? 'axis' : 'pixel', v: t }
      }
      return {
        ref,
        v,
        shift: isX ? a.xshift : -a.yshift,
        size,
        // with a line, the box turns about its anchor point; without, anchors are the turned box's
        textShift: arrow
          ? w * shiftFraction(0.5, a.xanchor) - h * shiftFraction(0.5, a.yanchor)
          : size * shiftFraction(fraction, isX ? a.xanchor : a.yanchor),
        tail,
      }
    }
    const [x, y] = [place('x'), place('y')]
    if (!x || !y) return []
    const borderShows = opacity(border.color) > 0
    return [{
      i,
      x,
      y,
      opacity: a.opacity,
      box,
      width,
      height,
      angle: a.textangle,
      align: a.align,
      font,
      bg: a.bgcolor,
      border,
      arrow: arrow
        ? {
          color: a.arrowcolor ?? (borderShows ? border.color : dfltLineColor),
          width: a.arrowwidth ?? ((borderShows && border.width) || 1) * 2,
          size: a.arrowsize ?? 1,
          standoff: a.standoff ?? 0,
          drawn: (a.arrowhead ?? 1) === 0 || a.arrowcolor === undefined || opacity(a.arrowcolor) !== 0,
        }
        : null,
      captureEvents: a.captureevents ?? !!a.hovertext,
      hovertext: a.hovertext ?? '',
      hoverlabel: a.hoverlabel,
    }]
  })
}

/** What the annotations on axis `id` add to its autorange: their text boxes and line ends. */
export function annotationExtremes(annotations: readonly ResolvedAnnotation[], id: AxisId, kind: AxisKind): Extremes[] {
  const letter = letterOf(id)
  return annotations.filter(a => a[letter].ref === id).map(a => {
    const { v, shift, size, textShift, tail } = a[letter]
    /** Pads for a point whose mark spans `half` px each way around `offset` px from it. */
    const pads = (spans: { offset: number, half: number }[]) => {
      const right = max(...spans.map(s => s.half + s.offset))
      const left = max(...spans.map(s => s.half - s.offset))
      // values grow rightwards / upwards
      return letter === 'x' ? { ppadMax: right, ppadMin: left } : { ppadMax: left, ppadMin: right }
    }
    // plotly reserves room for an arrowhead even with `arrowhead: 0`
    const head = { offset: shift, half: a.arrow ? 3 * a.arrow.size * a.arrow.width : 0 }
    if (tail?.ref === 'axis') {
      const headExt = findExtremes([v], pads([head]), kind)
      const textExt = findExtremes([tail.v], pads([{ offset: textShift + shift, half: size / 2 }, { offset: shift, half: 0 }]), kind)
      return { min: [...headExt.min, ...textExt.min], max: [...headExt.max, ...textExt.max] }
    }
    const toTail = tail?.v ?? 0
    return findExtremes([v], pads([{ offset: toTail + textShift + shift, half: size / 2 }, head, { offset: toTail + shift, half: 0 }]), kind)
  })
}

interface Pt { x: number, y: number }

/** The corners of a box `width` × `height` turned `angle` degrees about its center `c`, in order. */
function corners(c: Pt, width: number, height: number, angle: number): Pt[] {
  const [s, k] = [sin(angle * PI / 180), cos(angle * PI / 180)]
  return [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([i, j]) => {
    const [dx, dy] = [i * width / 2, j * height / 2]
    return angle ? { x: c.x + dx * k - dy * s, y: c.y + dx * s + dy * k } : { x: c.x + dx, y: c.y + dy }
  })
}

/** plotly: lib/geometry2d.ts#segmentsIntersect */
function intersection(a: Pt, b: Pt, c: Pt, d: Pt): Pt | null {
  const [abx, aby, acx, acy, cdx, cdy] = [b.x - a.x, b.y - a.y, c.x - a.x, c.y - a.y, d.x - c.x, d.y - c.y]
  const det = abx * cdy - cdx * aby
  if (det === 0) return null
  const t = (acx * cdy - cdx * acy) / det
  const u = (acx * aby - abx * acy) / det
  return u < 0 || u > 1 || t < 0 || t > 1 ? null : { x: a.x + abx * t, y: a.y + aby * t }
}

/** plotly: draw.ts `drawArrow` — the line from the edge of the text box (its corners, in order) to `head`, or `null` when `head` is
 *  inside the box (or closer than `standoff`). */
function arrowLine(head: Pt, tail: Pt, box: Pt[], standoff: number): { x1: number, y1: number, x2: number, y2: number } | null {
  const edges = box.map((c, i) => [c, box[(i + 1) % 4]] as const)
  const far = { x: head.x + 1e6, y: head.y + 1e6 }
  if (edges.filter(([c, d]) => intersection(head, far, c, d)).length % 2) return null
  let start = tail
  for (const [c, d] of edges) start = intersection(start, head, c, d) ?? start
  const length = hypot(head.x - start.x, head.y - start.y)
  if (length < standoff) return null
  const k = length ? standoff / length : 0
  return { x1: start.x, y1: start.y, x2: head.x - (head.x - start.x) * k, y2: head.y - (head.y - start.y) * k }
}

/** An axis as drawn: calc units → absolute pixels, and its range (`Mapped` in `scene.ts`). */
export interface DrawnAxis { abs: (v: number) => number, range: readonly [number, number] }

const clamp = (v: number, lo: number, hi: number) => max(lo, min(hi, v))

export function layoutAnnotations(annotations: readonly ResolvedAnnotation[], opts: {
  axes: Record<AxisId, DrawnAxis>
  gs: PlotSize
  size: { width: number, height: number }
  hoverlabel: HoverLabel | undefined
  measure: MeasureText
  /** `layout.annotationoverlap: 'hide'`: each annotation's `priority` (by index), and `others` that take part
   *  (stack totals; bar labels, with `layout.bartextpriority`): their boxes and priorities (`unless`: by index in
   *  `others`). `othersKept`: which box each of those keeps (`keepClear`). */
  hideOverlaps?: { priority: (i: number) => number, others?: readonly Overlapping[] }
}): { annotations: AnnotationScene[], othersKept: (number | null)[] } {
  const { axes, gs, size, hoverlabel, measure, hideOverlaps } = opts
  const offscreen = ({ ref, v, tail }: Placement) => {
    if (ref === 'paper') return false
    const { range: [r0, r1] } = axes[ref]
    const outside = (p: number) => { const f = (p - r0) / (r1 - r0); return f < 0 || f > 1 }
    return outside(v) && (tail?.ref !== 'axis' || outside(tail.v))
  }
  /** Pixel positions along one axis: the point, the line's text end, and the text's center. */
  const along = (letter: Letter, p: Placement) => {
    const paperLength = letter === 'x' ? size.width : size.height
    const base = p.ref !== 'paper' ? axes[p.ref].abs(p.v) : letter === 'x' ? gs.l + gs.w * p.v : gs.t + gs.h * (1 - p.v)
    if (!p.tail) return { head: base, tail: base, text: base + p.textShift + p.shift }
    const head = p.ref === 'paper' ? clamp(base, 1, paperLength - 1) : base
    let tail = p.tail.ref === 'axis' && p.ref !== 'paper' ? axes[p.ref].abs(p.tail.v) : base + p.tail.v
    let text = tail + p.textShift
    if (p.tail.ref === 'pixel') {
      // plotly keeps a pixel-placed text at least partly on the paper
      const before = -max(tail - 3, text)
      const after = min(tail + 3, text) - paperLength
      const move = before > 0 ? before : after > 0 ? -after : 0
      tail += move
      text += move
    }
    return { head: head + p.shift, tail: tail + p.shift, text: text + p.shift }
  }
  const laid = annotations.flatMap(a => {
    if (offscreen(a.x) || offscreen(a.y)) return []
    const [px, py] = [along('x', a.x), along('y', a.y)]
    const { border, box, font } = a
    const bg = {
      x: border.width / 2,
      y: border.width / 2,
      width: a.width - border.width,
      height: a.height - border.width,
      fill: a.bg,
      stroke: border.color,
      strokeWidth: border.width,
    }
    const [x, y] = [round(px.text - a.width / 2), round(py.text - a.height / 2)]
    const rotate = a.angle ? { angle: a.angle, cx: px.text, cy: py.text } : null
    const inset = border.width + border.pad
    const line = !a.arrow?.drawn ? null : arrowLine({ x: px.head, y: py.head }, { x: px.tail, y: py.tail }, corners({ x: px.text, y: py.text }, bg.width, bg.height, a.angle), a.arrow.standoff)
    let hover: LoneLabel | null = null
    if (a.hovertext) {
      // plotly: common_defaults.ts — the annotation's `hoverlabel`, then the layout's; the box's color, opaque
      const own = a.hoverlabel
      const fill = own?.bgcolor ?? hoverlabel?.bgcolor ?? (opacity(a.bg) ? toRgbString({ ...rgbOf(a.bg), a: 1 }) : DEFAULT_LINE)
      const stroke = own?.bordercolor ?? hoverlabel?.bordercolor ?? contrast(fill)
      const font = { ...defined(hoverlabel?.font), ...defined(own?.font) }
      const [left, top] = [x + bg.x, y + bg.y]
      const painted = rotateBox({ left, right: left + bg.width, top, bottom: top + bg.height }, rotate)
      hover = loneLabel({
        x0: painted.left,
        x1: painted.right,
        y: (painted.top + painted.bottom) / 2,
        text: a.hovertext,
        fill,
        stroke,
        font,
      }, size.width, measure)
    }
    // what shows: the box, or (with neither a background nor a border) just the text
    const shown = opacity(a.bg) || (border.width && opacity(border.color)) ? 0 : inset
    const footprint = rotateBox({ left: x + shown, right: x + a.width - shown, top: y + shown, bottom: y + a.height - shown }, rotate)
    const scene: AnnotationScene = {
      i: a.i,
      x,
      y,
      rotate,
      opacity: a.opacity,
      bg,
      text: {
        lines: box.lines,
        x: inset + box.width * { left: 0, center: 0.5, right: 1 }[a.align],
        y: inset + box.ascent,
        anchor: ({ left: 'start', center: 'middle', right: 'end' } as const)[a.align],
        font,
      },
      arrow: line && { ...line, color: a.arrow!.color, width: a.arrow!.width },
      captureEvents: a.captureEvents,
      hover,
    }
    return [{ scene, footprint }]
  })
  if (!hideOverlaps) return { annotations: laid.map(l => l.scene), othersKept: [] }
  const others = (hideOverlaps.others ?? []).map(o => o.unless === undefined ? o : { ...o, unless: o.unless + laid.length })
  const kept = keepClear([...laid.map(l => ({ box: l.footprint, priority: hideOverlaps.priority(l.scene.i) })), ...others])
  return { annotations: laid.filter((_, k) => kept[k] !== null).map(l => l.scene), othersKept: kept.slice(laid.length) }
}

type Footprint = ReturnType<typeof rotateBox>

/** Something `annotationoverlap: 'hide'` weighs against the annotations: its box, and priority; smaller boxes it
 *  could shrink to, before it gives way (bar labels, with `bartextminsize`), largest first; and `unless`, an earlier
 *  item (by index) that stands in for it, which it's weighed after, and gives way to when that one's kept (a stack's
 *  only segment's label, to the stack's total). */
export interface Overlapping { box: Footprint, priority: number, smaller?: readonly Footprint[], unless?: number }

/**
 * `layout.annotationoverlap: 'hide'` (pltly's; plotly draws them all): from the highest `priority` down (ties: the
 * earlier item first: annotations, in order, then the others), each item is kept unless it overlaps one already
 * kept, or kept at the largest of its `smaller` boxes that doesn't. An item with `unless` is weighed at the lower of
 * its priority and that item's, after it, and gives way if it's kept. Only an annotation's text (or its box, when
 * that has a background or border) counts, not lines to points. Each item's result: `null` if it gives way, else
 * which box it keeps (0: its own, `j + 1`: `smaller[j]`).
 */
function keepClear(items: readonly Overlapping[]): (number | null)[] {
  const weight = (k: number) => { const u = items[k].unless; return u === undefined ? items[k].priority : min(items[k].priority, items[u].priority) }
  const order = items.map((_, k) => k).sort((p, q) => weight(q) - weight(p) || p - q)
  const kept: Footprint[] = []
  const keep: (number | null)[] = items.map(() => null)
  const clear = (b: Footprint) => !kept.some(o => b.left < o.right && o.left < b.right && b.top < o.bottom && o.top < b.bottom)
  for (const k of order) {
    const u = items[k].unless
    if (u !== undefined && keep[u] !== null) continue
    const boxes = [items[k].box, ...items[k].smaller ?? []]
    const j = boxes.findIndex(clear)
    if (j < 0) continue
    kept.push(boxes[j])
    keep[k] = j
  }
  return keep
}
