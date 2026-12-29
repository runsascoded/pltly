/**
 * `layout.shapes`: lines, rects and paths on the axes or in paper coordinates, sized in their units or in px
 * (`*sizemode: 'pixel'`).
 *
 * Source (tripwire rule): plotly `src/components/shapes/` — `defaults.ts`, `calc_autorange.ts`
 * (`shapeBounds`, `calcPaddingOptions`), `draw.ts#drawOne` (layer choice, `setClipPath`),
 * `helpers.ts#getPathString` / `convertPath`, `constants.ts` (path segments).
 *
 * Not covered (callers reject them): `circle`, `layer: 'between'`, `label`, `* domain` refs, category shifts, legend
 * entries, editing. Unlike plotly, a shape with a missing or unusable coordinate isn't drawn (plotly puts it at 1/4
 * and 3/4 of the axis).
 */
import { findExtremes, type AxisKind, type Extremes } from './autorange'
import { dashStyle } from './dash'
import type { PlotSize } from './margins'
import { letterOf, type AxisId, type AxisInput, type ShapeLayout, type XAxisId, type YAxisId } from './schema'

/** Which axis positions a coordinate, or the plot area (`0`–`1`, up from the bottom). */
export type PositionRef = AxisId | 'paper'

/** A shape along one axis. `v0` / `v1`: its two coordinates, or a path's extent (its drawn points' least and most). */
interface ShapeCoords {
  ref: PositionRef
  /** `*sizemode: 'pixel'`: where the px values (`v0` / `v1`, a path's) are measured from, right and up. */
  anchor: number | null
  v0: number
  v1: number
}

/** A `type: 'path'` segment: its command, and its params, each on `x` or `y` (calc units, paper fractions, or px
 *  with `*sizemode: 'pixel'`). */
export interface PathSegment { cmd: string, params: { dim: 'x' | 'y', v: number }[] }

export interface ResolvedShape {
  /** Index in `layout.shapes`. */
  i: number
  type: 'line' | 'rect' | 'path'
  /** `type: 'path'`'s segments. */
  path: PathSegment[] | null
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
  clip: ClipAxes | null
}

/** plotly's clip ids (`clip<uid><id>`): an x and a y axis (a subplot's plot area), or one of them, spanning the
 *  paper the other way. */
export type ClipAxes = XAxisId | YAxisId | `${XAxisId}${YAxisId}`

/** The clip for something on an axis or paper, each way (`null`: paper both ways). */
export function clipAxes(x: AxisId | 'paper', y: AxisId | 'paper'): ClipAxes | null {
  const id = `${x === 'paper' ? '' : x}${y === 'paper' ? '' : y}`
  return id ? id as ClipAxes : null
}

/** A layout coordinate on an axis → calc units; `undefined` if it has no place there. */
export type ToCalc = (v: AxisInput | null | undefined) => number | undefined

/** A `'paper'` coordinate: a plot-area fraction. */
export const paperPosition: ToCalc = v => {
  const n = v === null || v === undefined || v === '' ? NaN : Number(v)
  return isFinite(n) ? n : undefined
}

// plotly: shapes/constants.ts — path segments and params, which params are on x / y, and the drawn point's
const SEGMENT_RE = /[MLHVQCTSZ][^MLHVQCTSZ]*/g
const PARAM_RE = /[^\s,]+/g
const PARAM_DIMS: Record<string, ('x' | 'y')[]> = {
  M: ['x', 'y'], L: ['x', 'y'], H: ['x'], V: ['y'], Q: ['x', 'y', 'x', 'y'], C: ['x', 'y', 'x', 'y', 'x', 'y'], T: ['x', 'y'], S: ['x', 'y', 'x', 'y'], Z: [],
}
// (plotly's `S` y index, 5, is past its 4 params: an `S`'s y never counts)
const DRAWN: Record<string, { x?: number, y?: number }> = {
  M: { x: 0, y: 1 }, L: { x: 0, y: 1 }, H: { x: 0 }, V: { y: 0 }, Q: { x: 2, y: 3 }, C: { x: 4, y: 5 }, T: { x: 0, y: 1 }, S: { x: 2, y: 5 }, Z: {},
}

/** A path's segments, its params converted; `null` if one has no place on its axis, or a segment is short. Params
 *  past a command's count are dropped, as plotly drops them. Dates may use `_` for the space, as in plotly. */
function parsePath(path: string, convert: Record<'x' | 'y', (v: string) => number | undefined>): PathSegment[] | null {
  const segments: PathSegment[] = []
  for (const seg of path.match(SEGMENT_RE) ?? []) {
    const cmd = seg.charAt(0)
    const dims = PARAM_DIMS[cmd]
    const raw = seg.slice(1).match(PARAM_RE) ?? []
    if (raw.length < dims.length) return null
    const params: PathSegment['params'] = []
    for (const [k, dim] of dims.entries()) {
      const v = convert[dim](raw[k])
      if (v === undefined) return null
      params.push({ dim, v })
    }
    segments.push({ cmd, params })
  }
  return segments.length ? segments : null
}

/** The least and most of a path's drawn points along `dim` (plotly `shapeBounds`, `extractPathCoords`). */
function pathExtent(path: PathSegment[], dim: 'x' | 'y'): [number, number] | null {
  const drawn = path.flatMap(({ cmd, params }) => {
    const k = DRAWN[cmd][dim]
    return k === undefined || k >= params.length ? [] : [params[k].v]
  })
  return drawn.length ? [Math.min(...drawn), Math.max(...drawn)] : null
}

export function resolveShapes(shapes: readonly ShapeLayout[], toCalc: Record<AxisId, ToCalc>, dfltRefs: { x: XAxisId, y: YAxisId }, dfltLineColor: string): ResolvedShape[] {
  return shapes.flatMap((s, i) => {
    const type = s.type ?? (s.path ? 'path' : 'rect')
    if (s.visible === false || s.visible === 'legendonly' || (type !== 'line' && type !== 'rect' && type !== 'path')) return []
    const refs = { x: s.xref ?? dfltRefs.x, y: s.yref ?? dfltRefs.y }
    if ((['x', 'y'] as const).some(l => refs[l] !== 'paper' && refs[l].charAt(0) !== l)) return []
    const pixel = { x: s.xsizemode === 'pixel', y: s.ysizemode === 'pixel' }
    const onAxis = (l: 'x' | 'y') => refs[l] === 'paper' ? paperPosition : toCalc[refs[l] as AxisId]
    const toPx = (v: AxisInput | null | undefined) => {
      const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
      return isFinite(n) ? n : undefined
    }
    const [ax, ay] = [pixel.x ? onAxis('x')(s.xanchor) : null, pixel.y ? onAxis('y')(s.yanchor) : null]
    if (ax === undefined || ay === undefined) return []
    const anchors = { x: ax, y: ay }
    const value = (l: 'x' | 'y') => pixel[l] ? toPx : (v: AxisInput | null | undefined) => onAxis(l)(typeof v === 'string' ? v.replace('_', ' ') : v)
    let path: PathSegment[] | null = null
    let ext: Record<'x' | 'y', [number, number] | null>
    if (type === 'path') {
      path = s.path ? parsePath(s.path, { x: value('x'), y: value('y') }) : null
      if (!path) return []
      ext = { x: pathExtent(path, 'x'), y: pathExtent(path, 'y') }
    } else {
      const pair = (l: 'x' | 'y', v0: AxisInput | null | undefined, v1: AxisInput | null | undefined): [number, number] | null => {
        const [c0, c1] = [value(l)(v0), value(l)(v1)]
        return c0 === undefined || c1 === undefined ? null : [c0, c1]
      }
      ext = { x: pair('x', s.x0, s.x1), y: pair('y', s.y0, s.y1) }
      if (!ext.x || !ext.y) return []
    }
    // (a path with no drawn point along an axis: plotly leaves that axis's autorange alone; so does `NaN`)
    const coords = (l: 'x' | 'y'): ShapeCoords => ({ ref: refs[l] as PositionRef, anchor: anchors[l], v0: ext[l]?.[0] ?? NaN, v1: ext[l]?.[1] ?? NaN })
    return [{
      i,
      type,
      path,
      layer: s.layer === 'below' ? 'below' : 'above',
      x: coords('x'),
      y: coords('y'),
      opacity: s.opacity ?? 1,
      fill: s.fillcolor ?? 'rgba(0,0,0,0)',
      line: { color: s.line?.color ?? dfltLineColor, width: s.line?.width ?? 2, dash: s.line?.dash ?? 'solid' },
    }]
  })
}

/** What the shapes on axis `id` add to its autorange: both coordinates (a path's extent), padded by half the line;
 *  or, sized in px, the anchor, padded past it by the px they reach (plotly `calcPaddingOptions`). */
export function shapeExtremes(shapes: readonly ResolvedShape[], id: AxisId, kind: AxisKind): Extremes[] {
  return shapes.flatMap(s => {
    const { ref, anchor, v0, v1 } = letterOf(id) === 'x' ? s.x : s.y
    if (ref !== id) return []
    const ppad = s.line.width / 2
    if (anchor === null) return isNaN(v0) ? [] : [findExtremes([v0, v1], { ppad }, kind)]
    const [lo, hi] = isNaN(v0) ? [0, 0] : [Math.min(v0, v1), Math.max(v0, v1)]
    return [findExtremes([anchor, anchor], { ppadMin: lo < 0 ? -lo + ppad : ppad, ppadMax: hi > 0 ? hi + ppad : ppad }, kind)]
  })
}

/** Absolute pixel position on an axis (`Mapped.abs` in `scene.ts`). */
type ToPx = (v: number) => number

function shapeScene(s: ResolvedShape, abs: Record<AxisId, ToPx>, gs: PlotSize): ShapeScene {
  const paper = { x: (v: number) => gs.l + gs.w * v, y: (v: number) => gs.t + gs.h * (1 - v) }
  /** A value along `dim` → px: on its axis or the plot area, or px right of / up from the anchor. */
  const px = (dim: 'x' | 'y') => {
    const { ref, anchor } = s[dim]
    const toPx = ref === 'paper' ? paper[dim] : abs[ref]
    if (anchor === null) return toPx
    const at = toPx(anchor)
    return dim === 'x' ? (v: number) => at + v : (v: number) => at - v
  }
  const X = px('x'), Y = px('y')
  const [x0, x1, y0, y1] = [X(s.x.v0), X(s.x.v1), Y(s.y.v0), Y(s.y.v1)]
  const d = s.path
    ? s.path.map(({ cmd, params }) => cmd + params.map(({ dim, v }) => (dim === 'x' ? X : Y)(v)).join(',')).join('')
    : s.type === 'line' ? `M${x0},${y0}L${x1},${y1}` : `M${x0},${y0}H${x1}V${y1}H${x0}Z`
  return {
    i: s.i,
    d,
    fill: s.type === 'line' ? 'none' : s.fill,
    stroke: s.line.width ? s.line.color : 'none',
    strokeWidth: s.line.width,
    dasharray: dashStyle(s.line.dash, s.line.width),
    opacity: s.opacity,
    clip: clipAxes(s.x.ref, s.y.ref),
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
