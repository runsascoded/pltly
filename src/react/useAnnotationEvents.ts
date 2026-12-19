import { useCallback, useRef } from 'react'
import React from 'react'
import { movedBeyondTap, pointOf, type Point } from '../interaction/tap'

export interface AnnotationEvent {
  index: number
  annotation: any
  fullAnnotation: any
}

export interface UseAnnotationEventsOptions {
  onClickAnnotation?: (event: AnnotationEvent) => void
  onHoverAnnotation?: (event: AnnotationEvent) => void
  onUnhoverAnnotation?: (event: AnnotationEvent) => void
}

/**
 * Wire native DOM events on Plotly annotation elements.
 *
 * Plotly's annotation click/hover events (`plotly_clickannotation` etc.) rely on
 * the drag system's `clickFn`, which may not fire reliably when pltly's mobile
 * fixes set `dragmode: false`. This hook bypasses Plotly's event emitter and
 * attaches native DOM handlers directly to annotation `<g>` elements.
 *
 * Call `setup()` from `afterRender` (after each Plotly.react). It finds all
 * `g.annotation[data-index]` elements, overrides `pointer-events` to ensure
 * they're clickable, and attaches pointer (click) and `mouseenter`/`mouseleave`
 * (hover) handlers.
 *
 * A mouse clicks on `pointerdown` instead of `click` because Plotly's drag
 * system creates a `dragcover` overlay on `mousedown` that intercepts
 * subsequent events. A touch clicks when it ends as a tap (not a scroll).
 * Pointer events, unlike `mousedown` + `touchstart`, fire once per tap: the
 * browser's emulated mouse events after a touch have no `pointerdown`.
 */
export function useAnnotationEvents(
  containerRef: React.RefObject<HTMLDivElement>,
  plotDivRef: React.RefObject<HTMLDivElement>,
  opts: UseAnnotationEventsOptions,
) {
  const cleanupRef = useRef<(() => void) | null>(null)
  // Keep latest callbacks in refs to avoid re-binding on every callback change
  const onClickRef = useRef(opts.onClickAnnotation)
  onClickRef.current = opts.onClickAnnotation
  const onHoverRef = useRef(opts.onHoverAnnotation)
  onHoverRef.current = opts.onHoverAnnotation
  const onUnhoverRef = useRef(opts.onUnhoverAnnotation)
  onUnhoverRef.current = opts.onUnhoverAnnotation

  const setup = useCallback(() => {
    cleanupRef.current?.()
    cleanupRef.current = null

    if (!onClickRef.current && !onHoverRef.current && !onUnhoverRef.current) return

    const plotDiv = plotDivRef.current
    if (!plotDiv) return

    // Get layout annotations from Plotly's internal state
    const fullLayout = (plotDiv as any)._fullLayout
    const layoutAnnotations = (plotDiv as any).layout?.annotations
    const fullAnnotations = fullLayout?.annotations

    // Find all annotation groups with data-index
    const annGroups = plotDiv.querySelectorAll('g.annotation[data-index], g[class^="annotation-"][data-index]')
    if (annGroups.length === 0) return

    const cleanups: (() => void)[] = []

    annGroups.forEach(group => {
      const indexStr = group.getAttribute('data-index')
      if (indexStr === null) return
      const index = parseInt(indexStr, 10)
      if (isNaN(index)) return

      // Check if this annotation has captureevents enabled
      const fullAnn = fullAnnotations?.[index]
      if (!fullAnn?.captureevents) return

      // Find the inner text group (the clickable part)
      const textGroup = group.querySelector('.annotation-text-g')
      const target = textGroup ?? group

      // Ensure pointer-events are enabled
      ;(target as SVGElement).style.pointerEvents = 'all'

      const makeEvent = (): AnnotationEvent => ({
        index,
        annotation: layoutAnnotations?.[index] ?? {},
        fullAnnotation: fullAnn ?? {},
      })

      if (onClickRef.current) {
        let touchStart: Point | null = null
        const onPointerDown = (e: Event) => {
          const { button, isPrimary, pointerType } = e as PointerEvent
          touchStart = null
          if (button !== 0 || !isPrimary) return
          if (pointerType === 'touch') touchStart = pointOf(e)
          else onClickRef.current?.(makeEvent())
        }
        // (a touch the browser takes over to scroll ends in `pointercancel` instead)
        const onPointerUp = (e: Event) => {
          const start = touchStart
          touchStart = null
          if (start && !movedBeyondTap(start, pointOf(e))) onClickRef.current?.(makeEvent())
        }
        target.addEventListener('pointerdown', onPointerDown)
        target.addEventListener('pointerup', onPointerUp)
        cleanups.push(() => {
          target.removeEventListener('pointerdown', onPointerDown)
          target.removeEventListener('pointerup', onPointerUp)
        })
      }

      // Hover
      if (onHoverRef.current || onUnhoverRef.current) {
        const onEnter = () => onHoverRef.current?.(makeEvent())
        const onLeave = () => onUnhoverRef.current?.(makeEvent())
        target.addEventListener('mouseenter', onEnter)
        target.addEventListener('mouseleave', onLeave)
        cleanups.push(() => {
          target.removeEventListener('mouseenter', onEnter)
          target.removeEventListener('mouseleave', onLeave)
        })
      }
    })

    cleanupRef.current = () => {
      for (const fn of cleanups) fn()
    }
  }, [plotDivRef])

  const cleanup = useCallback(() => {
    cleanupRef.current?.()
    cleanupRef.current = null
  }, [])

  return { setup, cleanup }
}
