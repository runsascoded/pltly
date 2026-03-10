import { useState, useCallback, useRef, useEffect } from 'react'
import React from 'react'

/** Plotly extends the div element with `.on()` and `.removeAllListeners()` */
interface PlotlyHTMLElement extends HTMLElement {
  on(event: string, callback: (data: any) => void): void
  removeAllListeners(event: string): void
  _fullLayout?: unknown
}

/** 1D range selection (x-only or y-only, depending on `axis` option) */
export interface BrushSelection1D {
  /** Range start (lower bound) */
  r0: number
  /** Range end (upper bound) */
  r1: number
}

/** 2D box selection */
export interface BrushSelection2D {
  x0: number
  x1: number
  y0: number
  y1: number
}

export type BrushSelection = BrushSelection1D | BrushSelection2D

export interface UsePlotlyBrushOptions {
  /** Which axis/axes to capture selection on. Default: 'x' */
  axis?: 'x' | 'y' | 'xy'
  /** Whether to auto-set Plotly's dragmode to 'select'. Default: true */
  setDragmode?: boolean
}

export interface UsePlotlyBrushReturn {
  /** Current brush selection, or null if nothing selected */
  selection: BrushSelection | null
  /** Clear the current selection */
  clearSelection: () => void
  /** Call from onInitialized / onUpdate to attach event listeners */
  setup: () => void
}

/**
 * Captures Plotly's native `plotly_selected` and `plotly_deselect` events,
 * normalizing the selection into a typed range.
 *
 * Works with any Plotly div ref — use standalone, or wire through `<Plot>`.
 */
export function usePlotlyBrush(
  containerRef: React.RefObject<HTMLDivElement>,
  options: UsePlotlyBrushOptions = {},
): UsePlotlyBrushReturn {
  const { axis = 'x', setDragmode = true } = options
  const [selection, setSelection] = useState<BrushSelection | null>(null)
  const cleanupRef = useRef<(() => void) | null>(null)

  const getPlotEl = useCallback((): PlotlyHTMLElement | null => {
    const container = containerRef.current
    if (!container) return null
    return container.querySelector('.js-plotly-plot') as PlotlyHTMLElement | null
  }, [containerRef])

  const clearSelection = useCallback(() => {
    setSelection(null)
    const plotEl = getPlotEl()
    if (!plotEl?._fullLayout) return
    const Plotly = (window as any).Plotly
    if (Plotly) {
      Plotly.relayout(plotEl, { selections: [] })
    }
  }, [getPlotEl])

  const setup = useCallback(() => {
    cleanupRef.current?.()
    cleanupRef.current = null

    const plotEl = getPlotEl()
    if (!plotEl) return

    // Auto-set dragmode to 'select' if requested
    if (setDragmode && plotEl._fullLayout) {
      const Plotly = (window as any).Plotly
      if (Plotly) {
        Plotly.relayout(plotEl, { dragmode: 'select' })
      }
    }

    const handleSelected = (eventData: { range?: { x: number[]; y: number[] } } | null) => {
      if (!eventData?.range) {
        setSelection(null)
        return
      }
      const { range } = eventData
      if (axis === 'x') {
        setSelection({ r0: range.x[0], r1: range.x[1] })
      } else if (axis === 'y') {
        setSelection({ r0: range.y[0], r1: range.y[1] })
      } else {
        setSelection({
          x0: range.x[0], x1: range.x[1],
          y0: range.y[0], y1: range.y[1],
        })
      }
    }

    const handleDeselect = () => {
      setSelection(null)
    }

    plotEl.on('plotly_selected', handleSelected)
    plotEl.on('plotly_deselect', handleDeselect)

    cleanupRef.current = () => {
      plotEl.removeAllListeners('plotly_selected')
      plotEl.removeAllListeners('plotly_deselect')
    }
  }, [getPlotEl, axis, setDragmode])

  useEffect(() => {
    return () => {
      cleanupRef.current?.()
    }
  }, [])

  return { selection, clearSelection, setup }
}
