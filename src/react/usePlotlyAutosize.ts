import { useCallback, useEffect, useState, type RefObject } from 'react'
import type { Layout } from 'plotly.js'

const px = (v: string) => v.endsWith('px') ? parseFloat(v) : 0

/** Whether plotly's figure no longer fills `gd`, in a dimension that `layout` leaves to the container. */
function outOfSize(gd: HTMLElement, layout: Partial<Layout>): boolean {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const full = (gd as any)._fullLayout
  if (!full) return false
  const { width, height } = getComputedStyle(gd)
  const differs = (set: number | undefined, container: number, drawn: number) => !set && container > 0 && Math.abs(container - drawn) > 1
  return differs(layout.width, px(width), full.width) || differs(layout.height, px(height), full.height)
}

/**
 * Keeps plotly's figure the size of its container. By itself, plotly measures that on the first draw and
 * on window resizes only: `Plotly.react` keeps the old size when the container changes otherwise (a new
 * `style.height`, a sidebar opening).
 *
 * Call `remeasure` right before `Plotly.react`. `resizes` changes when the container has been resized
 * without a render, which calls for another one.
 */
export function usePlotlyAutosize(ref: RefObject<HTMLElement | null>, layout: Partial<Layout>, mounted: boolean): { remeasure: () => void, resizes: number } {
  const [resizes, setResizes] = useState(0)
  const remeasure = useCallback(() => {
    const gd = ref.current
    // plotly measures the container when this is unset, as before its first draw
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (gd && outOfSize(gd, layout)) (gd as any)._fullLayout._initialAutoSizeIsDone = false
  }, [ref, layout])

  useEffect(() => {
    const gd = ref.current
    if (!mounted || !gd) return
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      // (after the draw of a render that resized the container itself)
      frame = requestAnimationFrame(() => { if (outOfSize(gd, layout)) setResizes(n => n + 1) })
    })
    observer.observe(gd)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [ref, layout, mounted])

  return { remeasure, resizes }
}
