/**
 * `<SvgPlot>`'s hover layer: pointer → `hoverPoints` → `hoverLabels` → SVG, with plotly-compatible
 * `onHover` / `onUnhover` events. It owns the pointer state, so a pointer move re-renders only this
 * layer (the `Scene`, marks and legend are untouched).
 *
 * Gestures, matching the plotly backend (`usePlotlyHoverDismiss` + plotly's own handlers):
 * - mouse: moving over the plot area hovers; leaving it (or moving onto the legend, or an
 *   annotation with `captureevents`) unhovers.
 * - touch: a tap on the plot area shows the hover at the tap point (without an `onHover` event,
 *   as plotly's tap-to-click path); a drag/scroll clears it, even when it ends on the plot; a tap
 *   off the plot clears it (`src/interaction/hoverDismiss.ts`, shared with the plotly backend).
 * - a click or tap on the plot area emits `onClick` with the points it hovers (a drag doesn't).
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Scene } from './scene'
import type { MeasureText } from './legend'
import type { Trace } from './schema'
import { defaultMeasureText } from './measure'
import { hoverChanged, hoverPoints, placedEventPoint, type HoverResult, type PlacedEventPoint } from './hover'
import { hoverLabels } from './hoverLabels'
import { BarSwatch } from './PatternFill'
import { TextAt } from './TextLines'
import { listenHoverDismiss } from '../interaction/hoverDismiss'
import { movedBeyondTap, pointOf, type Point } from '../interaction/tap'

/** plotly `plotly_hover` / `plotly_unhover` event data (the fields consumers read). */
export interface HoverEvent {
  points: PlacedEventPoint[]
  event?: Event
  /** Pointer position in data space (linear; ms on date axes), plotly `xvals` / `yvals`. */
  xvals?: number[]
  yvals?: number[]
}

export interface HoverLayerProps {
  scene: Scene
  /** The caller's traces (`points[i].data` refers to these, not to styled copies). */
  data: readonly Trace[]
  measureText?: MeasureText
  onHover?: (e: HoverEvent) => void
  onUnhover?: (e: HoverEvent) => void
  /** plotly `plotly_click`: a click/tap on the plot area that hits at least one point. */
  onClick?: (e: HoverEvent) => void
  /** Keep the hover through outside taps and drags (`<Plot disableHoverDismiss>`). */
  disableDismiss?: boolean
  /** With `hovermode: 'x unified'`: keep the hover box's top here, px from the figure's top. By default
   *  it moves up and down with the hovered points. */
  unifiedHoverY?: number
  /** No hover while set (e.g. during a pan). */
  paused?: boolean
}

interface PointerState {
  x: number
  y: number
  /** Touch-tap hovers emit no `onHover` (plotly's `noHoverEvent` click path). */
  silent: boolean
  event?: Event
}

export function HoverLayer({ scene, data, measureText, onHover, onUnhover, onClick, disableDismiss = false, unifiedHoverY, paused = false }: HoverLayerProps) {
  const gRef = useRef<SVGGElement>(null)
  const [pointer, setPointer] = useState<PointerState | null>(null)
  const model = scene.hover
  const measure = useMemo(() => measureText ?? defaultMeasureText(), [measureText])
  const result = useMemo(() => pointer && !paused ? hoverPoints(model, pointer) : null, [model, pointer, paused])
  const labels = useMemo(() => result ? hoverLabels(result, model, measure, { unifiedHoverY }) : null, [result, model, measure, unifiedHoverY])

  const toEvent = (r: HoverResult) => r.points.map(p => ({ ...placedEventPoint(p, model), data: data[p.trace.index] ?? p.trace.input }))
  const handlers = useRef({ onHover, onUnhover, onClick, toEvent })
  handlers.current = { onHover, onUnhover, onClick, toEvent }

  // Pointer tracking + touch taps + clicks + dismissal
  const sceneRef = useRef(scene)
  sceneRef.current = scene
  useEffect(() => {
    const svg = gRef.current?.ownerSVGElement
    if (!svg) return
    const local = (p: Point) => {
      const r = svg.getBoundingClientRect()
      return { x: p.x - r.left, y: p.y - r.top }
    }
    const onPlotArea = (target: Element | null, p: Point | null) => {
      if (!p || !target || !svg.contains(target) || target.closest('.pltly-legend, .pltly-annotation')) return false
      const { x, y } = local(p)
      const { plot } = sceneRef.current
      return x >= plot.x && x <= plot.x + plot.width && y >= plot.y && y <= plot.y + plot.height
    }
    const onMove = (e: MouseEvent) => {
      const p = { x: e.clientX, y: e.clientY }
      if (onPlotArea(e.target as Element, p)) setPointer({ ...local(p), silent: false, event: e })
      else setPointer(null)
    }
    const onLeave = () => setPointer(null)
    // touch: a tap on the plot area hovers at its start point (plotly: dragElement → clickFn → Fx.click)
    let touchStart: Point | null = null
    const onTouchStart = (e: TouchEvent) => {
      const p = pointOf(e)
      touchStart = onPlotArea(e.target as Element, p) ? p : null
    }
    const onTouchEnd = (e: TouchEvent) => {
      const start = touchStart
      touchStart = null
      if (start && !movedBeyondTap(start, pointOf(e))) setPointer({ ...local(start), silent: true, event: e })
    }
    let mouseDown: Point | null = null
    const onMouseDown = (e: MouseEvent) => { mouseDown = pointOf(e) }
    const onPlotClick = (e: MouseEvent) => {
      const p = { x: e.clientX, y: e.clientY }
      const { onClick, toEvent } = handlers.current
      if (!onClick || !onPlotArea(e.target as Element, p) || movedBeyondTap(mouseDown, p)) return
      const r = hoverPoints(sceneRef.current.hover, local(p))
      if (r?.points.length) onClick({ points: toEvent(r), event: e, xvals: [r.xval], yvals: [r.yval] })
    }
    svg.addEventListener('mousedown', onMouseDown)
    svg.addEventListener('click', onPlotClick)
    svg.addEventListener('mousemove', onMove)
    svg.addEventListener('mouseleave', onLeave)
    svg.addEventListener('touchstart', onTouchStart, { passive: true })
    document.addEventListener('touchend', onTouchEnd)
    const stopDismiss = disableDismiss ? undefined : listenHoverDismiss({
      clear: () => setPointer(null),
      keep: (target, p) => onPlotArea(target, p),
    })
    return () => {
      svg.removeEventListener('mousedown', onMouseDown)
      svg.removeEventListener('click', onPlotClick)
      svg.removeEventListener('mousemove', onMove)
      svg.removeEventListener('mouseleave', onLeave)
      svg.removeEventListener('touchstart', onTouchStart)
      document.removeEventListener('touchend', onTouchEnd)
      stopDismiss?.()
    }
  }, [disableDismiss])

  // Events (plotly `_hover`'s tail + `unhover.raw`)
  const emitted = useRef<HoverResult | null>(null)
  useEffect(() => {
    const { onHover, onUnhover, toEvent } = handlers.current
    const prev = emitted.current
    const next = result && result.points.length ? result : null
    if (!next) {
      emitted.current = null
      if (prev) onUnhover?.({ points: toEvent(prev), event: pointer?.event })
      return
    }
    const changed = hoverChanged(prev, next)
    emitted.current = next
    if (!changed || pointer?.silent) return
    if (prev) onUnhover?.({ points: toEvent(prev), event: pointer?.event })
    onHover?.({ points: toEvent(next), event: pointer?.event, xvals: [next.xval], yvals: [next.yval] })
  }, [result, pointer])

  const parts: ReactNode[] = []
  if (labels) {
    labels.spikes.forEach((s, i) => parts.push(s.kind === 'line'
      ? <line key={`s${i}`} className="pltly-spikeline" x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={s.stroke} strokeWidth={s.width} strokeDasharray={s.dasharray ?? undefined} shapeRendering="crispEdges" />
      : <circle key={`s${i}`} className="pltly-spikeline" cx={s.cx} cy={s.cy} r={s.r} fill={s.fill} />))
    const c = labels.common
    if (c) {
      parts.push(
        <g key="axis" className="pltly-hover-axis" transform={`translate(${c.x},${c.y})`}>
          <path d={c.path} fill={c.fill} stroke={c.stroke} strokeWidth={1} />
          <TextAt t={c.text} />
        </g>,
      )
    }
    labels.labels.forEach(l => parts.push(
      <g key={`l${l.trace}-${l.index}`} className="pltly-hover-label" data-trace={l.trace} transform={`translate(${l.x},${l.y})`}>
        {l.nameRect && <rect x={l.nameRect.x} y={l.nameRect.y} width={l.nameRect.width} height={l.nameRect.height} fill={l.nameRect.fill} />}
        {l.name && <TextAt t={l.name} className="name" />}
        <path d={l.path} fill={l.fill} stroke={l.stroke} strokeWidth={1} />
        <TextAt t={l.nums} className="nums" />
      </g>,
    ))
    const u = labels.unified
    if (u) {
      parts.push(
        <g key="unified" className="pltly-hover-unified" transform={`translate(${u.x},${u.y})`}>
          <rect className="bg" x={u.bg.x} y={u.bg.y} width={u.bg.width} height={u.bg.height} fill={u.bg.fill} stroke={u.bg.stroke} strokeWidth={u.bg.strokeWidth} shapeRendering="crispEdges" />
          {u.title && <TextAt t={u.title} className="title" />}
          {u.items.map(it => {
            const { fill, line, marker, bar } = it.symbol
            return (
              <g key={it.trace} className="pltly-hover-item" data-trace={it.trace} transform={`translate(${it.x},${it.y})`}>
                <g className="symbol" opacity={it.symbolOpacity === 1 ? undefined : it.symbolOpacity}>
                  {fill && <rect className="pltly-fill-swatch" x={fill.x} y={fill.y} width={fill.width} height={fill.height} fill={fill.color} />}
                  {line && <line x1={line.x1} y1={line.y} x2={line.x2} y2={line.y} stroke={line.color} strokeWidth={line.width} strokeDasharray={line.dasharray || undefined} />}
                  {bar && <BarSwatch bar={bar} />}
                  {marker && <circle cx={marker.x} cy={marker.y} r={marker.r} fill={marker.color} opacity={marker.opacity === 1 ? undefined : marker.opacity} />}
                </g>
                <TextAt t={it.text} />
              </g>
            )
          })}
        </g>,
      )
    }
  }
  return <g ref={gRef} className="pltly-hover" pointerEvents="none">{parts}</g>
}
