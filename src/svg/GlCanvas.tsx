/**
 * `scattergl` traces, drawn on a canvas over the plot: plotly draws them with WebGL, on a canvas above its SVG traces
 * and axes, each subplot's clipped to it. Here a 2D canvas, in a `<foreignObject>` (so the legend, annotations and
 * hover labels stay above it): per trace, its line, then its markers, as copies of one drawn marker (a "sprite") per
 * size. Markers' opacity is theirs times the trace's, lines' the trace's (plotly's).
 */
import { useEffect, useLayoutEffect, useRef } from 'react'
import type { ScatterMark } from './scene'
import { symbolPath, type MarkerSymbol } from './symbols'

const { ceil, PI, round } = Math

/** Draws before the browser paints; on a server (where there's no canvas to draw on), `useEffect`, which doesn't warn. */
const useDrawEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

/** A trace's canvas marks, and the rect its subplot clips them to. */
export interface GlTrace {
  mark: ScatterMark
  clip: { x: number, y: number, width: number, height: number }
}

/** `<GlCanvas>` redraws when `traces` changes (not when its `<SceneSvg>` re-renders for another reason). */
export function GlCanvas({ traces, width, height }: { traces: GlTrace[], width: number, height: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useDrawEffect(() => {
    const canvas = ref.current
    // (none outside a browser, e.g. jsdom)
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = round(width * dpr)
    canvas.height = round(height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    drawGl(ctx, traces, dpr)
  }, [traces, width, height])
  return (
    <foreignObject className="pltly-gl" x={0} y={0} width={width} height={height} pointerEvents="none">
      <canvas ref={ref} data-traces={traces.map(t => t.mark.trace).join(',')} style={{ display: 'block', width, height, pointerEvents: 'none' }} />
    </foreignObject>
  )
}

/** Draws `traces` (in order: each one's line, then its markers) on `ctx`, in CSS px; `dpr`: the sprites' scale. */
export function drawGl(ctx: CanvasRenderingContext2D, traces: GlTrace[], dpr: number): void {
  for (const { mark, clip } of traces) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(clip.x, clip.y, clip.width, clip.height)
    ctx.clip()
    const { line, markers } = mark
    if (line && line.width > 0 && line.segments.length) {
      ctx.globalAlpha = mark.opacity
      ctx.strokeStyle = line.color
      ctx.lineWidth = line.width
      ctx.lineJoin = 'round'
      ctx.setLineDash(line.dasharray ? line.dasharray.split(',').map(Number) : [])
      ctx.beginPath()
      for (const seg of line.segments) {
        seg.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
      }
      ctx.stroke()
    }
    if (markers && markers.points.length) {
      ctx.globalAlpha = mark.opacity * markers.opacity
      const sprites = new Map<number, Sprite | null>()
      for (const p of markers.points) {
        const r = p.r ?? markers.r
        if (!sprites.has(r)) sprites.set(r, markerSprite(markers.symbol, r, markers.color, markers.line.color, markers.line.width, dpr))
        const s = sprites.get(r)
        if (s) ctx.drawImage(s.canvas, p.x - s.half, p.y - s.half, 2 * s.half, 2 * s.half)
      }
    }
    ctx.restore()
  }
}

interface Sprite {
  canvas: HTMLCanvasElement
  /** Half its width (and height), in CSS px; the marker's center is at its middle. */
  half: number
}

/** One marker, drawn on a canvas of its own at `dpr` (`null` for one with nothing to draw). */
function markerSprite(symbol: MarkerSymbol, r: number, fill: string, stroke: string, strokeWidth: number, dpr: number): Sprite | null {
  if (!(r > 0)) return null
  // (some symbols reach past `r`, e.g. `'diamond'`'s 1.3r)
  const half = 2 * r + strokeWidth / 2 + 1
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = ceil(2 * half * dpr)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(dpr, 0, 0, dpr, half * dpr, half * dpr)
  const d = symbolPath(symbol, r)
  const path = new Path2D(d ?? undefined)
  if (d === null) path.arc(0, 0, r, 0, 2 * PI)
  ctx.fillStyle = fill
  ctx.fill(path)
  if (strokeWidth > 0) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = strokeWidth
    ctx.stroke(path)
  }
  return { canvas, half }
}
