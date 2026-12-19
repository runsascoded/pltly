import { useState, useCallback, useRef, useEffect } from 'react'
import type { Data } from 'plotly.js'

export interface HoverPoint {
  /** Trace index in the data array */
  traceIndex: number
  /** Point index within the trace */
  pointIndex: number
  /** x value */
  x: string | number
  /** y value */
  y: number | null
  /** Trace name */
  name: string
  /** customdata value at this point, if any */
  customdata: unknown
  /** The full trace object from data[] */
  trace: Data
}

export interface HoverGroup {
  /** The dedup key for this group */
  key: string
  /** The representative point chosen for this group */
  point: HoverPoint
  /** All points in this group (for advanced rendering) */
  allPoints: HoverPoint[]
}

export interface CustomHoverState {
  /** Currently hovered groups (deduplicated), sorted by trace order */
  groups: HoverGroup[]
  /** The x value being hovered */
  x: string | number | null
  /** Pixel position for tooltip placement */
  position: { x: number; y: number } | null
  /** Whether hover is active */
  isActive: boolean
}

export interface UseCustomHoverOptions {
  /** Plotly data array (needed to resolve trace metadata) */
  data: Data[]
  /** Function to extract the dedup key from a trace. Default: trace.legendgroup ?? trace.name */
  groupKey?: (trace: Data, traceIndex: number) => string
  /** Within a group, which point to pick as representative. Default: first non-null y */
  pickRepresentative?: (points: HoverPoint[]) => HoverPoint
  /** Debounce ms for unhover. Default: 50 */
  unhoverDelay?: number
  /** Touch interaction mode. Default: 'tap-toggle'.
   *  - 'tap-toggle': tap shows tooltip, tap same x dismisses, tap different x moves
   *  - false: no touch handling (hover-only, desktop behavior) */
  touch?: 'tap-toggle' | false
  /** Normalize x values for toggle comparison (e.g. Math.round for jittered data).
   *  When set, tapping two points that round to the same value will toggle off. */
  normalizeX?: (x: string | number) => string | number
}

export interface UseCustomHoverReturn extends CustomHoverState {
  /** Call from plotly_hover event handler */
  handleHover: (event: any) => void
  /** Call from plotly_unhover event handler */
  handleUnhover: () => void
  /** Call from plotly_click. On touch, drives tooltip state (tap-to-toggle).
   *  On desktop, this is a no-op. */
  handleClick: (event: any) => void
  /** Dismiss the tooltip unconditionally */
  dismiss: () => void
  /** Touch-aware mouseleave handler: no-op on touch devices (avoids
   *  clearing tap-toggled tooltips from synthetic mouseleave events) */
  handleMouseLeave: () => void
}

const defaultGroupKey = (trace: Data, _traceIndex: number): string => {
  const t = trace as any
  return t.legendgroup ?? t.name ?? ''
}

const defaultPickRepresentative = (points: HoverPoint[]): HoverPoint => {
  return points.find(p => p.y != null) ?? points[0]
}

const EMPTY_STATE: CustomHoverState = {
  groups: [],
  x: null,
  position: null,
  isActive: false,
}

/**
 * Custom hover hook that groups and deduplicates Plotly hover events.
 * On touch devices, switches to tap-to-toggle mode automatically.
 *
 * Returns hover state + event handlers. Wire the handlers to Plotly events
 * either manually or via `<Plot customHover={...}>`.
 */
export function useCustomHover(options: UseCustomHoverOptions): UseCustomHoverReturn {
  const {
    data,
    groupKey = defaultGroupKey,
    pickRepresentative = defaultPickRepresentative,
    unhoverDelay = 50,
    touch = 'tap-toggle',
    normalizeX,
  } = options

  const [state, setState] = useState<CustomHoverState>(EMPTY_STATE)
  const stateRef = useRef(state)
  stateRef.current = state

  const unhoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isTouchRef = useRef(false)


  // Detect touch device on first touch
  useEffect(() => {
    if (touch === false) return
    const onTouch = () => { isTouchRef.current = true }
    window.addEventListener('touchstart', onTouch, { passive: true, once: true })
    return () => window.removeEventListener('touchstart', onTouch)
  }, [touch])

  // Dismiss tooltip immediately on touch outside the plot
  useEffect(() => {
    if (touch === false) return
    const onTouchStart = (e: TouchEvent) => {
      if (!isTouchRef.current) return
      if (!stateRef.current.isActive) return
      // Touches on the plot are handled by plotly_click → handleClick
      if ((e.target as Element)?.closest('.js-plotly-plot, .pltly-svg')) return
      setState(EMPTY_STATE)
    }
    document.addEventListener('touchstart', onTouchStart, { passive: true })
    return () => document.removeEventListener('touchstart', onTouchStart)
  }, [touch])

  // Clear timers on unmount
  useEffect(() => {
    return () => {
      if (unhoverTimer.current) clearTimeout(unhoverTimer.current)
    }
  }, [])

  /** Build groups + position from a Plotly event's points array */
  const processEvent = useCallback((event: any): CustomHoverState | null => {
    const points: any[] = event.points ?? []
    if (points.length === 0) return null

    const hoverPoints: HoverPoint[] = points.map((p: any) => ({
      traceIndex: p.curveNumber ?? 0,
      pointIndex: p.pointIndex ?? p.pointNumber ?? 0,
      x: p.x,
      y: p.y ?? null,
      name: p.data?.name ?? '',
      customdata: p.customdata,
      trace: data[p.curveNumber ?? 0],
    }))

    const groupMap = new Map<string, HoverPoint[]>()
    for (const hp of hoverPoints) {
      const key = groupKey(hp.trace, hp.traceIndex)
      const existing = groupMap.get(key)
      if (existing) existing.push(hp)
      else groupMap.set(key, [hp])
    }

    const groups: HoverGroup[] = []
    for (const [key, pts] of groupMap) {
      groups.push({
        key,
        point: pickRepresentative(pts),
        allPoints: pts,
      })
    }

    const firstPt = points[0]
    let position: { x: number; y: number } | null = null
    if (firstPt?.xpx !== undefined) {
      // SVG backend: events carry the point's pixel position
      position = { x: firstPt.xpx, y: firstPt.ypx }
    } else if (firstPt) {
      const bbox = (event.event?.target as Element)?.closest('.plotly')?.getBoundingClientRect()
      if (bbox && firstPt.xaxis && firstPt.yaxis) {
        const xLinear = firstPt.xaxis.d2l ? firstPt.xaxis.d2l(firstPt.x) : firstPt.x
        const yLinear = firstPt.yaxis.d2l ? firstPt.yaxis.d2l(firstPt.y) : firstPt.y
        const px = firstPt.xaxis.l2p(xLinear) + (firstPt.xaxis._offset ?? 0)
        const py = firstPt.yaxis.l2p(yLinear) + (firstPt.yaxis._offset ?? 0)
        if (isFinite(px) && isFinite(py)) {
          position = { x: px, y: py }
        }
      }
      if (!position && event.event) {
        const target = (event.event.target as Element)?.closest('.plotly')
        if (target) {
          const rect = target.getBoundingClientRect()
          position = {
            x: event.event.clientX - rect.left,
            y: event.event.clientY - rect.top,
          }
        }
      }
    }

    return {
      groups,
      x: hoverPoints[0]?.x ?? null,
      position,
      isActive: true,
    }
  }, [data, groupKey, pickRepresentative])

  const handleHover = useCallback((event: any) => {
    // On touch, ignore hover events — tap-to-toggle drives state
    if (touch !== false && isTouchRef.current) return

    if (unhoverTimer.current) {
      clearTimeout(unhoverTimer.current)
      unhoverTimer.current = null
    }

    const newState = processEvent(event)
    if (newState) setState(newState)
  }, [touch, processEvent])

  const handleUnhover = useCallback(() => {
    // On touch, ignore unhover events
    if (touch !== false && isTouchRef.current) return

    if (unhoverTimer.current) clearTimeout(unhoverTimer.current)
    unhoverTimer.current = setTimeout(() => {
      setState(EMPTY_STATE)
    }, unhoverDelay)
  }, [touch, unhoverDelay])

  const handleClick = useCallback((event: any) => {
    // Only active on touch devices (when touch mode is enabled)
    if (touch === false || !isTouchRef.current) return

    const points: any[] = event.points ?? []
    if (points.length === 0) return

    const rawX = points[0].x
    const clickedX = normalizeX ? normalizeX(rawX) : rawX

    // Toggle: if already showing this x, dismiss
    const currentX = normalizeX && stateRef.current.x != null ? normalizeX(stateRef.current.x) : stateRef.current.x
    if (stateRef.current.isActive && currentX === clickedX) {
      setState(EMPTY_STATE)
      return
    }

    // Show tooltip at clicked x
    const newState = processEvent(event)
    if (newState) setState(newState)
  }, [touch, processEvent])

  const dismiss = useCallback(() => {
    if (unhoverTimer.current) clearTimeout(unhoverTimer.current)
    setState(EMPTY_STATE)
  }, [])

  // Touch-aware mouseleave handler: ignores synthetic mouseleave events
  // that browsers fire after touch interactions. Use this for onMouseLeave
  // instead of dismiss() to avoid clearing tap-toggled tooltips.
  const handleMouseLeave = useCallback(() => {
    if (touch !== false && isTouchRef.current) return
    dismiss()
  }, [touch, dismiss])

  return {
    ...state,
    handleHover,
    handleUnhover,
    handleClick,
    dismiss,
    handleMouseLeave,
  }
}
