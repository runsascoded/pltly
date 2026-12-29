/**
 * Colorbars (plotly `components/colorbar/`): a trace's colorscale as a bar beside the plot, with an axis of ticks and
 * labels, and a title above or below it. Vertical, placed on the paper. Laid out as plotly's `drawColorBar` does:
 * sized from the plot area it's drawn against, then pushing the margins (`marginPushers`, after the legend).
 */
import { placeTickLabels, textBox } from './axisLabels'
import type { ColorScale } from './colorscale'
import { parseColor } from '../core/color'
import type { MeasureText } from './legend'
import type { MarginPush, PlotSize } from './margins'
import type { ColorBar } from './schema'
import type { Segment, Stroke, TickLabel } from './scene'
import { LINE_SPACING, splitLines } from './text'
import { computeTicksWithState, type TickState } from './ticks'
import { colorbarHighlight, type ColorbarHighlight } from './colorbarHighlight'

const { max, min, round } = Math

// plotly: constants/alignment.ts
const FROM_TL = { left: 0, center: 0.5, right: 1, bottom: 1, middle: 0.5, top: 0 }
const FROM_BR = { left: 1, center: 0.5, right: 0, bottom: 0, middle: 0.5, top: 1 }

const DEFAULT_LINE = '#444'

/** A trace's colorbar, before layout. */
export interface ColorbarInput {
  trace: number
  /** The trace's scale (reversed, with `reversescale`). */
  scale: ColorScale
  /** Its color range (`zmin`, `zmax`). */
  zrange: [number, number]
  opts: ColorBar
}

type Font = { family: string, size: number, color: string }

export interface ColorbarScene {
  trace: number
  /** plotly `rect.cbbg`. */
  bg: { x: number, y: number, width: number, height: number, fill: string, stroke: string, strokeWidth: number }
  /** plotly `rect.cbfill`: a gradient through the scale, from the bottom (`offset` 0) up. */
  fill: { x: number, y: number, width: number, height: number, stops: { offset: number, color: string, opacity: number }[] }
  /** plotly `rect.cboutline`. */
  outline: { x: number, y: number, width: number, height: number, stroke: string, strokeWidth: number }
  tickMarks: ({ segments: Segment[] } & Stroke) | null
  /** Tick labels (none with `showticklabels: false`, or hidden past the figure). */
  labels: TickLabel[]
  font: Font
  title: { x: number, y: number, lines: string[], font: Font } | null
  /** The color range: `zrange[0]` at the fill's bottom, `zrange[1]` at its top. */
  zrange: [number, number]
  /** `colorbar.highlight` (`null`: off). */
  highlight: ColorbarHighlight | null
  /** The bar's axis, for a value's label (`hoverLabelText`). */
  axis: TickState
}

/** plotly: drawing/index.ts#crispRound */
function crispRound(w: number | undefined, dflt: number): number {
  if (!w || !isFinite(w)) return dflt
  return w < 1 ? 1 : round(w)
}

const round2 = (x: number) => round(x * 100) / 100

/**
 * plotly: colorbar/defaults.ts + draw.ts#drawColorBar (vertical, `xref` / `yref` `'paper'`; titles `'top'` or
 * `'bottom'`). `gs`: the plot area it's drawn against; `base`: the requested one (plotly sizes a `'fraction'`
 * thickness's default from it).
 */
export function layoutColorbar(
  cb: ColorbarInput,
  gs: PlotSize,
  { base, paper, font, measure }: { base: { w: number, h: number }, paper: { width: number, height: number }, font: Font, measure: MeasureText },
): { scene: ColorbarScene, push: MarginPush } {
  const o = cb.opts
  const thicknessmode = o.thicknessmode ?? 'pixels'
  const thickness = o.thickness ?? (thicknessmode === 'fraction' ? 30 / base.w : 30)
  const lenmode = o.lenmode ?? 'fraction'
  const len = o.len ?? (lenmode === 'fraction' ? 1 : base.h)
  const xanchor = o.xanchor ?? 'left'
  const yanchor = o.yanchor ?? 'middle'
  const optsX = o.x ?? 1.02
  const optsY = o.y ?? 0.5
  const xpad = o.xpad ?? 10
  const ypad = o.ypad ?? 10
  const outlinewidth = o.outlinewidth ?? 1
  const borderwidth = o.borderwidth ?? 0
  const ticks = o.ticks ?? ''
  const ticklen = o.ticklen ?? 5
  const showticklabels = o.showticklabels ?? true
  const tickfont: Font = { family: o.tickfont?.family ?? font.family, size: o.tickfont?.size ?? font.size, color: o.tickfont?.color ?? font.color }
  const titleIn = typeof o.title === 'string' ? { text: o.title } : o.title
  const titleText = titleIn?.text?.trim() ? titleIn.text : ''
  const titleSide = titleIn?.side ?? 'top'
  const titleBase = showticklabels ? tickfont : font
  const titleFont: Font = {
    family: titleIn?.font?.family ?? titleBase.family,
    // plotly: lib#bigFont
    size: titleIn?.font?.size ?? round(1.2 * titleBase.size),
    color: titleIn?.font?.color ?? font.color,
  }

  const thickPx = round(thickness * (thicknessmode === 'fraction' ? gs.w : 1))
  const lenPx = round(len * (lenmode === 'fraction' ? gs.h : 1))
  const lenFrac = lenPx / gs.h
  const uPx = round(optsX * gs.w + xpad)
  const xRatio = xanchor === 'center' ? 0.5 : xanchor === 'right' ? 1 : 0
  const yRatio = yanchor === 'top' ? 1 : yanchor === 'middle' ? 0.5 : 0
  const vFrac = optsY - yRatio * lenFrac
  const vPx = round(gs.h * (1 - vFrac))
  const domain = [vFrac + ypad / gs.h, vFrac + lenFrac - ypad / gs.h]

  // `drawDummyTitle`, then `drawAxis` makes room for it (5px past its box) and nudges it by the outline
  let title: { x: number, y: number, lines: string[], width: number } | null = null
  let titleHeight = 0
  if (titleText) {
    const lines = splitLines(titleText)
    const x = xpad + gs.l + gs.w * optsX
    const y = titleSide === 'top'
      ? ypad + gs.t + gs.h * (1 - vFrac - lenFrac) + 3 + titleFont.size * 0.75
      : ypad + gs.t + gs.h * (1 - vFrac) - 3 - titleFont.size * 0.25
    const box = textBox(lines, x, y, 'start', titleFont, measure)
    titleHeight = box.bottom - box.top + 5
    const lineSize = Math.trunc(titleFont.size) * LINE_SPACING
    if (titleSide === 'top') domain[1] -= titleHeight / gs.h
    else domain[0] += titleHeight / gs.h
    const dx = -outlinewidth / 2
    const dy = titleSide === 'top' ? -outlinewidth / 2 : outlinewidth / 2 + (1 - lines.length) * lineSize
    title = { x: x + dx, y: y + dy, lines, width: box.right - box.left }
  }

  // the bar's axis (plotly's mocked `y` axis: `setScale`)
  const [z0, z1] = cb.zrange
  const axOffset = gs.t + (1 - domain[1]) * gs.h
  const axLength = (domain[1] - domain[0]) * gs.h
  const m = axLength / (z0 - z1)
  const b = -m * z1
  const l2p = (v: number) => round2(b + m * v)

  // the fill: from the bottom of the range to its top (plotly's off-by-one nudge nets to nothing here)
  const fillTop = round(gs.h * (1 - domain[1]))
  const zb = [round(l2p(z0)), round(l2p(z1))]
  const [zlo, zhi] = [min(...zb), max(...zb)]
  zb[1] = min(max((zb[1] + (zb[1] > zb[0] ? 1 : 0)) ? 1 : -1, zlo), zhi)
  const fillY = min(...zb)
  const fillH = max(max(...zb) - fillY, 2)

  const { ticks: t, state: axis } = computeTicksWithState({
    type: 'linear',
    letter: 'y',
    length: axLength,
    range: [z0, z1],
    tickmode: o.tickmode,
    nticks: o.nticks,
    tick0: o.tick0,
    dtick: o.dtick,
    tickvals: o.tickvals,
    ticktext: o.ticktext,
    tickformat: o.tickformat,
    exponentformat: o.exponentformat,
    separatethousands: o.separatethousands,
    minexponent: o.minexponent,
    tickprefix: o.tickprefix,
    ticksuffix: o.ticksuffix,
    showtickprefix: o.showtickprefix,
    showticksuffix: o.showticksuffix,
    tickfontSize: tickfont.size,
  })
  const shift = uPx + thickPx + outlinewidth / 2 - (ticks === 'outside' ? 1 : 0)
  // tick marks and labels: drawn in the axis layer, at the colorbar's first position (`gs.l`), before `positionCB`
  // moves it by its anchor
  const sgn = ticks === 'inside' ? -1 : 1
  const markValues = ticks === 'inside' ? t.values.filter(v => l2p(v) > 1 && l2p(v) < axLength - 1) : t.values
  const markSegments: Segment[] = ticks ? markValues.map(v => {
    const y = axOffset + l2p(v)
    const x = gs.l + shift + 0.5 * sgn
    return { x1: x, y1: y, x2: x + ticklen * sgn, y2: y }
  }) : []
  const labelStandoff = (ticks === 'outside' ? ticklen : 0) + (showticklabels ? 0.2 * tickfont.size : 0) + 0.5
  const placed = showticklabels ? placeTickLabels({
    side: 'right',
    labels: t.values.map((v, i) => ({ pos: axOffset + l2p(v), rel: l2p(v), value: v, lines: splitLines(t.labels[i]) })),
    font: tickfont,
    mainLinePos: gs.l + shift,
    labelStandoff,
    tickangle: o.tickangle ?? 'auto',
    autotickangles: null,
    m,
    overflow: 'hide past div',
    paper,
    keepAngle: null,
  }, measure).labels.filter(p => !p.hidden) : []

  // `positionCB`: the axis layer's width (ticks and labels), the title's, the padding, border and outline
  const xs = [...markSegments.flatMap(s => [s.x1, s.x2]), ...placed.flatMap(p => [p.box.left, p.box.right])]
  let innerThickness = thickPx + outlinewidth / 2 + (xs.length ? max(...xs) - min(...xs) : 0)
  if (title) innerThickness = max(innerThickness, title.x + title.width - gs.l - uPx)
  const outerThickness = xpad * 2 + innerThickness + borderwidth + outlinewidth / 2
  const extraW = borderwidth + outlinewidth
  const xShift = gs.l - xRatio * outerThickness
  const yShift = gs.t
  const dx = xShift - gs.l
  const moveX = (x: number) => x + dx

  const scene: ColorbarScene = {
    trace: cb.trace,
    bg: {
      x: xShift + uPx - extraW / 2 - xpad,
      y: yShift + vPx - lenPx,
      width: max(outerThickness, 2),
      height: max(lenPx + extraW, 2),
      fill: o.bgcolor ?? 'rgba(0,0,0,0)',
      stroke: o.bordercolor ?? DEFAULT_LINE,
      strokeWidth: borderwidth,
    },
    fill: {
      x: xShift + uPx,
      y: yShift + fillTop + fillY,
      width: max(thickPx, 2),
      height: fillH,
      // plotly: drawing#gradient (`'vertical'`: bottom to top), stops as `tinyRGB` and alpha, at percents to 6 places
      stops: cb.scale.map(([f, c]) => {
        const rgba = parseColor(c)!
        return { offset: +(f * 100).toFixed(6) / 100, color: `rgb(${round(rgba.r)}, ${round(rgba.g)}, ${round(rgba.b)})`, opacity: rgba.a }
      }),
    },
    outline: {
      x: xShift + uPx,
      y: yShift + vPx + ypad - lenPx + (titleSide === 'top' ? titleHeight : 0),
      width: max(thickPx, 2),
      height: max(lenPx - 2 * ypad - titleHeight, 2),
      stroke: o.outlinecolor ?? DEFAULT_LINE,
      strokeWidth: outlinewidth,
    },
    tickMarks: markSegments.length
      ? { segments: markSegments.map(s => ({ ...s, x1: moveX(s.x1), x2: moveX(s.x2) })), color: o.tickcolor ?? DEFAULT_LINE, width: crispRound(o.tickwidth, 1) }
      : null,
    labels: placed.map(p => ({
      x: moveX(p.x),
      y: p.y,
      anchor: p.anchor,
      lines: p.lines,
      rotate: p.rotate && { ...p.rotate, cx: moveX(p.rotate.cx) },
      box: { ...p.box, left: moveX(p.box.left), right: moveX(p.box.right) },
    })),
    font: tickfont,
    title: title && { x: moveX(title.x), y: title.y, lines: title.lines, font: titleFont },
    zrange: [z0, z1],
    highlight: colorbarHighlight(o),
    axis,
  }

  const lFrac = FROM_TL[xanchor], rFrac = FROM_BR[xanchor]
  const tFrac = FROM_TL[yanchor], bFrac = FROM_BR[yanchor]
  const extraThickness = outerThickness - thickPx
  const push: MarginPush = {
    ...lenmode === 'pixels'
      ? { y: optsY, t: lenPx * tFrac, b: lenPx * bFrac }
      : { y: optsY, t: 0, b: 0, yt: optsY + len * tFrac, yb: optsY - len * bFrac },
    ...thicknessmode === 'pixels'
      ? { x: optsX, l: outerThickness * lFrac, r: outerThickness * rFrac }
      : { x: optsX, l: extraThickness * lFrac, r: extraThickness * rFrac, xl: optsX - thickness * lFrac, xr: optsX + thickness * rFrac },
  }
  return { scene, push }
}
