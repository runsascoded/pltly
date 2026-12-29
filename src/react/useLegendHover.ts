import { useCallback, useEffect, useRef } from 'react'
import { useHoverTrace } from '../interaction/useHoverTrace'
import type { LegendTarget } from '../interaction/legend-targets'

/** Where a legend item's pointer is: its swatch (left of its text), or its label. Plotly's toggle rect covers both,
 *  so it's by position. */
export function legendTargetAt(item: Element, clientX: number): LegendTarget {
  const text = item.querySelector('.legendtext')
  if (!text) return 'label'
  return clientX < text.getBoundingClientRect().left - 2 ? 'swatch' : 'label'
}

/** A legend item's part's box (viewport px), as `legendTargetAt` splits it: the swatch's left of its text, the
 *  label's from there on */
export function legendPartBox(item: Element, target: LegendTarget): Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'> {
  const { left, right, top, bottom } = item.getBoundingClientRect()
  const text = item.querySelector('.legendtext')
  if (!text) return { left, right, top, bottom }
  const edge = text.getBoundingClientRect().left - 2
  return target === 'swatch' ? { left, right: edge, top, bottom } : { left: edge, right, top, bottom }
}

/** How `useLegendHover` hands an item's hover on: `enter` / `leave` it, by part (with `split`, else always
 *  `'label'`). Without one, hovering an item hovers its trace. */
export interface LegendHoverRoute {
  /** The items it takes (traces' and shapes'), by name; default the traces' */
  items?: string[]
  split: boolean
  /** (`item`: its `.traces` element) */
  enter: (name: string, target: LegendTarget, item: Element) => void
  leave: (name: string, target: LegendTarget) => void
}

/**
 * Attach mouseover/mouseout to Plotly's `.legend .traces` DOM elements.
 * Extracts trace name from `.legendtext`. Hover state (incl. the 16ms
 * mouseout debounce) is the shared `useHoverTrace`. With a `route`, it decides
 * what an item's hover does (and, with `split`, follows the pointer from the
 * swatch to the label within an item).
 */
export function useLegendHover(
  plotRef: React.RefObject<HTMLDivElement>,
  traceNames: string[],
  route?: LegendHoverRoute,
): {
  hoverTrace: string | null
  over: (name: string) => void
  out: () => void
  handlers: { onInitialized: () => void; onUpdate: () => void }
} {
  const { hoverTrace, over: overName, out: outName } = useHoverTrace(traceNames)
  const routeRef = useRef(route)
  routeRef.current = route
  // the item (and part) hovered: here, not per element, as plotly redraws its legend under the pointer
  const currentRef = useRef<{ name: string, target: LegendTarget } | null>(null)
  const listenersRef = useRef<Array<{ el: Element; listeners: [string, EventListener][] }>>([])

  const cleanup = useCallback(() => {
    for (const { el, listeners } of listenersRef.current) {
      for (const [type, fn] of listeners) el.removeEventListener(type, fn)
    }
    listenersRef.current = []
  }, [])

  const attach = useCallback(() => {
    cleanup()
    const el = plotRef.current
    if (!el) return

    const legendTraces = el.querySelectorAll('.legend .traces')
    legendTraces.forEach(traceEl => {
      const textEl = traceEl.querySelector('.legendtext')
      if (!textEl) return
      const name = textEl.textContent?.trim() ?? ''
      if (!(routeRef.current?.items ?? traceNames).includes(name)) return

      const targetOf = (e: Event) => routeRef.current?.split ? legendTargetAt(traceEl, (e as MouseEvent).clientX) : 'label'
      const leave = () => {
        const cur = currentRef.current
        if (!cur) return
        currentRef.current = null
        const r = routeRef.current
        if (r) r.leave(cur.name, cur.target)
        else outName()
      }
      const enter = (target: LegendTarget) => {
        const cur = currentRef.current
        if (cur && cur.name === name && cur.target === target) return
        leave()
        currentRef.current = { name, target }
        const r = routeRef.current
        if (r) r.enter(name, target, traceEl)
        else overName(name)
      }
      const over: EventListener = e => enter(targetOf(e))
      const out: EventListener = e => {
        // (moving between the item's own elements isn't leaving it)
        const to = (e as MouseEvent).relatedTarget as Node | null
        if (to && traceEl.contains(to)) return
        leave()
      }
      const move: EventListener = e => enter(targetOf(e))
      traceEl.addEventListener('mouseover', over)
      traceEl.addEventListener('mouseout', out)
      traceEl.addEventListener('mousemove', move)
      listenersRef.current.push({ el: traceEl, listeners: [['mouseover', over], ['mouseout', out], ['mousemove', move]] })
    })
  }, [plotRef, traceNames, cleanup, overName, outName])

  useEffect(() => cleanup, [cleanup])

  return {
    hoverTrace,
    over: overName,
    out: outName,
    handlers: { onInitialized: attach, onUpdate: attach },
  }
}
