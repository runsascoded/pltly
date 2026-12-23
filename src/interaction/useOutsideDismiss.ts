import { useEffect, useRef } from 'react'
import { pointOf, movedBeyondTap, type Point } from './tap'

/** Elements whose clicks never dismiss: either backend's legend items and annotations, and consumer opt-outs. Apps
 *  with a document click handler of their own (e.g. "unpin all") can skip the same targets with it. */
export const KEEP_PIN_SELECTOR = '.legend .traces, .pltly-legend-item, .js-plotly-plot .annotation, .pltly-annotation, [data-pltly-keep-pin]'

/**
 * Outside-click/tap dismiss, renderer-agnostic: a document-level click whose target isn't a legend
 * item, an annotation, a `[data-pltly-keep-pin]` region (or descendant), or anything `keep(target)` claims calls
 * `onDismiss`. Only genuine taps/clicks count: the `touchend` ending a page scroll (or the
 * `mouseup` ending a drag) moved beyond the tap threshold (`./tap`) and is ignored.
 *
 * `keep` / `onDismiss` are read through refs, so only `enabled` (re)registers the listeners.
 */
export function useOutsideDismiss(
  enabled: boolean,
  onDismiss: () => void,
  keep?: (target: Element) => boolean,
): void {
  const onDismissRef = useRef(onDismiss)
  onDismissRef.current = onDismiss
  const keepRef = useRef(keep)
  keepRef.current = keep
  useEffect(() => {
    if (!enabled) return
    // Captured so a `stopPropagation` in plotly's drag cover can't leave a
    // stale start point from an earlier gesture.
    let down: Point | null = null
    const onDown = (e: Event) => { down = pointOf(e) }
    const handler = (e: Event) => {
      const start = down
      down = null
      if (movedBeyondTap(start, pointOf(e))) return
      const target = e.target as Element | null
      if (!target || typeof target.closest !== 'function') return
      if (target.closest(KEEP_PIN_SELECTOR)) return
      if (keepRef.current?.(target)) return
      onDismissRef.current()
    }
    document.addEventListener('mousedown', onDown, { capture: true })
    document.addEventListener('touchstart', onDown, { capture: true, passive: true })
    document.addEventListener('mouseup', handler)
    document.addEventListener('touchend', handler)
    return () => {
      document.removeEventListener('mousedown', onDown, { capture: true })
      document.removeEventListener('touchstart', onDown, { capture: true })
      document.removeEventListener('mouseup', handler)
      document.removeEventListener('touchend', handler)
    }
  }, [enabled])
}
