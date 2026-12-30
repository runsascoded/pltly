/**
 * The `heatmap` module's drawing (`pltly/svg/modules`): a heatmap's cells (on a canvas, or as rects), its colorbar,
 * and a colorbar highlight (`colorbar.highlight`: the bar's mark, the cells' fade). `<SvgPlot>` passes it to
 * `<SceneSvg heatmap>` when it's given the module, so apps without heatmaps don't bundle it.
 */
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type SVGProps } from 'react'
import { DEFAULT_FADE_OPACITY } from '../interaction/fade'
import { Label, SegmentLine } from './AxisMarks'
import type { ColorbarScene } from './colorbar'
import { highlightMatch, highlightRange, posOfZ } from './colorbarHighlight'
import type { HeatmapCell, HeatmapImage } from './heatmap'
import type { HeatmapMark, Scene } from './scene'
import { TextLines } from './TextLines'
import { defaultColorbarLabel, type ColorbarActive, type ColorbarRenderOpts } from './useColorbarHighlight'

type Box = { x: number, y: number, width: number, height: number }
type Placement = { box: Box, width: number, height: number }

/** ms a heatmap's placement holds still before its image encodes: a pan or zoom draws a live canvas each frame
 *  meanwhile, and doesn't queue an encode a frame */
const ENCODE_AFTER_MS = 150

/** Where a heatmap's canvas goes: what shows of it (in `area`), at `dpr` device pixels a pixel, so cells' edges fall
 *  on whole device pixels, with no seams and no stretching (no `image-rendering: pixelated`, which Safari lacks for SVG
 *  images); smooth ones (`zsmooth: 'fast'`), a pixel a cell, for the browser to stretch, as plotly's are. `null` when
 *  none of it shows. */
function heatmapPlacement(image: HeatmapImage, area: Box, dpr: number): Placement | null {
  const { floor, ceil, max, min, round } = Math
  if (image.smooth) return { box: { x: image.x, y: image.y, width: image.width, height: image.height }, width: image.pxWidth, height: image.pxHeight }
  const x0 = max(image.x, area.x), x1 = min(image.x + image.width, area.x + area.width)
  const y0 = max(image.y, area.y), y1 = min(image.y + image.height, area.y + area.height)
  if (x1 <= x0 || y1 <= y0) return null
  const box = { x: floor(x0), y: floor(y0), width: ceil(x1) - floor(x0), height: ceil(y1) - floor(y0) }
  return { box, width: round(box.width * dpr), height: round(box.height * dpr) }
}

/** Paints a heatmap's cells on a canvas placed by `heatmapPlacement`; `alpha`: each cell's (a highlight's fade) */
function paintHeatmap(ctx: CanvasRenderingContext2D, image: HeatmapImage, { box, width, height }: Placement, dpr: number, alpha?: (c: HeatmapCell) => number) {
  const { round } = Math
  const fill = (c: HeatmapCell, x: number, y: number, w: number, h: number) => {
    ctx.globalAlpha = alpha ? alpha(c) : 1
    ctx.fillStyle = c.color
    ctx.fillRect(x, y, w, h)
  }
  if (image.smooth) {
    for (const c of image.cells) fill(c, c.x0, c.y0, c.x1 - c.x0, c.y1 - c.y0)
    return
  }
  const sx = image.width / image.pxWidth * dpr, sy = image.height / image.pxHeight * dpr
  const ox = (image.x - box.x) * dpr, oy = (image.y - box.y) * dpr
  for (const c of image.cells) {
    const cx0 = round(ox + c.x0 * sx), cx1 = round(ox + c.x1 * sx)
    const cy0 = round(oy + c.y0 * sy), cy1 = round(oy + c.y1 * sy)
    if (cx1 <= 0 || cy1 <= 0 || cx0 >= width || cy0 >= height || cx1 === cx0 || cy1 === cy0) continue
    fill(c, cx0, cy0, cx1 - cx0, cy1 - cy0)
  }
}

let canvasOk: boolean | undefined
/** Whether there's a 2D canvas to paint on (none in SSR, nor in jsdom) */
const hasCanvas = () => canvasOk ??= typeof document !== 'undefined' && !!document.createElement('canvas').getContext('2d')

/** A heatmap's cells as an image, for the loupe's `<use>` (`heatmapPlacement`): painted on a canvas, encoded off the
 *  main thread (`toBlob`; a PNG of a big, noisy grid takes `toDataURL` ~200ms, and a phone seconds) and decoded before
 *  it shows, once the placement has held still `ENCODE_AFTER_MS`. The last image, and whether it's this placement's
 *  (`current`: a pan, zoom or resize since makes it stale, and `<HeatmapNode>` draws a live canvas till the next is
 *  ready, so the cells keep up with the axes). `null` until the first is; `'empty'` when none of the heatmap shows.
 *  Each URL is revoked once its image is replaced. Chrome encodes in idle time: an app animating meanwhile (a
 *  `requestAnimationFrame` loop) holds the image back. */
function useHeatmapImage(mark: HeatmapMark, area: Box, dpr: number, enabled: boolean): { href: string, box: Box, current: boolean } | 'empty' | null {
  const [image, setImage] = useState<{ href: string, placed: Placement } | null>(null)
  const { x, y, width, height } = area
  const placed = useMemo(() => enabled ? heatmapPlacement(mark.image, { x, y, width, height }, dpr) : null, [enabled, mark, x, y, width, height, dpr])
  useEffect(() => {
    if (!placed) return
    let current = true
    const timer = setTimeout(() => {
      const canvas = document.createElement('canvas')
      canvas.width = placed.width
      canvas.height = placed.height
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      paintHeatmap(ctx, mark.image, placed, dpr)
      canvas.toBlob(async blob => {
        if (!blob || !current) return
        const href = URL.createObjectURL(blob)
        const img = new Image()
        img.src = href
        await img.decode().catch(() => {})
        if (current) setImage({ href, placed })
        else URL.revokeObjectURL(href)
      }, 'image/png')
    }, ENCODE_AFTER_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [placed, mark, dpr])
  useEffect(() => {
    if (!image) return
    const { href } = image
    return () => URL.revokeObjectURL(href)
  }, [image])
  if (enabled && !placed) return 'empty'
  return image && { href: image.href, box: image.placed.box, current: image.placed === placed }
}

/** A heatmap's cells on a live canvas (in a `<foreignObject>`), painted (~1ms for a year of days) whenever its mark,
 *  placement or fade change: an interactive plot's heatmap (`'canvas'`); a highlighted one's (`'live'`:
 *  `colorbar.highlight`, repainted as the value moves); or (`'pending'`) one whose image for where it is now is still
 *  encoding (with the loupe), so it shows at once and keeps up with its axes. */
function HeatmapLive({ mark, area, clip, alpha, kind }: { mark: HeatmapMark, area: Box, clip?: string, alpha?: (c: HeatmapCell) => number, kind: 'canvas' | 'live' | 'pending' }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const dpr = window.devicePixelRatio || 1
  const { x, y, width, height } = area
  const placed = useMemo(() => heatmapPlacement(mark.image, { x, y, width, height }, dpr), [mark, x, y, width, height, dpr])
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx || !placed) return
    ctx.clearRect(0, 0, placed.width, placed.height)
    paintHeatmap(ctx, mark.image, placed, dpr, alpha)
  }, [mark, placed, dpr, alpha])
  if (!placed) return null
  const { box } = placed
  return (
    <foreignObject className={`pltly-heatmap pltly-heatmap-${kind}`} data-trace={mark.trace} x={box.x} y={box.y} width={box.width} height={box.height} opacity={mark.opacity === 1 ? undefined : mark.opacity} clipPath={clip} pointerEvents="none">
      <canvas ref={ref} width={placed.width} height={placed.height} style={{ display: 'block', width: box.width, height: box.height, imageRendering: cellsRendering(mark.image) }} />
    </foreignObject>
  )
}

/** A colorbar highlight's fade on a heatmap: the matching range, and what the rest fade to */
type HeatmapFade = { range: [number, number], opacity: number }

/** How a heatmap's bitmap scales: its cells (drawn 1:1 to device pixels) nearest-neighbor, so magnified (the loupe's
 *  `<use>`, or a browser's zoom) their edges stay sharp; a smooth heatmap's (`zsmooth`, a pixel a cell) blended, as it
 *  means to be */
const cellsRendering = (image: HeatmapImage) => image.smooth ? undefined : 'pixelated'

/** A heatmap (plotly `g.hm`): on a live canvas; in an `<image>` where the marks are cloned (`encode`: the loupe's
 *  `<use>`, which a canvas's pixels don't come along to), a live canvas until the one for its placement is encoded;
 *  as rects (`crispEdges`) where there's no canvas, and in a document of its own (`standalone`). Highlighted (`fade`),
 *  on a live canvas, or rects. */
export const HeatmapNode = memo(function HeatmapNode({ mark, area, clip, standalone, fade, encode }: { mark: HeatmapMark, area: Box, clip?: string, standalone?: boolean, fade?: HeatmapFade, encode?: boolean }) {
  const { image } = mark
  const canvas = !standalone && hasCanvas()
  const alpha = useMemo(() => fade && ((c: HeatmapCell) => highlightMatch(c.z, fade.range, mark.zrange) ? 1 : fade.opacity), [fade, mark.zrange])
  // (encoded while highlighted too, so it's ready when the highlight ends)
  const drawn = useHeatmapImage(mark, area, canvas ? window.devicePixelRatio || 1 : 1, canvas && !!encode)
  const opacity = mark.opacity === 1 ? undefined : mark.opacity
  if (canvas && alpha) return <HeatmapLive mark={mark} area={area} clip={clip} alpha={alpha} kind="live" />
  if (canvas && !encode) return <HeatmapLive mark={mark} area={area} clip={clip} kind="canvas" />
  if (drawn === 'empty') return null
  if (canvas) {
    if (!drawn?.current) return <HeatmapLive mark={mark} area={area} clip={clip} kind="pending" />
    const { box } = drawn
    return <image className="pltly-heatmap" data-trace={mark.trace} href={drawn.href} x={box.x} y={box.y} width={box.width} height={box.height} preserveAspectRatio="none" imageRendering={cellsRendering(image)} opacity={opacity} clipPath={clip} />
  }
  const sx = image.width / image.pxWidth, sy = image.height / image.pxHeight
  return (
    <g className="pltly-heatmap" data-trace={mark.trace} opacity={opacity} clipPath={clip} shapeRendering="crispEdges">
      {image.cells.map((c, i) => {
        const a = alpha?.(c) ?? 1
        return <rect key={i} x={image.x + c.x0 * sx} y={image.y + c.y0 * sy} width={(c.x1 - c.x0) * sx} height={(c.y1 - c.y0) * sy} fill={c.color} fillOpacity={a === 1 ? undefined : a} />
      })}
    </g>
  )
})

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
