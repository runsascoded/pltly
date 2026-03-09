import { useEffect, useCallback, useRef } from 'react'
import React from 'react'

/**
 * Dismiss Plotly hover tooltips when clicking outside the plot area.
 *
 * Returns a `setup` function to call from `onInitialized` / `onUpdate`.
 */
export function usePlotlyHoverDismiss(containerRef: React.RefObject<HTMLDivElement>): () => void {
  const cleanupRef = useRef<(() => void) | null>(null)

  const setup = useCallback(() => {
    // Clean up previous listeners
    cleanupRef.current?.()
    cleanupRef.current = null

    const container = containerRef.current
    if (!container) return

    const plotEl = container.querySelector('.js-plotly-plot') as HTMLElement | null
    if (!plotEl) return

    const handler = (e: Event) => {
      const target = e.target as Element | null
      if (!target) return
      // If click is inside the drag layer or hover layer, ignore
      if (target.closest('.nsewdrag') || target.closest('.hoverlayer')) return
      // Dismiss hover by clearing the hover layer contents
      const hoverLayer = plotEl.querySelector('.hoverlayer')
      if (hoverLayer) {
        hoverLayer.innerHTML = ''
      }
    }

    document.addEventListener('mouseup', handler)
    document.addEventListener('touchend', handler)

    cleanupRef.current = () => {
      document.removeEventListener('mouseup', handler)
      document.removeEventListener('touchend', handler)
    }
  }, [containerRef])

  // Clean up on unmount
  useEffect(() => {
    return () => {
      cleanupRef.current?.()
    }
  }, [])

  return setup
}
