/**
 * Colorbars (plotly `components/colorbar/`): a trace's colorscale as a bar beside the plot, with an axis of ticks and
 * labels, and a title above or below it; or (`orientation: 'h'`) along the plot, over or under it. Laid out as
 * plotly's `drawColorBar` does: sized from the plot area it's drawn against, then pushing the margins
 * (`marginPushers`, after the legend), or, placed on the figure (`xref` / `yref: 'container'`), reserving its side.
 */
import { placeTickLabels, textBox } from './axisLabels'
import type { ColorScale } from './colorscale'
import { parseColor } from '../core/color'
import type { MeasureText } from './legend'
import type { MarginPush, Margins, PlotSize } from './margins'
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
  /** `'v'`: the scale runs up the bar; `'h'`: left to right. */
  orientation: 'v' | 'h'
  /** plotly `rect.cbbg`. */
  bg: { x: number, y: number, width: number, height: number, fill: string, stroke: string, strokeWidth: number }
  /** plotly `rect.cbfill`: a gradient through the scale, from the bottom (`offset` 0) up (`'h'`: from the left). */
  fill: { x: number, y: number, width: number, height: number, stops: { offset: number, color: string, opacity: number }[] }
  /** plotly `rect.cboutline`. */
  outline: { x: number, y: number, width: number, height: number, stroke: string, strokeWidth: number }
  tickMarks: ({ segments: Segment[] } & Stroke) | null
  /** Tick labels (none with `showticklabels: false`, or hidden past the figure). */
  labels: TickLabel[]
  font: Font
  title: { x: number, y: number, lines: string[], font: Font } | null
  /** The color range: `zrange[0]` at the fill's bottom (`'h'`: left), `zrange[1]` at its top (right). */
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

/** A colorbar's layout: its scene, and its margin push (both refs `'paper'`) or, on the figure (either
 *  `'container'`), the margin it takes on its side, past the requested one and the pushes (`autoMargins`' `added`) */
export interface ColorbarLayout {
  scene: ColorbarScene
  push: MarginPush | null
  added: Partial<Margins> | null
}

type LayoutArgs = { base: { w: number, h: number }, paper: { width: number, height: number }, font: Font, measure: MeasureText }

/**
 * plotly: colorbar/defaults.ts + draw.ts#drawColorBar (vertical; titles `'top'` or `'bottom'`); `orientation: 'h'`:
 * `layoutHorizontal`. `gs`: the plot area it's drawn against; `base`: the requested one (plotly sizes a `'fraction'`
 * thickness's default from it).
 */
export function layoutColorbar(cb: ColorbarInput, gs: PlotSize, args: LayoutArgs): ColorbarLayout {
  if (cb.opts.orientation === 'h') return layoutHorizontal(cb, gs, args)
  const { base, paper, font, measure } = args
  const o = cb.opts
  const paperX = (o.xref ?? 'paper') === 'paper'
  const paperY = (o.yref ?? 'paper') === 'paper'
  const thicknessmode = o.thicknessmode ?? 'pixels'
  const thickness = o.thickness ?? (thicknessmode === 'fraction' ? 30 / base.w : 30)
  const lenmode = o.lenmode ?? 'fraction'
  const len = o.len ?? (lenmode === 'fraction' ? 1 : base.h)
  const xanchor = o.xanchor ?? (paperX ? 'left' : 'right')
  const yanchor = o.yanchor ?? 'middle'
  const optsX = o.x ?? (paperX ? 1.02 : 1)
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
  // its anchor's x, from the plot's left edge (`'container'`: a fraction of the figure's width)
  const anchorX = paperX ? optsX * gs.w : optsX * paper.width - gs.l
  const uPx = round(anchorX + xpad)
  const xRatio = xanchor === 'center' ? 0.5 : xanchor === 'right' ? 1 : 0
  const yRatio = yanchor === 'top' ? 1 : yanchor === 'middle' ? 0.5 : 0
  // its bottom, as a fraction of the plot's height up from the plot's bottom
  const vFrac = paperY ? optsY - yRatio * lenFrac : (gs.t + gs.h - paper.height * (1 - optsY) - yRatio * lenPx) / gs.h
  const vPx = round(gs.h * (1 - vFrac))
  const domain = [vFrac + ypad / gs.h, vFrac + lenFrac - ypad / gs.h]

  // `drawDummyTitle`, then `drawAxis` makes room for it (5px past its box) and nudges it by the outline
  let title: { x: number, y: number, lines: string[], width: number } | null = null
  let titleHeight = 0
  if (titleText) {
    const lines = splitLines(titleText)
    const x = xpad + gs.l + anchorX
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
    orientation: 'v',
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

  if (!paperX || !paperY) return { scene, push: null, added: addedSide(scene.bg, paper, paperX, paperY, optsX, optsY, 'v') }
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
  return { scene, push, added: null }
}

/** A colorbar on the figure (`xref` / `yref: 'container'`) takes one side's margin, as far in as its background
 *  reaches: the side its container-referenced position is nearer (both: across its bar), as plotly's reserves */
function addedSide(
  bg: { x: number, y: number, width: number, height: number },
  paper: { width: number, height: number },
  paperX: boolean,
  paperY: boolean,
  x: number,
  y: number,
  orientation: 'v' | 'h',
): Partial<Margins> {
  const sideY = y < 0.5 ? 'b' : 't'
  const sideX = x < 0.5 ? 'l' : 'r'
  const side = paperX ? sideY : paperY ? sideX : orientation === 'v' ? sideX : sideY
  const room = { l: bg.x + bg.width, r: paper.width - bg.x, t: bg.y + bg.height, b: paper.height - bg.y }
  return { [side]: max(0, room[side]) }
}

/** Between a horizontal bar's title and the bar (or its labels), px */
const TITLE_GAP = 5

/**
 * pltly's `orientation: 'h'` (plotly's attributes and defaults, its own layout): the bar along x, `len` of the plot's
 * width (all of it, by default) about `x` (0.5, `'center'`), `thickness` tall; its ticks and labels under it; its title
 * past its right end (`'right'`, the default), over it (`'top'`) or under its labels (`'bottom'`). Over the plot by
 * default (`y` 1.02, anchored at its `'bottom'`); with `yref: 'container'` on the figure (`y: 0`, `yanchor:
 * 'bottom'`: along its foot), its height added to the bottom margin, so the x axis's labels stay over it.
 */
function layoutHorizontal(cb: ColorbarInput, gs: PlotSize, { base, paper, font, measure }: LayoutArgs): ColorbarLayout {
  const o = cb.opts
  const paperX = (o.xref ?? 'paper') === 'paper'
  const paperY = (o.yref ?? 'paper') === 'paper'
  const thicknessmode = o.thicknessmode ?? 'pixels'
  const thickness = o.thickness ?? (thicknessmode === 'fraction' ? 30 / base.h : 30)
  const lenmode = o.lenmode ?? 'fraction'
  const len = o.len ?? (lenmode === 'fraction' ? 1 : base.w)
  const xanchor = o.xanchor ?? 'center'
  const yanchor = o.yanchor ?? (paperY ? 'bottom' : 'top')
  const optsX = o.x ?? 0.5
  const optsY = o.y ?? (paperY ? 1.02 : 1)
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
  const titleSide = titleIn?.side ?? 'right'
  const titleBase = showticklabels ? tickfont : font
  const titleFont: Font = {
    family: titleIn?.font?.family ?? titleBase.family,
    size: titleIn?.font?.size ?? round(1.2 * titleBase.size),
    color: titleIn?.font?.color ?? font.color,
  }

  const thickPx = max(round(thickness * (thicknessmode === 'fraction' ? gs.h : 1)), 2)
  const lenPx = round(len * (lenmode === 'fraction' ? gs.w : 1))
  const left = (paperX ? gs.l + gs.w * optsX : paper.width * optsX) - FROM_TL[xanchor] * lenPx
  // (laid out from a top of 0, then moved to its place, which depends on its height)
  const lines = titleText ? splitLines(titleText) : []
  const titleBox = lines.length ? textBox(lines, 0, 0, 'start', titleFont, measure) : null
  const titleW = titleBox ? titleBox.right - titleBox.left : 0
  const titleH = titleBox ? titleBox.bottom - titleBox.top : 0
  const barX = left + xpad
  const barW = max(lenPx - 2 * xpad - (titleBox && titleSide === 'right' ? titleW + 2 * TITLE_GAP : 0), 2)
  const inset = borderwidth / 2 + ypad
  const barTop = inset + (titleBox && titleSide === 'top' ? titleH + TITLE_GAP : 0)
  const barBottom = barTop + thickPx

  // the bar's axis: `zrange[0]` at its left end
  const [z0, z1] = cb.zrange
  const m = barW / (z1 - z0)
  const l2p = (v: number) => round2((v - z0) * m)
  const { ticks: t, state: axis } = computeTicksWithState({
    type: 'linear',
    letter: 'x',
    length: barW,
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
  const mainLine = barBottom + outlinewidth / 2
  const sgn = ticks === 'inside' ? -1 : 1
  const markValues = ticks === 'inside' ? t.values.filter(v => l2p(v) > 1 && l2p(v) < barW - 1) : t.values
  const markSegments: Segment[] = ticks ? markValues.map(v => {
    const x = barX + l2p(v)
    return { x1: x, y1: mainLine, x2: x, y2: mainLine + ticklen * sgn }
  }) : []
  const labelStandoff = (ticks === 'outside' ? ticklen : 0) + (showticklabels ? 0.2 * tickfont.size : 0) + 0.5
  const placed = showticklabels ? placeTickLabels({
    side: 'bottom',
    labels: t.values.map((v, i) => ({ pos: barX + l2p(v), rel: l2p(v), value: v, lines: splitLines(t.labels[i]) })),
    font: tickfont,
    mainLinePos: mainLine,
    labelStandoff,
    tickangle: o.tickangle ?? 'auto',
    autotickangles: null,
    m,
    overflow: 'hide past div',
    paper,
    keepAngle: null,
  }, measure).labels.filter(p => !p.hidden) : []
  let bottom = max(mainLine, ...markSegments.map(s => s.y2), ...placed.map(p => p.box.bottom))

  let title: { x: number, y: number } | null = null
  if (titleBox) {
    // (each placed by its box: `textBox` at a baseline of 0 gives its offsets)
    if (titleSide === 'top') title = { x: barX, y: inset - titleBox.top }
    else if (titleSide === 'bottom') {
      title = { x: barX, y: bottom + TITLE_GAP - titleBox.top }
      bottom += TITLE_GAP + titleH
    } else title = { x: barX + barW + TITLE_GAP, y: (barTop + barBottom) / 2 - (titleBox.top + titleBox.bottom) / 2 }
  }
  const height = bottom + ypad + borderwidth / 2
  const anchorY = paperY ? gs.t + gs.h * (1 - optsY) : paper.height * (1 - optsY)
  const top = anchorY - FROM_TL[yanchor] * height
  const extraW = borderwidth + outlinewidth

  const scene: ColorbarScene = {
    trace: cb.trace,
    orientation: 'h',
    bg: {
      x: left - extraW / 2,
      y: top,
      width: max(lenPx + extraW, 2),
      height: max(height, 2),
      fill: o.bgcolor ?? 'rgba(0,0,0,0)',
      stroke: o.bordercolor ?? DEFAULT_LINE,
      strokeWidth: borderwidth,
    },
    fill: {
      x: barX,
      y: top + barTop,
      width: barW,
      height: thickPx,
      stops: cb.scale.map(([f, c]) => {
        const rgba = parseColor(c)!
        return { offset: +(f * 100).toFixed(6) / 100, color: `rgb(${round(rgba.r)}, ${round(rgba.g)}, ${round(rgba.b)})`, opacity: rgba.a }
      }),
    },
    outline: { x: barX, y: top + barTop, width: barW, height: thickPx, stroke: o.outlinecolor ?? DEFAULT_LINE, strokeWidth: outlinewidth },
    tickMarks: markSegments.length
      ? { segments: markSegments.map(s => ({ ...s, y1: s.y1 + top, y2: s.y2 + top })), color: o.tickcolor ?? DEFAULT_LINE, width: crispRound(o.tickwidth, 1) }
      : null,
    labels: placed.map(p => ({
      x: p.x,
      y: p.y + top,
      anchor: p.anchor,
      lines: p.lines,
      rotate: p.rotate && { ...p.rotate, cy: p.rotate.cy + top },
      box: { ...p.box, top: p.box.top + top, bottom: p.box.bottom + top },
    })),
    font: tickfont,
    title: title && { x: title.x, y: title.y + top, lines, font: titleFont },
    zrange: [z0, z1],
    highlight: colorbarHighlight(o),
    axis,
  }
  if (!paperX || !paperY) return { scene, push: null, added: addedSide(scene.bg, paper, paperX, paperY, optsX, optsY, 'h') }
  const push: MarginPush = {
    ...lenmode === 'pixels'
      ? { x: optsX, l: lenPx * FROM_TL[xanchor], r: lenPx * FROM_BR[xanchor] }
      : { x: optsX, l: 0, r: 0, xl: optsX - len * FROM_TL[xanchor], xr: optsX + len * FROM_BR[xanchor] },
    y: optsY,
    t: height * FROM_TL[yanchor],
    b: height * FROM_BR[yanchor],
  }
  return { scene, push, added: null }
}
