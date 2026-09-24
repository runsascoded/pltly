import { useEffect, useCallback, useRef } from 'react'
import React from 'react'
import { pointOf, movedBeyondTap, type Point } from '../interaction/tap'

/** Plotly throttles hover redraws (`HOVERMINTIME`, 50ms), and on touch it
 *  draws a hover at the release point of a drag *after* our `touchend`
 *  handler runs. Clear again once that has landed. */
const HOVER_SETTLE_MS = 100

/**
 * Dismiss Plotly hover tooltips when clicking outside the plot area, and after
 * any drag/scroll gesture (even one ending on the plot itself — otherwise the
 * hover box + spikeline plotly draws at the release point are left dangling).
 * A genuine tap/click on the plot keeps its tooltip.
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

    // Dismiss hover by clearing the hover layer contents
    const clear = () => {
      const hoverLayer = plotEl.querySelector('.hoverlayer')
      if (hoverLayer) {
        hoverLayer.innerHTML = ''
      }
    }
    let settleTimer: ReturnType<typeof setTimeout> | undefined

    // Captured so a `stopPropagation` in plotly's drag cover can't leave a
    // stale start point from an earlier gesture.
    let down: Point | null = null
    const onDown = (e: Event) => { down = pointOf(e) }
    const handler = (e: Event) => {
      const start = down
      down = null
      if (movedBeyondTap(start, pointOf(e))) {
        clear()
        clearTimeout(settleTimer)
        settleTimer = setTimeout(clear, HOVER_SETTLE_MS)
        return
      }
      const target = e.target as Element | null
      if (!target) return
      // A tap inside the drag layer or hover layer shows/keeps a tooltip
      if (target.closest('.nsewdrag') || target.closest('.hoverlayer')) return
      clear()
    }

    document.addEventListener('mousedown', onDown, { capture: true })
    document.addEventListener('touchstart', onDown, { capture: true, passive: true })
    document.addEventListener('mouseup', handler)
    document.addEventListener('touchend', handler)

    cleanupRef.current = () => {
      clearTimeout(settleTimer)
      document.removeEventListener('mousedown', onDown, { capture: true })
      document.removeEventListener('touchstart', onDown, { capture: true })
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
