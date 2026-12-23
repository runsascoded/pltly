/**
 * `layout.images`: pictures (logos, icons) placed on the axes or in paper coordinates.
 *
 * Source (tripwire rule): plotly `src/components/images/` — `defaults.ts`, `draw.ts` (layer choice,
 * `applyAttributes`: size, anchor offsets, `preserveAspectRatio`, clip).
 *
 * Not covered (callers reject them): `* domain` refs, log axes. A non-`data:` `source` is linked as
 * is (plotly loads it and inlines it as a PNG data URL, for export).
 */
import type { PlotSize } from './margins'
import { paperPosition, type PositionRef, type ToCalc } from './shapes'
import type { AxisId, ImageLayout } from './schema'

export interface ResolvedImage {
  /** Index in `layout.images`. */
  i: number
  source: string
  layer: 'above' | 'below'
  /** `v`: in calc units (dates in ms, categories by index), or a plot-area fraction for `'paper'`. */
  x: { ref: PositionRef, v: number, size: number }
  y: { ref: PositionRef, v: number, size: number }
  xanchor: 'left' | 'center' | 'right'
  yanchor: 'top' | 'middle' | 'bottom'
  sizing: 'contain' | 'fill' | 'stretch'
  opacity: number
}

export interface ImageScene {
  i: number
  href: string
  x: number
  y: number
  width: number
  height: number
  preserveAspectRatio: string
  opacity: number
  /** The axes it's clipped to: both, one, or `null`. */
  clip: 'x' | 'y' | 'xy' | null
}

/** Images by where they're drawn: `below` on paper (under the `below` shapes), `below` on both axes (over
 *  them, still under the gridlines), and `above` (over the traces and axes, under the `above` shapes). */
export interface ImageLayers { belowPaper: ImageScene[], belowAxes: ImageScene[], above: ImageScene[] }

export function resolveImages(images: readonly ImageLayout[], toCalc: Record<AxisId, ToCalc>): ResolvedImage[] {
  return images.flatMap((img, i) => {
    // plotly: an image without a `source` isn't visible
    if (!img.source || img.visible === false) return []
    const coord = (letter: 'x' | 'y', ref: AxisId | 'paper', v: ImageLayout['x'], size: number | undefined) => {
      if (ref !== 'paper' && ref.charAt(0) !== letter) return null
      const c = (ref === 'paper' ? paperPosition : toCalc[ref])(v ?? 0)
      return c === undefined ? null : { ref, v: c, size: size ?? 0 }
    }
    const x = coord('x', img.xref ?? 'paper', img.x, img.sizex)
    const y = coord('y', img.yref ?? 'paper', img.y, img.sizey)
    if (!x || !y) return []
    return [{
      i,
      source: img.source,
      layer: img.layer === 'below' ? 'below' : 'above',
      x,
      y,
      xanchor: img.xanchor ?? 'left',
      yanchor: img.yanchor ?? 'top',
      sizing: img.sizing ?? 'contain',
      opacity: img.opacity ?? 1,
    }]
  })
}

/** Absolute pixel position on an axis (`Mapped.abs` in `scene.ts`). */
type ToPx = (v: number) => number

const X_ANCHOR = { left: ['xMin', 0], center: ['xMid', -1 / 2], right: ['xMax', -1] } as const
const Y_ANCHOR = { top: ['YMin', 0], middle: ['YMid', -1 / 2], bottom: ['YMax', -1] } as const

function imageScene(img: ResolvedImage, abs: Record<AxisId, ToPx>, gs: PlotSize): ImageScene {
  // plotly: sizes are lengths along the axis (`|l2p(size) - l2p(0)|`), positions anchored there
  const place = ({ ref, v, size }: ResolvedImage['x'], paper: ToPx, paperLen: number) => {
    if (ref === 'paper') return { pos: paper(v), len: size * paperLen }
    const px = abs[ref]
    return { pos: px(v), len: Math.abs(px(size) - px(0)) }
  }
  const x = place(img.x, v => gs.l + gs.w * v, gs.w)
  const y = place(img.y, v => gs.t + gs.h * (1 - v), gs.h)
  const [xAlign, xOff] = X_ANCHOR[img.xanchor]
  const [yAlign, yOff] = Y_ANCHOR[img.yanchor]
  const align = `${xAlign}${yAlign}`
  const clip = `${img.x.ref === 'paper' ? '' : 'x'}${img.y.ref === 'paper' ? '' : 'y'}`
  return {
    i: img.i,
    href: img.source,
    x: x.pos + x.len * xOff,
    y: y.pos + y.len * yOff,
    width: x.len,
    height: y.len,
    preserveAspectRatio: img.sizing === 'stretch' ? 'none' : img.sizing === 'fill' ? `${align} slice` : align,
    opacity: img.opacity,
    clip: clip ? clip as 'x' | 'y' | 'xy' : null,
  }
}

export function layoutImages(images: readonly ResolvedImage[], abs: Record<AxisId, ToPx>, gs: PlotSize): ImageLayers {
  const draw = (list: ResolvedImage[]) => list.map(img => imageScene(img, abs, gs))
  const onAxes = (img: ResolvedImage) => img.x.ref !== 'paper' && img.y.ref !== 'paper'
  const below = images.filter(img => img.layer === 'below')
  return {
    belowPaper: draw(below.filter(img => !onAxes(img))),
    belowAxes: draw(below.filter(onAxes)),
    above: draw(images.filter(img => img.layer === 'above')),
  }
}
