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
}

export interface UseCustomHoverReturn extends CustomHoverState {
  /** Call from plotly_hover event handler */
  handleHover: (event: any) => void
  /** Call from plotly_unhover event handler */
  handleUnhover: () => void
}

const defaultGroupKey = (trace: Data, _traceIndex: number): string => {
  const t = trace as any
  return t.legendgroup ?? t.name ?? ''
}

const defaultPickRepresentative = (points: HoverPoint[]): HoverPoint => {
  return points.find(p => p.y != null) ?? points[0]
}

/**
 * Custom hover hook that groups and deduplicates Plotly hover events.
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
  } = options

  const [state, setState] = useState<CustomHoverState>({
    groups: [],
    x: null,
    position: null,
    isActive: false,
  })

  const unhoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Clear timer on unmount
  useEffect(() => {
    return () => {
      if (unhoverTimer.current) clearTimeout(unhoverTimer.current)
    }
  }, [])

  const handleHover = useCallback((event: any) => {
    if (unhoverTimer.current) {
      clearTimeout(unhoverTimer.current)
      unhoverTimer.current = null
    }

    const points: any[] = event.points ?? []
    if (points.length === 0) return

    // Build HoverPoint for each event point
    const hoverPoints: HoverPoint[] = points.map((p: any) => ({
      traceIndex: p.curveNumber ?? 0,
      pointIndex: p.pointIndex ?? p.pointNumber ?? 0,
      x: p.x,
      y: p.y ?? null,
      name: p.data?.name ?? '',
      customdata: p.customdata,
      trace: data[p.curveNumber ?? 0],
    }))

    // Group by key
    const groupMap = new Map<string, HoverPoint[]>()
    for (const hp of hoverPoints) {
      const key = groupKey(hp.trace, hp.traceIndex)
      const existing = groupMap.get(key)
      if (existing) existing.push(hp)
      else groupMap.set(key, [hp])
    }

    // Build groups, preserving trace order
    const groups: HoverGroup[] = []
    for (const [key, pts] of groupMap) {
      groups.push({
        key,
        point: pickRepresentative(pts),
        allPoints: pts,
      })
    }

    // Pixel position from first point's bounding box
    const firstPt = points[0]
    let position: { x: number; y: number } | null = null
    if (firstPt) {
      // Plotly provides bbox info on the event
      const bbox = (event.event?.target as Element)?.closest('.plotly')?.getBoundingClientRect()
      if (bbox && firstPt.xaxis && firstPt.yaxis) {
        // d2l converts data values (e.g. date strings) to linear coords that l2p expects
        const xLinear = firstPt.xaxis.d2l ? firstPt.xaxis.d2l(firstPt.x) : firstPt.x
        const yLinear = firstPt.yaxis.d2l ? firstPt.yaxis.d2l(firstPt.y) : firstPt.y
        const px = firstPt.xaxis.l2p(xLinear) + (firstPt.xaxis._offset ?? 0)
        const py = firstPt.yaxis.l2p(yLinear) + (firstPt.yaxis._offset ?? 0)
        if (isFinite(px) && isFinite(py)) {
          position = { x: px, y: py }
        }
      }
      if (!position && event.event) {
        // Fallback: use mouse position relative to plot container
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

    setState({
      groups,
      x: hoverPoints[0]?.x ?? null,
      position,
      isActive: true,
    })
  }, [data, groupKey, pickRepresentative])

  const handleUnhover = useCallback(() => {
    if (unhoverTimer.current) clearTimeout(unhoverTimer.current)
    unhoverTimer.current = setTimeout(() => {
      setState({ groups: [], x: null, position: null, isActive: false })
    }, unhoverDelay)
  }, [unhoverDelay])

  return {
    ...state,
    handleHover,
    handleUnhover,
  }
}
