/**
 * `layout.shapes`: lines and rects on the axes or in paper coordinates.
 *
 * Source (tripwire rule): plotly `src/components/shapes/` — `defaults.ts`, `calc_autorange.ts`
 * (`shapeBounds`, `calcPaddingOptions`), `draw.ts#drawOne` (layer choice, `setClipPath`),
 * `helpers.ts#getPathString`.
 *
 * Not covered (callers reject them): `circle` / `path`, `layer: 'between'`, `label`, `*sizemode:
 * 'pixel'`, `* domain` refs, category shifts, legend entries, editing. Unlike plotly, a shape with a
 * missing or unusable coordinate isn't drawn (plotly puts it at 1/4 and 3/4 of the axis).
 */
import { findExtremes, type AxisKind, type Extremes } from './autorange'
import { dashStyle } from './dash'
import type { PlotSize } from './margins'
import type { AxisId, AxisInput, ShapeLayout, YAxisId } from './schema'

/** Which axis positions a coordinate, or the plot area (`0`–`1`, up from the bottom). */
export type PositionRef = AxisId | 'paper'

interface ShapeCoords { ref: PositionRef, v0: number, v1: number }

export interface ResolvedShape {
  /** Index in `layout.shapes`. */
  i: number
  type: 'line' | 'rect'
  layer: 'above' | 'below'
  /** In calc units (dates in ms, categories by index), or plot-area fractions for `'paper'`. */
  x: ShapeCoords
  y: ShapeCoords
  opacity: number
  fill: string
  line: { color: string, width: number, dash: string }
}

export interface ShapeScene {
  i: number
  /** SVG path. */
  d: string
  fill: string
  stroke: string
  strokeWidth: number
  dasharray: string
  opacity: number
  /** The axes it's clipped to: both, one (free along the other), or `null`. */
  clip: 'x' | 'y' | 'xy' | null
}

/** A layout coordinate on an axis → calc units; `undefined` if it has no place there. */
export type ToCalc = (v: AxisInput | null | undefined) => number | undefined

/** A `'paper'` coordinate: a plot-area fraction. */
export const paperPosition: ToCalc = v => {
  const n = v === null || v === undefined || v === '' ? NaN : Number(v)
  return isFinite(n) ? n : undefined
}

export function resolveShapes(shapes: readonly ShapeLayout[], toCalc: Record<AxisId, ToCalc>, dfltYRef: YAxisId, dfltLineColor: string): ResolvedShape[] {
  return shapes.flatMap((s, i) => {
    const type = s.type ?? 'rect'
    if (s.visible === false || (type !== 'line' && type !== 'rect')) return []
    const coords = (letter: 'x' | 'y', ref: AxisId | 'paper', v0: ShapeLayout['x0'], v1: ShapeLayout['x1']): ShapeCoords | null => {
      if (ref !== 'paper' && ref.charAt(0) !== letter) return null
      const convert = ref === 'paper' ? paperPosition : toCalc[ref]
      const [c0, c1] = [convert(v0), convert(v1)]
      return c0 === undefined || c1 === undefined ? null : { ref, v0: c0, v1: c1 }
    }
    const x = coords('x', s.xref ?? 'x', s.x0, s.x1)
    const y = coords('y', s.yref ?? dfltYRef, s.y0, s.y1)
    if (!x || !y) return []
    return [{
      i,
      type,
      layer: s.layer === 'below' ? 'below' : 'above',
      x,
      y,
      opacity: s.opacity ?? 1,
      fill: s.fillcolor ?? 'rgba(0,0,0,0)',
      line: { color: s.line?.color ?? dfltLineColor, width: s.line?.width ?? 2, dash: s.line?.dash ?? 'solid' },
    }]
  })
}

/** What the shapes on axis `id` add to its autorange: both coordinates, padded by half the line. */
export function shapeExtremes(shapes: readonly ResolvedShape[], id: AxisId, kind: AxisKind): Extremes[] {
  return shapes.flatMap(s => {
    const { ref, v0, v1 } = id === 'x' ? s.x : s.y
    return ref === id ? [findExtremes([v0, v1], { ppad: s.line.width / 2 }, kind)] : []
  })
}

/** Absolute pixel position on an axis (`Mapped.abs` in `scene.ts`). */
type ToPx = (v: number) => number

function shapeScene(s: ResolvedShape, abs: Record<AxisId, ToPx>, gs: PlotSize): ShapeScene {
  const px = ({ ref, v0, v1 }: ShapeCoords, paper: ToPx) => [v0, v1].map(ref === 'paper' ? paper : abs[ref])
  const [x0, x1] = px(s.x, v => gs.l + gs.w * v)
  const [y0, y1] = px(s.y, v => gs.t + gs.h * (1 - v))
  const clip = `${s.x.ref === 'paper' ? '' : 'x'}${s.y.ref === 'paper' ? '' : 'y'}`
  return {
    i: s.i,
    d: s.type === 'line' ? `M${x0},${y0}L${x1},${y1}` : `M${x0},${y0}H${x1}V${y1}H${x0}Z`,
    fill: s.type === 'line' ? 'none' : s.fill,
    stroke: s.line.width ? s.line.color : 'none',
    strokeWidth: s.line.width,
    dasharray: dashStyle(s.line.dash, s.line.width),
    opacity: s.opacity,
    clip: clip ? clip as 'x' | 'y' | 'xy' : null,
  }
}

/** Shapes by layer, in paint order: under the gridlines (those in paper coordinates first), or over
 *  the traces and axes. */
export function layoutShapes(shapes: readonly ResolvedShape[], abs: Record<AxisId, ToPx>, gs: PlotSize): { below: ShapeScene[], above: ShapeScene[] } {
  const draw = (list: ResolvedShape[]) => list.map(s => shapeScene(s, abs, gs))
  const isPaper = (s: ResolvedShape) => s.x.ref === 'paper' || s.y.ref === 'paper'
  const below = shapes.filter(s => s.layer === 'below')
  return {
    below: draw([...below.filter(isPaper), ...below.filter(s => !isPaper(s))]),
    above: draw(shapes.filter(s => s.layer === 'above')),
  }
}
