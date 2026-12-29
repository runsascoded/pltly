/**
 * Bar labels (`text` / `texttemplate`): which text, inside or outside, in what font, and the
 * transform that places, shrinks and turns it.
 *
 * Source (tripwire rule): plotly `src/traces/bar/plot.ts` (`appendBarText`, `textfitsInsideBar`,
 * `toMoveInsideBar`, `toMoveOutsideBar`, `getRotatedTextSize`, `getText`, `calcTexttemplate`),
 * `src/traces/bar/style.ts` (`getInsideTextFont`, `getOutsideTextFont`),
 * `src/traces/bar/uniform_text.ts`, `src/lib/index.ts` (`getTextTransform`, `ensureUniformFontSize`).
 *
 * Not covered (callers reject these attributes): `marker.cornerradius`, `insidetextfont` /
 * `outsidetextfont`, per-bar `textposition` / `texttemplate`, log axes.
 */
import { contrast, textShadow } from '../core/color'
import type { MeasureText } from './legend'
import type { BarTrace, Datum, UniformText } from './schema'
import { LINE_SPACING, templateString, textBox } from './text'

const { PI, abs, cos, floor, max, min, sign, sin } = Math

/** plotly: traces/bar/constants.ts */
const TEXTPAD = 3
/** `constraintextto: 'position'`: what an outside label leaves of its position, so neighbors don't touch */
const POSITION_GAP = 3

export interface BarTextFont {
  family: string
  size: number
  color: string
  /** CSS `text-shadow` (`textfont.shadow`). */
  shadow?: string
}

/** A bar's label: drawn at `(0, 0)`, `text-anchor: middle`, under
 *  `translate(x, y) scale(scale) rotate(angle, cx, cy)`. */
export interface BarText {
  /** Index into the trace's data arrays. */
  i: number
  position: 'inside' | 'outside'
  lines: string[]
  font: BarTextFont
  x: number
  y: number
  scale: number
  angle: number
  /** The label's own center, before the transform. */
  cx: number
  cy: number
  /** From the point the label keeps at any `scale` (by its bar's edge, or center) to its center, per unit of `scale`. */
  dx: number
  dy: number
  /** Its box before the transform, as fitted (glyphs' height, with `bartextpad: 'scaled'`): `barTextBox`. */
  width: number
  height: number
  /** `constraintextto: 'position'`: the plot's extent along the position axis, which `keptWithin` keeps it inside */
  within?: { axis: 'x' | 'y', lo: number, hi: number }
}

/** A bar in pixels, as drawn: position-axis edges and size-axis base → end (`y1 < y0` for a vertical
 *  bar pointing up). */
export interface BarBox { x0: number, x1: number, y0: number, y1: number }

export interface BarTextArgs {
  i: number
  box: BarBox
  isHorizontal: boolean
  /** Zero-size or missing bars: `'inside'` / `'auto'` labels aren't drawn. */
  isBlank: boolean
  /** Nothing is stacked beyond this bar. Other bars' `'outside'` labels go inside. */
  outmost: boolean
  barColor: string
  /** Position / size values formatted for their axes (`%{x}` / `%{y}` without a format). */
  labels: () => { pos: string, size: string }
  pos: number | undefined
  size: number | undefined
  /** `layout.bartextpad: 'scaled'`: a tenth of a thin bar's thickness for padding, and labels fitted by their
   *  glyphs' height (where the measure gives it), not their line's. */
  scaledPad?: boolean
  /** `layout.barautoangle`: the turn `textangle: 'auto'` gives an inside label that fits better turned (default
   *  `90`, plotly's). */
  autoAngle?: 90 | -90
  /** The bar's position along the position axis, in pixels: how wide it is (the space between positions), and the
   *  plot's extent (`lo` < `hi`). Outside labels fit it with `constraintextto: 'position'` (else it's unused). */
  room?: { width: number, lo: number, hi: number }
}

const at = <T>(v: T | T[] | undefined, i: number): T | undefined => Array.isArray(v) ? v[i] : v

/** plotly: bar/helpers.ts#coerceString */
const toText = (v: Datum) => typeof v === 'number' ? String(v) : typeof v === 'string' ? v : ''

function labelText(t: BarTrace, { i, isHorizontal, labels, pos, size }: BarTextArgs): string {
  if (!t.texttemplate) return toText(at(t.text, i))
  const { pos: posLabel, size: sizeLabel } = labels()
  const [x, y] = isHorizontal ? [size, pos] : [pos, size]
  const [xLabel, yLabel] = isHorizontal ? [sizeLabel, posLabel] : [posLabel, sizeLabel]
  const text = at(t.text, i)
  const data: Record<string, unknown> = { label: pos, value: size, x: t.x ? t.x[i] : x, y: t.y ? t.y[i] : y }
  // an array's elements as they are (`''`: no label); else `''` is missing, which the template fills with "-"
  if (Array.isArray(t.text) ? text !== undefined : text || text === 0) data.text = text
  if (t.customdata?.[i]) data.customdata = t.customdata[i]
  return templateString(t.texttemplate, data, { xLabel, yLabel, labelLabel: posLabel, valueLabel: sizeLabel })
}

/** Whether the label fits as is, turned 90°, or shrunk to the bar's width (height for `h`). */
function fitsInside(barWidth: number, barHeight: number, w: number, h: number, isHorizontal: boolean): boolean {
  if (barWidth < 0 || barHeight < 0) return false
  return (w <= barWidth && h <= barHeight)
    || (w <= barHeight && h <= barWidth)
    || (isHorizontal ? barWidth >= w * (barHeight / h) : barHeight >= h * (barWidth / w))
}

function rotatedSize(w: number, h: number, angle: number): { x: number, y: number } {
  const a = angle * PI / 180
  const s = abs(sin(a))
  const c = abs(cos(a))
  return { x: w * c + h * s, y: w * s + h * c }
}

const dirSign = (a: number, b: number) => a < b ? 1 : -1

/** The label's center is at `targetX + scale * dx`, `targetY + scale * dy`. */
interface Placement { targetX: number, targetY: number, dx: number, dy: number, scale: number, angle: number }

/** Space between an inside label and its bar's edges: plotly's `TEXTPAD`, or with `layout.bartextpad: 'scaled'`
 *  (pltly's) at most a tenth of the bar's thickness, so a label in a thin bar can fill most of it. */
function insidePad({ x0, x1, y0, y1 }: BarBox, isHorizontal: boolean, scaled: boolean | undefined): number {
  return scaled ? min(TEXTPAD, 0.1 * (isHorizontal ? abs(y1 - y0) : abs(x1 - x0))) : TEXTPAD
}

function placeInside({ x0, x1, y0, y1 }: BarBox, w: number, h: number, isHorizontal: boolean, constrained: boolean, textangle: number | 'auto', anchor: 'start' | 'middle' | 'end', padding: number, autoAngle: 90 | -90): Placement {
  let lx = abs(x1 - x0)
  let ly = abs(y1 - y0)
  const pad = lx > 2 * padding && ly > 2 * padding ? padding : 0
  lx -= 2 * pad
  ly -= 2 * pad
  let angle = textangle === 'auto' ? 0 : textangle
  if (textangle === 'auto' && !(w <= lx && h <= ly) && (!(w > ly || h > lx) || w < h !== lx < ly)) angle = autoAngle
  const t = rotatedSize(w, h, angle)
  const scale = constrained ? min(1, lx / t.x, ly / t.y) : 1
  let targetX = (x0 + x1) / 2
  let targetY = (y0 + y1) / 2
  let [dx, dy] = [0, 0]
  if (anchor !== 'middle') {
    // the label's near edge sits `pad` inside the bar's base (`start`) or end
    const toward = anchor === 'start' ? 1 : -1
    if (isHorizontal) {
      const dir = toward * dirSign(x0, x1)
      targetX = (toward === 1 ? x0 : x1) + dir * pad
      dx = dir * t.x / 2
    } else {
      const dir = toward * dirSign(y0, y1)
      targetY = (toward === 1 ? y0 : y1) + dir * pad
      dy = dir * t.y / 2
    }
  }
  return { targetX, targetY, dx, dy, scale, angle }
}

/** `room`: the width the label fits (`constraintextto: 'position'`), as turned; else its bar's thickness (plotly's,
 *  unturned) */
function placeOutside({ x0, x1, y0, y1 }: BarBox, w: number, h: number, isHorizontal: boolean, constrained: boolean, textangle: number | 'auto', room?: number): Placement {
  const thickness = isHorizontal ? abs(y1 - y0) : abs(x1 - x0)
  const pad = thickness > 2 * TEXTPAD ? TEXTPAD : 0
  const angle = textangle === 'auto' ? 0 : textangle
  const t = rotatedSize(w, h, angle)
  const scale = !constrained ? 1
    : room !== undefined ? min(1, max(room, thickness) / (isHorizontal ? t.y : t.x))
    : min(1, thickness / (isHorizontal ? h : w))
  const [dirX, dirY] = [-dirSign(x1, x0), dirSign(y0, y1)]
  return isHorizontal
    ? { targetX: x1 + dirX * pad, targetY: (y0 + y1) / 2, dx: dirX * t.x / 2, dy: 0, scale, angle }
    : { targetX: (x0 + x1) / 2, targetY: y1 + dirY * pad, dx: 0, dy: dirY * t.y / 2, scale, angle }
}

/** Whether `t` can have labels at all (plotly's default `textposition` is `'auto'`). */
export const hasBarText = (t: BarTrace) => t.textposition !== 'none' && (!!t.texttemplate || (t.text !== undefined && t.text !== ''))

/** `minSize`: at least this font size (`uniformtext.minsize`), before shrinking to fit. */
const textFont = (family: string, size: number, color: string, shadow: string | undefined): BarTextFont => {
  const s = textShadow(shadow, color)
  return s ? { family, size, color, shadow: s } : { family, size, color }
}

export function barText(t: BarTrace, args: BarTextArgs, layoutFont: BarTextFont, measure: MeasureText, minSize = 0): BarText | null {
  const { i, box, isHorizontal, isBlank, outmost, barColor } = args
  const wanted = t.textposition ?? 'auto'
  const { x0, x1, y0, y1 } = box
  if (wanted !== 'outside' && (isBlank || x0 === x1 || y0 === y1)) return null
  const text = labelText(t, args)
  if (!text) return null

  const family = t.textfont?.family ?? layoutFont.family
  const size = max(at(t.textfont?.size, i) ?? layoutFont.size, minSize)
  const box0 = textBox(text, { family, size }, measure)
  const { width, lines } = box0
  if (!width) return null
  // `scaledPad`: fit what shows (the glyphs), not the line, so a label turned in a thin bar can fill it
  const ink = args.scaledPad ? box0.ink : undefined
  const height = ink ? (lines.length - 1) * LINE_SPACING * size + ink.ascent + ink.descent : box0.height
  const ascent = ink ? ink.ascent : box0.ascent

  const padding = insidePad(box, isHorizontal, args.scaledPad)
  let position: 'inside' | 'outside' = 'inside'
  if (outmost) {
    if (wanted === 'outside') position = 'outside'
    else if (wanted === 'auto' && !fitsInside(abs(x1 - x0) - 2 * padding, abs(y1 - y0) - 2 * padding, width, height, isHorizontal)) position = 'outside'
  }
  const constraintext = t.constraintext ?? 'both'
  const constrained = constraintext === 'both' || constraintext === position
  const textangle = t.textangle ?? 'auto'
  const room = position === 'outside' && t.constraintextto === 'position' ? args.room : undefined
  const { targetX, targetY, dx, dy, scale, angle } = position === 'outside'
    ? placeOutside(box, width, height, isHorizontal, constrained, textangle, room && room.width - POSITION_GAP)
    : placeInside(box, width, height, isHorizontal, constrained, textangle, t.insidetextanchor ?? 'end', padding, args.autoAngle ?? 90)
  if (!(scale > 0)) return null
  // `text-anchor: middle`: centered on x = 0
  const cy = height / 2 - ascent
  return {
    i,
    position,
    lines,
    font: textFont(family, size, at(t.textfont?.color, i) ?? (position === 'inside' ? contrast(barColor) : layoutFont.color), at(t.textfont?.shadow, i)),
    x: targetX + scale * dx,
    y: targetY + scale * (dy - cy),
    scale,
    angle,
    cx: 0,
    cy,
    dx,
    dy,
    width,
    height,
    ...room && { within: { axis: isHorizontal ? 'y' : 'x', lo: room.lo, hi: room.hi } },
  }
}

/** Where a label shows, in pixels: its box, scaled and turned as drawn (`BarLabel`'s transform), for overlap checks. */
export function barTextBox({ x, y, scale, angle, cy, width, height }: BarText): { left: number, right: number, top: number, bottom: number } {
  const a = angle * PI / 180
  const w = scale * (abs(width * cos(a)) + abs(height * sin(a))) / 2
  const h = scale * (abs(width * sin(a)) + abs(height * cos(a))) / 2
  // (turned about its center, (0, cy) before the scale)
  const yc = y + scale * cy
  return { left: x - w, right: x + w, top: yc - h, bottom: yc + h }
}

/** A label's extent along its position axis */
const span = (t: BarText, axis: 'x' | 'y'): [number, number] => {
  const b = barTextBox(t)
  return axis === 'x' ? [b.left, b.right] : [b.top, b.bottom]
}

const moved = (t: BarText, axis: 'x' | 'y', d: number): BarText => d ? axis === 'x' ? { ...t, x: t.x + d } : { ...t, y: t.y + d } : t

/**
 * `constraintextto: 'position'`: one trace's labels kept inside the plot (along their position axis). If one runs past
 * an end, they all shift in, alike, so they keep one offset from their bars and from each other (as wide as their
 * positions, less a gap, they don't overlap), as far as the other end allows. Whatever that leaves (a zoomed-in range)
 * slides in as far as its neighbor's label leaves room (`POSITION_GAP` from it), and past that shrinks, alone. Labels
 * whose bars are off the plot stay, clipped with them. (After `uniformBarTexts`, so a label shrunk here doesn't shrink
 * its trace's others.)
 */
export function keptWithin(texts: readonly BarText[]): BarText[] {
  const within = texts.find(t => t.within)?.within
  if (!within) return [...texts]
  const { axis, lo, hi } = within
  const over = (t: BarText) => { const [a0, a1] = span(t, axis); return !!t.within && (a0 + a1) / 2 >= lo && (a0 + a1) / 2 <= hi }
  const shown = texts.filter(over)
  if (!shown.length) return [...texts]
  const left = min(...shown.map(t => span(t, axis)[0]))
  const right = max(...shown.map(t => span(t, axis)[1]))
  const shift = left < lo ? min(lo - left, max(0, hi - right)) : right > hi ? -min(right - hi, max(0, left - lo)) : 0
  const out = texts.map(t => over(t) ? moved(t, axis, shift) : t)
  const order = out.map((t, k) => ({ k, s: span(t, axis) })).filter(({ k }) => over(texts[k])).sort((a, b) => a.s[0] + a.s[1] - b.s[0] - b.s[1])
  order.forEach(({ k, s: [a0, a1] }, j) => {
    if (a0 >= lo && a1 <= hi) return
    // (between the plot's end and the neighbors' labels, as they were)
    const from = j > 0 ? max(lo, order[j - 1].s[1] + POSITION_GAP) : lo
    const to = j < order.length - 1 ? min(hi, order[j + 1].s[0] - POSITION_GAP) : hi
    if (!(to > from)) return
    const t = out[k]
    const fit = a1 - a0 > to - from ? rescaled(t, t.scale * (to - from) / (a1 - a0)) : t
    const [b0, b1] = span(fit, axis)
    out[k] = moved(fit, axis, b0 < from ? from - b0 : b1 > to ? to - b1 : 0)
  })
  return out
}

/** A line in pixels, along the position axis (`p0` → `p1`) and the size axis (`s0` → `s1`) */
export interface PxSegment { p0: number, s0: number, p1: number, s1: number }

/**
 * `layout.groupmeans`: outside labels moved off the lines that run through them, away from their bars, until clear of
 * them by `clearance` (half the line's width, and a gap).
 */
export function clearOfLines(texts: readonly BarText[], lines: readonly PxSegment[], isHorizontal: boolean, clearance: number): BarText[] {
  return texts.map(t => {
    if (t.position !== 'outside') return t
    // (away from the bar: where its offset points)
    const dir = sign(isHorizontal ? t.dx : t.dy)
    let out = t
    // (a move can meet another line, a trailing mean's join)
    for (let n = 0; n <= lines.length; n++) {
      const b = barTextBox(out)
      const [a0, a1] = isHorizontal ? [b.top, b.bottom] : [b.left, b.right]
      const [c0, c1] = isHorizontal ? [b.left, b.right] : [b.top, b.bottom]
      let need = 0
      for (const l of lines) {
        const lo = max(a0, min(l.p0, l.p1)), hi = min(a1, max(l.p0, l.p1))
        if (lo > hi) continue
        const at = (p: number) => l.p1 === l.p0 ? l.s0 : l.s0 + (l.s1 - l.s0) * (p - l.p0) / (l.p1 - l.p0)
        const s0 = min(at(lo), at(hi)) - clearance, s1 = max(at(lo), at(hi)) + clearance
        if (s1 <= c0 || s0 >= c1) continue
        need = max(need, dir > 0 ? s1 - c0 : c1 - s0)
      }
      if (!need) break
      out = moved(out, isHorizontal ? 'x' : 'y', dir * need)
    }
    return out
  })
}

/**
 * `layout.uniformtext`: labels at the size of the smallest in their `scope` (all bar traces', their trace's, or
 * their own). Labels that had to shrink below `minsize` to fit don't count; they're dropped (`'hide'`), or drawn
 * at their scope's size anyway (`'show'`; `minsize` when no label of it fits).
 */
export function uniformBarTexts(traces: readonly BarText[][], { mode, minsize = 0, scope = 'plot' }: UniformText): BarText[][] {
  const size = (t: BarText) => t.scale * t.font.size
  const fits = (t: BarText) => size(t) >= minsize
  const shared = (texts: readonly BarText[]) => {
    const fit = texts.filter(fits)
    return fit.length ? min(...fit.map(size)) : minsize
  }
  const plot = scope === 'plot' ? shared(traces.flat()) : 0
  return traces.map(texts => {
    const trace = scope === 'trace' ? shared(texts) : 0
    return texts.filter(t => mode === 'show' || fits(t)).map(t => {
      const common = scope === 'plot' ? plot : scope === 'trace' ? trace : shared([t])
      return rescaled(t, min(1, common / t.font.size))
    })
  })
}

/** A label drawn at another `scale`, keeping the point it keeps at any (by its bar's edge, or center). */
export function rescaled(t: BarText, scale: number): BarText {
  const k = scale - t.scale
  return { ...t, scale, x: t.x + k * t.dx, y: t.y + k * (t.dy - t.cy) }
}

/** `layout.bartextminsize`: a label's smaller sizes, from its own down to `minsize` px, in 0.5px steps. */
export function shrunkBarTexts(t: BarText, minsize: number): BarText[] {
  const steps = floor((t.scale * t.font.size - minsize) / 0.5 + 1e-9)
  return Array.from({ length: max(0, steps) }, (_, j) => rescaled(t, t.scale - (j + 1) * 0.5 / t.font.size))
}
