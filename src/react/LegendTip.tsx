/**
 * A legend part's tip (`legend.swatch.tip` / `legend.label.tip`), on both backends: over the hovered part, in its
 * item's text color (readable text on it), placed in the window as it is (`position: fixed`, so no ancestor clips it).
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { readableText } from '../core/color'

const { max, min } = Math

const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

/** Where a tip goes: a part's box (viewport px), and its item's text color */
export interface TipAnchor {
  left: number
  right: number
  top: number
  bottom: number
  color: string
}

/** A part's anchor: its box, and `text`'s color (its computed `fill`, an SVG text's; else `color`) */
export function tipAnchor(box: Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>, text: Element | null): TipAnchor {
  const style = text && getComputedStyle(text)
  const fill = style?.fill
  const color = fill && fill !== 'none' && !fill.startsWith('url(') ? fill : style?.color || '#444'
  return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, color }
}

/** The gap between a tip and its part, and the least between a tip and the window's edge, px */
const GAP = 6
const EDGE = 4

/** A tip: centered over its part (under it, when there's no room above), kept inside the window */
export function LegendTip({ text, anchor }: { text: string, anchor: TipAnchor }) {
  const ref = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<{ left: number, top: number } | null>(null)
  useBrowserLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const { width, height } = el.getBoundingClientRect()
    const mid = (anchor.left + anchor.right) / 2
    const left = min(max(mid - width / 2, EDGE), max(EDGE, window.innerWidth - EDGE - width))
    const above = anchor.top - GAP - height
    setPlace({ left, top: above >= EDGE ? above : anchor.bottom + GAP })
  }, [text, anchor.left, anchor.right, anchor.top, anchor.bottom])
  return (
    <div
      ref={ref}
      className="pltly-legend-tip"
      role="tooltip"
      style={{
        position: 'fixed', left: place?.left ?? 0, top: place?.top ?? 0, visibility: place ? undefined : 'hidden',
        zIndex: 1000, pointerEvents: 'none', whiteSpace: 'nowrap', padding: '0.2em 0.5em', borderRadius: 4,
        fontSize: 12, lineHeight: 1.3,
        background: `var(--pltly-legend-tip-bg, ${anchor.color})`,
        color: `var(--pltly-legend-tip-fg, ${readableText(anchor.color, ['#fff', '#000'])})`,
      }}
    >
      {text}
    </div>
  )
}

/** Whether this screen hovers (a mouse): a tip shows only there (a touch's emulated hover would leave it up) */
export const canHover = () => typeof window !== 'undefined' && window.matchMedia?.('(hover: hover)').matches === true
