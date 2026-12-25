/**
 * Tick label placement for one axis (pure): anchor points, `text-anchor`, rotation (explicit
 * `tickangle`, or plotly's automatic rotation when labels would overlap), labels hidden for
 * overflowing the figure, the labels' bounding boxes, and what they need from the margins
 * (`automargin`), plus the axis title's nudge away from the labels.
 *
 * Provenance (tripwire rule; paths in the `runsascoded/plotly.js` fork's `src/`):
 * - `plots/cartesian/axes.ts#makeLabelFns`: `xFn`/`yFn` (incl. the ±90° `ff`/`xQ` shifts, which follow
 *   the `tickangle` *attribute*, not an auto angle), `anchorFn`, `heightFn`; outside labels only, at
 *   the bottom (x) or on either side (y).
 * - `axes.ts#drawLabels`: `positionLabels` (the `translate · rotate(angle, xFn, yFn − size/2) ·
 *   translate(0, anchorHeight)` transform), `fixLabelOverlaps` (auto angle: the first of
 *   `autotickangles` whose cosine fits the tick spacing, applied only if neighbours' unrotated boxes
 *   plus a 2px gap intersect), `_adjustTickLabelsOverflow` (`ticklabeloverflow: 'hide past div'`),
 *   and the redraw rule that keeps a 90° auto angle during automargin redraws.
 * - `axes.ts#calcLabelLevelBbox` (union of the visible labels' boxes), the automargin push in
 *   `axes.ts#drawOne` (`_depth`, the `l`/`r` or `t`/`b` label overhang), `approxTitleDepth`;
 *   `axes.ts#drawTitle`'s distance from the axis (with or without `title.standoff`).
 * - `components/titles/index.ts#draw` `scootTitle`: an axis title moves away from labels it overlaps
 *   (2px pad, none with `title.standoff`), at most to the figure edge.
 * - `lib/index.ts#bBoxIntersect`; `components/drawing/index.ts#bBox` semantics: a label's box is its
 *   text box (advance width × font ascent + descent, per line) through the label's transform, then
 *   axis-aligned (what Chrome's `getBoundingClientRect` gives; see `measure.ts`).
 */
import type { MeasureText } from './legend'
import type { MarginPush } from './margins'
import { LINE_SPACING, measureLine } from './text'

const { abs, cos, max, min, PI, sin, sqrt } = Math

// plotly: src/constants/alignment.ts
const MID_SHIFT = 0.35
const CAP_SHIFT = 0.7
/** plotly: plots/cartesian/layout_attributes.ts `autotickangles` default. */
export const DEFAULT_AUTOTICKANGLES = [0, 30, 90]

export interface Box { left: number, top: number, right: number, bottom: number }

export interface LabelRotation { angle: number, cx: number, cy: number }

export interface PlacedLabel {
  /** Text anchor (SVG `x`/`y` of the `<text>`, incl. any multi-line shift), absolute, before rotation. */
  x: number
  y: number
  anchor: 'start' | 'middle' | 'end'
  lines: string[]
  /** Its font size (the axis's, but for log axes' small digits). */
  size: number
  /** SVG `rotate(angle, cx, cy)` applied to the text, or `null`. */
  rotate: LabelRotation | null
  /** Axis-aligned bounding box of the (rotated) text, absolute. */
  box: Box
  /** Hidden by `ticklabeloverflow` (plotly `display: none`). */
  hidden: boolean
}

export interface TickLabelInput {
  /** Pixel position along the axis, absolute (`_offset + l2p`). */
  pos: number
  /** Pixel position relative to the axis offset (plotly `ax.l2p`). */
  rel: number
  /** Tick value (linear space). */
  value: number
  lines: string[]
  /** Its own font size and shift, px (log axes; plotly `tickText`'s `fontSize`, `dx`, `dy`). */
  style?: { size: number, dx: number, dy: number }
}

export interface PlaceLabelsInput {
  side: AxisSide
  labels: TickLabelInput[]
  font: { family: string, size: number }
  /** plotly `mainLinePositionShift`: the axis line's position. */
  mainLinePos: number
  /** plotly `makeLabelFns`' `labelStandoff`. */
  labelStandoff: number
  /** The `tickangle` attribute (`'auto'` default). */
  tickangle: number | 'auto'
  /** x axes with `tickangle: 'auto'` (plotly doesn't coerce it for y axes). */
  autotickangles: number[] | null
  /** plotly `ax._m` (pixels per unit). */
  m: number
  /** plotly `ticklabeloverflow`: `'allow'` on category axes, else `'hide past div'`. */
  overflow: 'allow' | 'hide past div'
  paper: { width: number, height: number }
  /** Keep this angle without re-checking overlaps (plotly: automargin redraw after a 90° angle). */
  keepAngle: number | null
}

export interface PlacedLabels {
  labels: PlacedLabel[]
  /** The angle the labels were drawn at (plotly `ax._tickAngles[cls]`). */
  angle: number
}

/** plotly: lib/index.ts#bBoxIntersect */
function bBoxIntersect(a: Box, b: Box, pad = 0): boolean {
  return a.left <= b.right + pad && b.left <= a.right + pad && a.top <= b.bottom + pad && b.top <= a.bottom + pad
}

/** A text's box (all lines), before its transform. `x`/`y`: first line's anchor/baseline. */
export function textBox(lines: string[], x: number, y: number, anchor: 'start' | 'middle' | 'end', font: { family: string, size: number }, measure: MeasureText): Box {
  let left = Infinity
  let right = -Infinity
  let ascent = 0.8 * font.size
  let descent = 0.2 * font.size
  lines.forEach((line, i) => {
    const m = measureLine(line, font, measure)
    if (i === 0) {
      ascent = m.ascent ?? ascent
      descent = m.descent ?? descent
    }
    const l = anchor === 'start' ? x : anchor === 'middle' ? x - m.width / 2 : x - m.width
    left = min(left, l)
    right = max(right, l + m.width)
  })
  return { left, right, top: y - ascent, bottom: y + (lines.length - 1) * LINE_SPACING * font.size + descent }
}

/** Axis-aligned box of `b` rotated by `angle` degrees (SVG `rotate`, clockwise) about `(cx, cy)`. */
export function rotateBox(b: Box, r: LabelRotation | null): Box {
  if (!r) return b
  const a = r.angle * PI / 180
  const c = cos(a)
  const s = sin(a)
  const pts = [[b.left, b.top], [b.right, b.top], [b.left, b.bottom], [b.right, b.bottom]]
    .map(([x, y]) => [r.cx + (x - r.cx) * c - (y - r.cy) * s, r.cy + (x - r.cx) * s + (y - r.cy) * c])
  const xs = pts.map(p => p[0])
  const ys = pts.map(p => p[1])
  return { left: min(...xs), right: max(...xs), top: min(...ys), bottom: max(...ys) }
}

/** Where an axis's labels and title go: x axes at the bottom, y axes on either side. */
export type AxisSide = 'bottom' | 'left' | 'right'

const OPPOSITE = { bottom: 'top', left: 'right', right: 'left' } as const

/**
 * plotly: axes.ts#makeLabelFns, outside labels, no `ticklabelposition` / `ticklabelshift` /
 * `ticklabelstandoff`. `attrAngle` is the `tickangle` attribute (the ±90° shifts key off it, even
 * when an auto angle is applied).
 */
function labelFns(side: AxisSide, shift: number, labelStandoff: number, attrAngle: number | 'auto') {
  const isNum = typeof attrAngle === 'number'
  if (side === 'bottom') {
    // endSide (bottom, outside): flipIt = 1
    const y0 = shift + labelStandoff
    let ff = 1
    let xQ = 0
    if (isNum && abs(attrAngle) === 90) {
      ff = attrAngle === -90 ? CAP_SHIFT : 0.5
      xQ = (MID_SHIFT / 2) * (attrAngle / 90)
    }
    return {
      xFn: (fs: number) => xQ * fs,
      yFn: (fs: number) => y0 + fs * ff,
      anchorFn: (a: number): PlacedLabel['anchor'] => (!a || a === 180) ? 'middle' : a < 0 ? 'end' : 'start',
      heightFn: (a: number, h: number) => (a < -60 || a > 60) ? -0.5 * h : 0,
    }
  }
  const flip = side === 'left' ? 1 : -1
  let ff = 0
  if (isNum && abs(attrAngle) === 90) ff = attrAngle === -90 * flip ? CAP_SHIFT : 0.5
  return {
    xFn: (fs: number) => shift - (labelStandoff + fs * ff) * flip,
    yFn: (fs: number) => fs * MID_SHIFT,
    anchorFn: (a: number): PlacedLabel['anchor'] => abs(a) === 90 ? 'middle' : side === 'left' ? 'end' : 'start',
    heightFn: (a: number, h: number) => a * flip < -30 ? -h : a * flip < 30 ? -0.5 * h : 0,
  }
}

/**
 * Place an axis's tick labels. plotly: axes.ts#drawLabels (`positionLabels`, `fixLabelOverlaps`,
 * `_adjustTickLabelsOverflow`).
 */
export function placeTickLabels(input: PlaceLabelsInput, measure: MeasureText): PlacedLabels {
  const { side, labels, font, tickangle, paper } = input
  const isX = side === 'bottom'
  const fs = font.size
  const fns = labelFns(side, input.mainLinePos, input.labelStandoff, tickangle)

  const position = (angle: number | 'auto'): PlacedLabel[] => {
    const a = typeof angle === 'number' ? angle : 0
    const anchor = fns.anchorFn(a)
    const placed = labels.map(l => {
      // plotly `transFn`: translate(pos, 0) (x) / translate(0, pos) (y); `labelFns` at the label's own size and shift
      const { size, dx, dy } = l.style ?? { size: fs, dx: 0, dy: 0 }
      const [tx, ty] = isX ? [l.pos, 0] : [0, l.pos]
      const x = tx + dx + fns.xFn(size)
      const y0 = ty + dy + fns.yFn(size)
      const anchorHeight = fns.heightFn(a, (l.lines.length - 1) * LINE_SPACING * size)
      const rotate = a !== 0 ? { angle: a, cx: x, cy: y0 - size / 2 } : null
      const y = y0 + anchorHeight
      const box = rotateBox(textBox(l.lines, x, y, anchor, { family: font.family, size }, measure), rotate)
      return { x, y, anchor, lines: l.lines, size, rotate, box, hidden: false }
    })
    // plotly `_adjustTickLabelsOverflow`, 'hide past div' (the figure bounds)
    if (input.overflow !== 'allow') {
      for (const p of placed) {
        const bb = p.box
        p.hidden = isX
          ? bb.right > paper.width || bb.left < 0
          : bb.bottom > paper.height || bb.top + (tickangle !== 0 ? 0 : p.size / 4) < 0
      }
    }
    return placed
  }

  if (input.keepAngle !== null) return { labels: position(input.keepAngle), angle: input.keepAngle }
  let placed = position(tickangle)
  let autoangle: number | null = null
  if (labels.length && input.autotickangles) {
    const angles = input.autotickangles
    autoangle = angles[0]
    const maxLines = max(1, ...labels.map(l => l.lines.length))
    // unrotated widths (a hidden label measures 0: plotly measures its `display: none` clone)
    const lbb: Box[] = labels.map((l, i) => {
      const w = placed[i].hidden ? 0 : max(...l.lines.map(line => measureLine(line, { family: font.family, size: placed[i].size }, measure).width))
      return { top: 0, bottom: 10, left: l.rel - w / 2, right: l.rel + w / 2 + 2 }
    })
    const n = labels.length
    const tickSpacing = abs((labels[n - 1].value - labels[0].value) * input.m) / (n - 1)
    const adjacent = tickSpacing
    const opposite = fs * 1.25 * maxLines
    const maxCos = adjacent / sqrt(adjacent ** 2 + opposite ** 2)
    const radians = angles.map(d => d * PI / 180)
    let angleRadians = radians.find(r => abs(cos(r)) <= maxCos)
    if (angleRadians === undefined) {
      angleRadians = radians.reduce((cur, next) => abs(cos(cur)) < abs(cos(next)) ? cur : next, radians[0])
    }
    const newAngle = angleRadians * (180 / PI)
    for (let i = 0; i < lbb.length - 1; i++) {
      if (bBoxIntersect(lbb[i], lbb[i + 1])) {
        autoangle = newAngle
        break
      }
    }
    if (autoangle) placed = position(autoangle)
  }
  const angle = autoangle === null ? (typeof tickangle === 'number' ? tickangle : 0) : autoangle
  return { labels: placed, angle }
}

/** plotly: axes.ts#calcLabelLevelBbox — union of the visible labels' boxes; with none, the label
 *  anchor of a zero-size label (`labelFns` at font size 0). */
export function labelLevelBox(placed: PlacedLabel[], side: AxisSide, mainLinePos: number, labelStandoff: number): Box & { width: number, height: number } {
  const visible = placed.filter(p => !p.hidden)
  let b: Box
  if (visible.length) {
    b = {
      left: min(...visible.map(p => p.box.left)),
      right: max(...visible.map(p => p.box.right)),
      top: min(...visible.map(p => p.box.top)),
      bottom: max(...visible.map(p => p.box.bottom)),
    }
  } else {
    const fns = labelFns(side, mainLinePos, labelStandoff, 'auto')
    const x = fns.xFn(0)
    const y = fns.yFn(0)
    b = { left: x, right: x, top: y, bottom: y }
  }
  return { ...b, width: b.right - b.left, height: b.bottom - b.top }
}

const extraLinesOf = (text: string) => (text.match(/<br\s*\/?>/gi) ?? []).length

/** plotly: axes.ts#approxTitleDepth */
export function approxTitleDepth(text: string, fontSize: number, hasStandoff = false): number {
  const extraLines = extraLinesOf(text)
  if (hasStandoff) return fontSize * (CAP_SHIFT + extraLines * LINE_SPACING)
  return extraLines ? fontSize * (extraLines + 1) * LINE_SPACING : fontSize
}

export interface AxisPushInput {
  side: AxisSide
  llbbox: Box & { width: number, height: number }
  /** plotly `axes.getPxPosition`: the plot area's edge on the axis's side. */
  pos: number
  /** That edge, as a fraction of the area inside the margins (the counter axis's `domain`). */
  edge: number
  offset: number
  length: number
  /** `ticklen` when `ticks: 'outside'`, else 0. */
  outsideTickLen: number
  title: { text: string, fontSize: number, standoff?: number } | null
}

/** plotly `ax._titleStandoff` (axes.ts#drawTitle): how far from the axis's edge the title's baseline
 *  is. `depth` is the tick labels' (`title.standoff` counts from there). */
export function titleOffset(side: AxisSide, title: { text: string, fontSize: number, standoff?: number }, axis: { depth: number, linewidth: number | undefined, showticklabels: boolean }): number {
  const { fontSize, standoff } = title
  if (standoff !== undefined) {
    return axis.depth + standoff + fontSize * (side === 'left' ? MID_SHIFT + extraLinesOf(title.text) * LINE_SPACING : CAP_SHIFT)
  }
  const [labeled, bare] = { bottom: [1.5, 0.5], left: [0.5, 0], right: [1, 0.5] }[side]
  return 10 + 1.5 * fontSize + (axis.linewidth ? axis.linewidth - 1 : 0) + fontSize * (axis.showticklabels ? labeled : bare)
}

/** The axis's margin push. plotly: axes.ts#drawOne (`ax.automargin`). */
export function axisMarginPush(a: AxisPushInput): MarginPush {
  const { llbbox, pos } = a
  const push: MarginPush = { x: 0, y: 0, l: 0, r: 0, t: 0, b: 0 }
  const titleDepth = a.title ? approxTitleDepth(a.title.text, a.title.fontSize, a.title.standoff !== undefined) + (a.title.standoff ?? 0) : 0
  if (a.side === 'bottom') {
    push.y = a.edge
    push.b = max(llbbox.width > 0 ? llbbox.bottom - pos : 0, a.outsideTickLen) + titleDepth
    if (llbbox.width > 0) {
      const rExtra = llbbox.right - (a.offset + a.length)
      if (rExtra > 0) { push.xr = 1; push.r = rExtra }
      const lExtra = a.offset - llbbox.left
      if (lExtra > 0) { push.xl = 0; push.l = lExtra }
    }
  } else {
    push.x = a.edge
    const labels = a.side === 'left' ? pos - llbbox.left : llbbox.right - pos
    push[a.side === 'left' ? 'l' : 'r'] = max(llbbox.height > 0 ? labels : 0, a.outsideTickLen) + titleDepth
    if (llbbox.height > 0) {
      const bExtra = llbbox.bottom - (a.offset + a.length)
      if (bExtra > 0) { push.yb = 0; push.b = bExtra }
      const tExtra = a.offset - llbbox.top
      if (tExtra > 0) { push.yt = 1; push.t = tExtra }
    }
  }
  return push
}

/**
 * The axis title's shift away from overlapping labels. plotly: titles/index.ts#draw `scootTitle`
 * (`avoid`; bounded by the figure edge). Returns the `[dx, dy]` translate.
 */
export function titleScoot(side: AxisSide, titleBox: Box, labels: PlacedLabel[], paper: { width: number, height: number }, pad = 2): [number, number] {
  const backside = OPPOSITE[side]
  const shiftSign = side === 'left' ? -1 : 1
  const paperbb: Box = { left: 0, top: 0, right: paper.width, bottom: paper.height }
  const maxshift = shiftSign * (paperbb[side] - titleBox[side])
  let shift = 0
  if (maxshift < 0) {
    shift = maxshift
  } else {
    for (const l of labels) {
      // (hidden labels measure as an empty box far from the plot)
      if (l.hidden) continue
      if (bBoxIntersect(titleBox, l.box, pad)) shift = max(shift, shiftSign * (l.box[side] - titleBox[backside]) + pad)
    }
    shift = min(maxshift, shift)
  }
  if (!(shift > 0 || maxshift < 0)) return [0, 0]
  return side === 'bottom' ? [0, shift] : [shiftSign * shift, 0]
}
