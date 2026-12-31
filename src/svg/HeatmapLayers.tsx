/**
 * The `heatmap` module's drawing (`pltly/svg/modules`): a heatmap's cells (on a canvas, from a bitmap a pixel a cell;
 * or as rects), the loupe's cells, its colorbar,
 * and a colorbar highlight (`colorbar.highlight`: the bar's mark, the cells' fade). `<SvgPlot>` passes it to
 * `<SceneSvg heatmap>` when it's given the module, so apps without heatmaps don't bundle it.
 */
import { memo, useLayoutEffect, useMemo, useRef, type SVGProps } from 'react'
import { DEFAULT_FADE_OPACITY } from '../interaction/fade'
import { Label, SegmentLine } from './AxisMarks'
import type { ColorbarScene } from './colorbar'
import { highlightMatch, highlightRange, posOfZ } from './colorbarHighlight'
import { heatmapCells, heatmapSpans, type HeatmapImage } from './heatmap'
import type { HeatmapMark, Scene } from './scene'
import { TextLines } from './TextLines'
import { defaultColorbarLabel, type ColorbarActive, type ColorbarRenderOpts } from './useColorbarHighlight'

type Box = { x: number, y: number, width: number, height: number }
/** Where a canvas draws: the scene's point `(x, y)` at its top left, at `scale` device px a px, `width` × `height`
 *  device px; `clip`: the cells' plot area (its px) */
/** A canvas's view of the plot: its top left (plot px), device px per plot px (`scaleY` down, if not `scale`), size
 *  (device px), and the plot area to clip to */
type CanvasView = { x: number, y: number, scale: number, scaleY?: number, width: number, height: number, clip: Box }

/** Where a heatmap's canvas goes: what shows of it (in `area`), rounded out to whole px, and its size in device px;
 *  `null` when none of it shows */
function heatmapPlacement(image: HeatmapImage, area: Box, dpr: number): { box: Box, width: number, height: number } | null {
  const { floor, ceil, max, min, round } = Math
  const x0 = max(image.x, area.x), x1 = min(image.x + image.width, area.x + area.width)
  const y0 = max(image.y, area.y), y1 = min(image.y + image.height, area.y + area.height)
  if (x1 <= x0 || y1 <= y0) return null
  const box = { x: floor(x0), y: floor(y0), width: ceil(x1) - floor(x0), height: ceil(y1) - floor(y0) }
  return { box, width: round(box.width * dpr), height: round(box.height * dpr) }
}

/** Each bitmap as a canvas to draw from, made once */
const sources = new WeakMap<Uint8ClampedArray, HTMLCanvasElement>()
/** A bitmap's pixels as a canvas (`putImageData`) */
function canvasOf(rgba: Uint8ClampedArray, width: number, height: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  Object.assign(c, { width, height })
  c.getContext('2d')!.putImageData(new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0)
  return c
}

/** What a heatmap's canvas draws from: its bitmap (with a highlight's fade, `alpha` by z: a copy, its unmatched
 *  cells' alpha scaled), or `null` past the bitmap's size */
function heatmapSource(image: HeatmapImage, alpha?: (z: number) => number): HTMLCanvasElement | null {
  const { bitmap } = image
  if (!bitmap) return null
  const { rgba, width, height } = bitmap
  if (!alpha) {
    let c = sources.get(rgba)
    if (!c) sources.set(rgba, c = canvasOf(rgba, width, height))
    return c
  }
  const faded = rgba.slice()
  const { z, xrev, yrev } = image
  for (let j = 0; j < height; j++) {
    const row = z[j], r = yrev ? height - 1 - j : j
    for (let i = 0; i < row.length; i++) {
      const v = row[i]
      if (v === undefined) continue
      const a = alpha(v)
      if (a === 1) continue
      const o = 4 * (r * width + (xrev ? width - 1 - i : i)) + 3
      faded[o] = Math.round(faded[o] * a)
    }
  }
  return canvasOf(faded, width, height)
}

/** A canvas the columns are stretched on, between the bitmap's rows and the plot (`paintHeatmap`) */
let strips: HTMLCanvasElement | undefined

/**
 * Paints a heatmap's cells on a canvas (`view`), clipped to their plot area: its bitmap (`source`) stretched to where
 * the cells go, nearest-neighbor (smoothly with `zsmooth: 'fast'`), so their edges fall on whole device pixels, with
 * no seams. Evenly spaced cells with no gaps (`fast`): one `drawImage`. Else the rows in view, each stretched to its
 * height on a canvas of the columns in view (`strips`), then those columns, each to its width: a draw per row and
 * column, the gaps left clear. Past the bitmap's size (`source` `null`), the cells one by one (`alpha`: each's, a
 * highlight's fade). A frame costs the screen's pixels, and the rows and columns in view, not the cells. `exact`: at
 * the cells' own edges, not the plot's pixels (plotly's), for a view that magnifies them (the loupe).
 */
function paintHeatmap(ctx: CanvasRenderingContext2D, image: HeatmapImage, view: CanvasView, source: HTMLCanvasElement | null, { alpha, opacity = 1, exact = false }: { alpha?: (z: number) => number, opacity?: number, exact?: boolean } = {}) {
  const { max, min, round } = Math
  const { x: ox, y: oy, scale: s, scaleY: sy = s, width: W, height: H, clip } = view
  const cx0 = max(0, round((clip.x - ox) * s)), cx1 = min(W, round((clip.x + clip.width - ox) * s))
  const cy0 = max(0, round((clip.y - oy) * sy)), cy1 = min(H, round((clip.y + clip.height - oy) * sy))
  if (cx1 <= cx0 || cy1 <= cy0) return
  const seen = { x: ox + cx0 / s, y: oy + cy0 / sy, width: (cx1 - cx0) / s, height: (cy1 - cy0) / sy }
  const X = (v: number) => round((image.x + v - ox) * s), Y = (v: number) => round((image.y + v - oy) * sy)
  ctx.save()
  ctx.beginPath()
  ctx.rect(cx0, cy0, cx1 - cx0, cy1 - cy0)
  ctx.clip()
  ctx.globalAlpha = opacity
  if (!source) {
    for (const c of heatmapCells(image, seen, exact)) {
      const [x0, x1, y0, y1] = [X(c.x - image.x), X(c.x + c.width - image.x), Y(c.y - image.y), Y(c.y + c.height - image.y)]
      if (x1 <= x0 || y1 <= y0) continue
      ctx.globalAlpha = opacity * (alpha ? alpha(c.z) : 1)
      ctx.fillStyle = c.color
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
    }
    ctx.restore()
    return
  }
  const { cols, rows, at } = heatmapSpans(image, seen, exact)
  if (cols.length && rows.length) {
    if (image.fast) {
      const [[k0, k1]] = cols, [[r0, r1]] = rows
      const [dx0, dx1, dy0, dy1] = [X(at.cols(k0)[0]), X(at.cols(k1 - 1)[1]), Y(at.rows(r0)[0]), Y(at.rows(r1 - 1)[1])]
      ctx.imageSmoothingEnabled = image.smooth
      if (dx1 > dx0 && dy1 > dy0) ctx.drawImage(source, k0, r0, k1 - k0, r1 - r0, dx0, dy0, dx1 - dx0, dy1 - dy0)
    } else {
      const k0 = cols[0][0], K = cols[cols.length - 1][1] - k0, h = cy1 - cy0
      strips ??= document.createElement('canvas')
      if (strips.width < K || strips.height < h) Object.assign(strips, { width: max(strips.width, K), height: max(strips.height, h) })
      const sc = strips.getContext('2d')!
      sc.imageSmoothingEnabled = false
      sc.clearRect(0, 0, K, h)
      for (const [a, b] of rows) for (let r = a; r < b; r++) {
        const [y0, y1] = at.rows(r)
        const [dy0, dy1] = [Y(y0) - cy0, Y(y1) - cy0]
        if (dy1 > dy0) sc.drawImage(source, k0, r, K, 1, 0, dy0, K, dy1 - dy0)
      }
      ctx.imageSmoothingEnabled = false
      for (const [a, b] of cols) for (let k = a; k < b; k++) {
        const [x0, x1] = at.cols(k)
        const [dx0, dx1] = [X(x0), X(x1)]
        if (dx1 > dx0) ctx.drawImage(strips, k - k0, 0, 1, h, dx0, cy0, dx1 - dx0, h)
      }
    }
  }
  ctx.restore()
}

let canvasOk: boolean | undefined
/** Whether there's a 2D canvas to paint on (none in SSR, nor in jsdom) */
const hasCanvas = () => canvasOk ??= typeof document !== 'undefined' && !!document.createElement('canvas').getContext('2d')

/** What a heatmap's canvas draws from (`heatmapSource`): made when its bitmap or a highlight's fade changes, not as
 *  it moves */
function useHeatmapSource(mark: HeatmapMark, alpha?: (z: number) => number): HTMLCanvasElement | null {
  const { bitmap } = mark.image
  // (a layout's image is new each time; its bitmap, and the cells it's from, are kept)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => heatmapSource(mark.image, alpha), [bitmap, alpha])
}

/** A heatmap's cells on a canvas (in a `<foreignObject>`), as wide as what shows of them, at the screen's
 *  resolution, painted whenever they move (a pan or zoom: each frame) or a highlight's fade changes
 *  (`colorbar.highlight`; `'live'`) */
function HeatmapCanvas({ mark, area, clip, alpha }: { mark: HeatmapMark, area: Box, clip?: string, alpha?: (z: number) => number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const dpr = window.devicePixelRatio || 1
  const { x, y, width, height } = area
  const placed = useMemo(() => heatmapPlacement(mark.image, { x, y, width, height }, dpr), [mark, x, y, width, height, dpr])
  const source = useHeatmapSource(mark, alpha)
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx || !placed) return
    ctx.clearRect(0, 0, placed.width, placed.height)
    paintHeatmap(ctx, mark.image, { x: placed.box.x, y: placed.box.y, scale: dpr, width: placed.width, height: placed.height, clip: { x, y, width, height } }, source, { alpha })
  }, [mark, placed, dpr, source, alpha, x, y, width, height])
  if (!placed) return null
  const { box } = placed
  return (
    <foreignObject className={`pltly-heatmap pltly-heatmap-${alpha ? 'live' : 'canvas'}`} data-trace={mark.trace} x={box.x} y={box.y} width={box.width} height={box.height} opacity={mark.opacity === 1 ? undefined : mark.opacity} clipPath={clip} pointerEvents="none">
      <canvas ref={ref} width={placed.width} height={placed.height} style={{ display: 'block', width: box.width, height: box.height, imageRendering: cellsRendering(mark.image) }} />
    </foreignObject>
  )
}

/** A colorbar highlight's fade on a heatmap: the matching range, and what the rest fade to */
type HeatmapFade = { range: [number, number], opacity: number }

/** How a heatmap's canvas scales, where the browser scales it (a zoom; a position between device pixels):
 *  nearest-neighbor, so its cells' edges stay sharp; a smooth heatmap's (`zsmooth`) blended, as it means to be */
const cellsRendering = (image: HeatmapImage) => image.smooth ? undefined : 'pixelated'

/** A heatmap (plotly `g.hm`): on a canvas (`HeatmapCanvas`); as rects (`crispEdges`) where there's no canvas, and in
 *  a document of its own (`standalone`: `sceneToSvg`). Highlighted (`fade`), its unmatched cells faded. */
export const HeatmapNode = memo(function HeatmapNode({ mark, area, clip, standalone, fade }: { mark: HeatmapMark, area: Box, clip?: string, standalone?: boolean, fade?: HeatmapFade }) {
  const canvas = !standalone && hasCanvas()
  const alpha = useMemo(() => fade && ((z: number) => highlightMatch(z, fade.range, mark.zrange) ? 1 : fade.opacity), [fade, mark.zrange])
  if (canvas) return <HeatmapCanvas mark={mark} area={area} clip={clip} alpha={alpha} />
  const opacity = mark.opacity === 1 ? undefined : mark.opacity
  return (
    <g className="pltly-heatmap" data-trace={mark.trace} opacity={opacity} clipPath={clip} shapeRendering="crispEdges">
      {heatmapCells(mark.image, area).map((c, i) => {
        const a = alpha?.(c.z) ?? 1
        return <rect key={i} x={c.x} y={c.y} width={c.width} height={c.height} fill={c.color} fillOpacity={a === 1 ? undefined : a} />
      })}
    </g>
  )
})

/** The loupe's cells (`<HoverLayer loupe>`): each heatmap's around `at`, magnified `k` times, painted on a canvas of
 *  its own (`size` px across, centered on the loupe's), from the same bitmaps (a `<use>` of the marks draws the rest
 *  over them, but can't copy a canvas's pixels) */
export function HeatmapLoupe({ heatmaps, at, k, size }: { heatmaps: { mark: HeatmapMark, clip: Box }[], at: { x: number, y: number }, k: { x: number, y: number }, size: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const dpr = window.devicePixelRatio || 1
  const px = Math.round(size * dpr)
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, px, px)
    const [rx, ry] = [size / 2 / k.x, size / 2 / k.y]
    for (const { mark, clip } of heatmaps) {
      paintHeatmap(ctx, mark.image, { x: at.x - rx, y: at.y - ry, scale: k.x * dpr, scaleY: k.y * dpr, width: px, height: px, clip }, heatmapSource(mark.image), { opacity: mark.opacity, exact: true })
    }
  }, [heatmaps, at.x, at.y, k.x, k.y, size, px, dpr])
  return (
    <foreignObject className="pltly-loupe-cells" x={-size / 2} y={-size / 2} width={size} height={size} pointerEvents="none">
      <canvas ref={ref} width={px} height={px} style={{ display: 'block', width: size, height: size, imageRendering: 'pixelated' }} />
    </foreignObject>
  )
}

/** A colorbar's highlight, as drawn: its value, the range it picks, the marker's text, what the rest fade to, which
 *  side of the bar the plot is on */
type ColorbarMark = { z: number, range: [number, number], label: string, fadeOpacity: number, plotSide: 'left' | 'right' | 'top' | 'bottom', halo: string }

/** plotly: colorbar/draw.ts — background, the scale as a gradient (up the bar, or along a horizontal one), ticks and
 *  labels, title, outline. With a highlight (`colorbar.highlight`), the bar faded outside its range, a line across it
 *  at its value and its label on the plot's side; `props`: an interactive bar's handlers. */
export function ColorbarLayer({ cb, id, mark, focused, props }: { cb: ColorbarScene, id: string, mark?: ColorbarMark | null, focused?: boolean, props?: SVGProps<SVGGElement> }) {
  const { bg, fill, outline, tickMarks, labels, font, title } = cb
  const h = cb.orientation === 'h'
  const range = mark && [posOfZ(cb, mark.range[0]), posOfZ(cb, mark.range[1])].sort((a, b) => a - b)
  const at = mark && posOfZ(cb, mark.z)
  // the line across the bar at the value, 4px past each side
  const line = at === null || at === undefined ? null
    : h ? { x1: at, x2: at, y1: fill.y - 4, y2: fill.y + fill.height + 4 }
    : { x1: fill.x - 4, x2: fill.x + fill.width + 4, y1: at, y2: at }
  const text = mark && at !== null && at !== undefined && (
    mark.plotSide === 'top' ? { x: at, y: fill.y - 8, dy: undefined, anchor: 'middle' as const }
    : mark.plotSide === 'bottom' ? { x: at, y: fill.y + fill.height + 8, dy: '0.75em', anchor: 'middle' as const }
    : mark.plotSide === 'left' ? { x: fill.x - 8, y: at, dy: '0.35em', anchor: 'end' as const }
    : { x: fill.x + fill.width + 8, y: at, dy: '0.35em', anchor: 'start' as const })
  return (
    <g className="pltly-colorbar" data-trace={cb.trace} {...props}>
      {focused && <rect className="pltly-colorbar-focus" x={bg.x - 2} y={bg.y - 2} width={bg.width + 4} height={bg.height + 4} rx={4} fill="none" stroke={font.color} strokeWidth={1.5} strokeOpacity={0.8} pointerEvents="none" />}
      <rect className="pltly-cbbg" x={bg.x} y={bg.y} width={bg.width} height={bg.height} fill={bg.fill} stroke={bg.stroke} strokeWidth={bg.strokeWidth} />
      <defs>
        <linearGradient id={id} x1={0} y1={h ? 0 : 1} x2={h ? 1 : 0} y2={0}>
          {fill.stops.map((s, i) => <stop key={i} offset={`${s.offset * 100}%`} stopColor={s.color} stopOpacity={s.opacity} />)}
        </linearGradient>
        {range && (
          <clipPath id={`${id}-range`}>
            {h
              ? <rect x={range[0]} y={fill.y} width={range[1] - range[0]} height={fill.height} />
              : <rect x={fill.x} y={range[0]} width={fill.width} height={range[1] - range[0]} />}
          </clipPath>
        )}
      </defs>
      <rect className="pltly-cbfill" x={fill.x} y={fill.y} width={fill.width} height={fill.height} fill={`url(#${id})`} opacity={mark ? mark.fadeOpacity : undefined} />
      {range && <rect className="pltly-cbfill-range" x={fill.x} y={fill.y} width={fill.width} height={fill.height} fill={`url(#${id})`} clipPath={`url(#${id}-range)`} />}
      <g className="pltly-cbaxis">
        {tickMarks && tickMarks.segments.map((s, i) => <SegmentLine key={i} s={s} stroke={tickMarks.color} width={tickMarks.width} />)}
        {labels.map((l, i) => <Label key={i} label={l} font={font} />)}
      </g>
      {title && (
        <text className="pltly-cbtitle" x={title.x} y={title.y} textAnchor="start" fontSize={title.font.size} fill={title.font.color} fontFamily={title.font.family} style={{ whiteSpace: 'pre' }}>
          <TextLines lines={title.lines} x={title.x} y={title.y} />
        </text>
      )}
      <rect className="pltly-cboutline" x={outline.x} y={outline.y} width={outline.width} height={outline.height} fill="none" stroke={outline.stroke} strokeWidth={outline.strokeWidth} />
      {mark && line && text && (
        <g className="pltly-colorbar-mark" pointerEvents="none">
          <line {...line} stroke={mark.halo} strokeWidth={4} />
          <line className="pltly-colorbar-line" {...line} stroke={font.color} strokeWidth={2} />
          <text
            className="pltly-colorbar-label"
            x={text.x}
            y={text.y}
            dy={text.dy}
            textAnchor={text.anchor}
            fontSize={font.size}
            fontFamily={font.family}
            fill={font.color}
            stroke={mark.halo}
            strokeWidth={4}
            strokeLinejoin="round"
            paintOrder="stroke"
          >
            {mark.label}
          </text>
        </g>
      )}
    </g>
  )
}

/** A colorbar highlight as drawn: the heatmap's fade, and the bar's mark */
export interface ActiveHighlight { trace: number, fade: HeatmapFade, mark: ColorbarMark }

/** The highlight at `active` (a value on a trace's bar), as drawn; `null` when that bar has none */
export function activeHighlight(scene: Scene, active: ColorbarActive, colorbar?: Pick<ColorbarRenderOpts, 'fadeOpacity' | 'label'>): ActiveHighlight | null {
  const cb = scene.colorbars.find(c => c.trace === active.trace && c.highlight)
  if (!cb) return null
  const range = highlightRange(active.z, cb.highlight!, cb.zrange)
  const fadeOpacity = colorbar?.fadeOpacity ?? DEFAULT_FADE_OPACITY
  const label = colorbar?.label ? colorbar.label(active.z, active.trace) : defaultColorbarLabel(cb, active.z)
  const { plot } = scene
  const mark: ColorbarMark = {
    z: active.z, range, label, fadeOpacity,
    plotSide: cb.orientation === 'h'
      ? cb.fill.y + cb.fill.height / 2 > plot.y + plot.height / 2 ? 'top' : 'bottom'
      : cb.fill.x + cb.fill.width / 2 > plot.x + plot.width / 2 ? 'left' : 'right',
    halo: scene.paperBg,
  }
  return { trace: active.trace, fade: { range, opacity: fadeOpacity }, mark }
}
