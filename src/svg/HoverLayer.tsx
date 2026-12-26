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
 * - touch, `scrub` (`touch: 'scrub'`): one finger dragged mostly sideways from the plot area moves
 *   the hover with it (with `onHover` events), and the hover stays when it lifts. A swipe the
 *   browser takes as a scroll (`pointercancel`), or a second finger, clears it.
 * - a click or tap on the plot area emits `onClick` with the points it hovers (a drag doesn't).
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { subplotAt, type Scene } from './scene'
import type { MeasureText } from './legend'
import type { Trace } from './schema'
import { defaultMeasureText } from '../core/measure'
import { hoverChanged, hoverPoints, placedEventPoint, type HoverResult, type PlacedEventPoint } from './hover'
import { hoverLabels } from './hoverLabels'
import { SymbolShapes } from './LegendLayer'
import { TextAt } from './TextLines'
import { listenHoverDismiss } from '../interaction/hoverDismiss'
import { movedBeyondTap, pointOf, touchSequence, type Point } from '../interaction/tap'

/** plotly `plotly_hover` / `plotly_unhover` event data (the fields consumers read). */
export interface HoverEvent {
  points: PlacedEventPoint[]
  event?: Event
  /** Pointer position in data space (ms on date axes, the data on log axes), plotly `xvals` / `yvals`. */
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
  /** One finger dragged sideways moves the hover (`touch: 'scrub'`). */
  scrub?: boolean
}

const { abs, max } = Math

interface PointerState {
  x: number
  y: number
  /** Touch-tap hovers emit no `onHover` (plotly's `noHoverEvent` click path). */
  silent: boolean
  event?: Event
}

export function HoverLayer({ scene, data, measureText, onHover, onUnhover, onClick, disableDismiss = false, unifiedHoverY, paused = false, scrub = false }: HoverLayerProps) {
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
      return subplotAt(sceneRef.current, x, y) !== null
    }
    // A mouse hovers as it moves (mouse events, as plotly: whole px), and leaving the plot ends it. A touch tap hovers
    // on its own (`onTouchEnd`), and the mouse events browsers send after one (Linux Chrome: `mousemove` there, then
    // `mouseleave` up the tree) would hover again, emitting `onHover`, then clear it: they come with no pointer events
    // of their own, so mouse events count only after a pointer event that isn't a touch's
    let touchLast = false
    const onPointer = (e: PointerEvent) => { touchLast = e.pointerType === 'touch' }
    const onMove = (e: MouseEvent) => {
      if (touchLast) return
      const p = { x: e.clientX, y: e.clientY }
      if (onPlotArea(e.target as Element, p)) setPointer({ ...local(p), silent: false, event: e })
      else setPointer(null)
    }
    const onLeave = () => {
      if (!touchLast) setPointer(null)
    }
    // touch: a tap on the plot area hovers at its start point (plotly: dragElement → clickFn → Fx.click); never after
    // two fingers, wherever one lifts
    const touches = touchSequence()
    const onTouchStart = (e: TouchEvent) => {
      const p = pointOf(e)
      touches.down(e, onPlotArea(e.target as Element, p) ? p : null)
    }
    const onTouchEnd = (e: TouchEvent) => {
      const seq = touches.up(e)
      if (seq?.start && !seq.multi && !movedBeyondTap(seq.start, seq.end)) setPointer({ ...local(seq.start), silent: true, event: e })
    }
    let mouseDown: Point | null = null
    // (a mouse drag after a scrub is no scrub)
    const onMouseDown = (e: MouseEvent) => { mouseDown = pointOf(e); scrubbed = false }
    const onPlotClick = (e: MouseEvent) => {
      const p = { x: e.clientX, y: e.clientY }
      const { onClick, toEvent } = handlers.current
      if (!onClick || !onPlotArea(e.target as Element, p) || movedBeyondTap(mouseDown, p)) return
      const r = hoverPoints(sceneRef.current.hover, local(p))
      if (r?.points.length) onClick({ points: toEvent(r), event: e, xvals: [r.xval], yvals: [r.yval] })
    }
    // scrub: the first finger's sideways drag moves the hover; it stays on lift, and the dismissal (a drag) keeps it
    let finger: { id: number, start: Point } | null = null
    let fingers = 0
    let scrubbing = false
    let scrubbed = false
    const onFingerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return
      fingers++
      if (fingers > 1) {
        // (two fingers pan and pinch: no hover)
        if (finger) setPointer(null)
        finger = null
        scrubbing = scrubbed = false
        return
      }
      scrubbed = false
      const p = { x: e.clientX, y: e.clientY }
      finger = onPlotArea(e.target as Element, p) ? { id: e.pointerId, start: p } : null
    }
    const onFingerMove = (e: PointerEvent) => {
      if (!finger || e.pointerId !== finger.id) return
      const p = { x: e.clientX, y: e.clientY }
      // (mostly vertical is the browser's: a scroll, then `pointercancel`)
      if (!scrubbing && abs(p.x - finger.start.x) < abs(p.y - finger.start.y)) return
      scrubbing = scrubbed = true
      setPointer({ ...local(p), silent: false, event: e })
    }
    const onFingerUp = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return
      fingers = max(0, fingers - 1)
      if (!finger || e.pointerId !== finger.id) return
      if (e.type === 'pointercancel' && scrubbing) {
        setPointer(null)
        scrubbed = false
      }
      finger = null
      scrubbing = false
    }
    if (scrub) {
      svg.addEventListener('pointerdown', onFingerDown)
      document.addEventListener('pointermove', onFingerMove)
      document.addEventListener('pointerup', onFingerUp)
      document.addEventListener('pointercancel', onFingerUp)
    }
    svg.addEventListener('mousedown', onMouseDown)
    svg.addEventListener('click', onPlotClick)
    svg.addEventListener('pointerdown', onPointer, { capture: true })
    svg.addEventListener('pointermove', onPointer, { capture: true })
    svg.addEventListener('mousemove', onMove)
    svg.addEventListener('mouseleave', onLeave)
    svg.addEventListener('touchstart', onTouchStart, { passive: true })
    document.addEventListener('touchend', onTouchEnd)
    const stopDismiss = disableDismiss ? undefined : listenHoverDismiss({
      clear: () => setPointer(null),
      keep: (target, p) => onPlotArea(target, p),
      keepDrag: () => scrubbed,
    })
    return () => {
      svg.removeEventListener('mousedown', onMouseDown)
      svg.removeEventListener('click', onPlotClick)
      svg.removeEventListener('pointerdown', onPointer, { capture: true })
      svg.removeEventListener('pointermove', onPointer, { capture: true })
      svg.removeEventListener('mousemove', onMove)
      svg.removeEventListener('mouseleave', onLeave)
      svg.removeEventListener('touchstart', onTouchStart)
      document.removeEventListener('touchend', onTouchEnd)
      svg.removeEventListener('pointerdown', onFingerDown)
      document.removeEventListener('pointermove', onFingerMove)
      document.removeEventListener('pointerup', onFingerUp)
      document.removeEventListener('pointercancel', onFingerUp)
      stopDismiss?.()
    }
  }, [disableDismiss, scrub])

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
          {u.items.map(it => (
            <g key={it.trace} className="pltly-hover-item" data-trace={it.trace} transform={`translate(${it.x},${it.y})`}>
              <g className="symbol" opacity={it.symbolOpacity === 1 ? undefined : it.symbolOpacity}>
                <SymbolShapes symbol={it.symbol} />
              </g>
              <TextAt t={it.text} />
            </g>
          ))}
        </g>,
      )
    }
  }
  return <g ref={gRef} className="pltly-hover" pointerEvents="none">{parts}</g>
}
