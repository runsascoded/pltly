import { isTouchEvent, pointOf, movedBeyondTap, touchSequence, type Point } from './tap'

export interface HoverDismissOpts {
  /** Remove the hover (labels, spikes). */
  clear: () => void
  /** A tap/click here keeps the hover (it is on the plot area, where a tap shows one). */
  keep: (target: Element, point: Point | null) => boolean
  /** Clear again this long after a drag ends (plotly draws a late hover at the release point). */
  settleMs?: number
  /** A drag that ends now keeps the hover (e.g. it scrubbed the hover along the plot). */
  keepDrag?: () => boolean
}

/**
 * Document-level hover dismissal, renderer-agnostic: a drag/scroll (pointer moved beyond the tap
 * threshold, `./tap`) or a gesture with two fingers clears the hover even when it ends on the plot; a
 * genuine tap/click clears it unless `keep` claims the target. Returns a cleanup function.
 */
export function listenHoverDismiss({ clear, keep, settleMs, keepDrag }: HoverDismissOpts): () => void {
  let settleTimer: ReturnType<typeof setTimeout> | undefined
  // Captured so a `stopPropagation` in plotly's drag cover can't leave a
  // stale start point from an earlier gesture.
  let down: Point | null = null
  // (touch: decided when the last finger lifts)
  const touches = touchSequence()
  const onDown = (e: Event) => {
    if (isTouchEvent(e)) touches.down(e)
    else down = pointOf(e)
  }
  const handler = (e: Event) => {
    let start = down
    let end = pointOf(e)
    let multi = false
    if (isTouchEvent(e)) {
      const seq = touches.up(e)
      if (!seq) return
      ;({ start, end, multi } = seq)
    } else down = null
    if (multi || movedBeyondTap(start, end)) {
      if (keepDrag?.()) return
      clear()
      if (settleMs !== undefined) {
        clearTimeout(settleTimer)
        settleTimer = setTimeout(clear, settleMs)
      }
      return
    }
    const target = e.target as Element | null
    if (!target || typeof target.closest !== 'function') return
    if (keep(target, end)) return
    clear()
  }
  document.addEventListener('mousedown', onDown, { capture: true })
  document.addEventListener('touchstart', onDown, { capture: true, passive: true })
  document.addEventListener('mouseup', handler)
  document.addEventListener('touchend', handler)
  return () => {
    clearTimeout(settleTimer)
    document.removeEventListener('mousedown', onDown, { capture: true })
    document.removeEventListener('touchstart', onDown, { capture: true })
    document.removeEventListener('mouseup', handler)
    document.removeEventListener('touchend', handler)
  }
}
