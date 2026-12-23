import React, { useRef, useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import type { CustomHoverState, HoverGroup, HoverTrace } from './useCustomHover'

export interface HoverBoxProps<T extends object = HoverTrace> {
  state: CustomHoverState<T>
  children: (groups: HoverGroup<T>[], x: string | number) => React.ReactNode
  /** Offset from hover position. Default: { x: 10, y: 0 } */
  offset?: { x: number; y: number }
  /** CSS class for the outer container */
  className?: string
  /** Inline styles for the outer container */
  style?: CSSProperties
}

/**
 * Positioned hover box that renders near the Plotly hover location.
 * Handles viewport-aware flipping and dark/light theme via CSS variables.
 *
 * Style with CSS variables:
 * - `--pltly-hover-bg` (default: `rgba(26, 26, 46, 0.95)`)
 * - `--pltly-hover-border` (default: `#555`)
 * - `--pltly-hover-color` (default: `#eee`)
 */
export function HoverBox<T extends object = HoverTrace>({ state, children, offset, className, style }: HoverBoxProps<T>) {
  const { groups, x, position, isActive } = state
  const boxRef = useRef<HTMLDivElement>(null)
  const [flip, setFlip] = useState<{ x: boolean; y: boolean }>({ x: false, y: false })
  const ox = offset?.x ?? 10
  const oy = offset?.y ?? 0

  useEffect(() => {
    if (!isActive || !position || !boxRef.current) return
    const box = boxRef.current
    const parent = box.parentElement
    if (!parent) return
    const parentRect = parent.getBoundingClientRect()
    const boxRect = box.getBoundingClientRect()
    setFlip({
      x: position.x + ox + boxRect.width > parentRect.width,
      y: position.y + oy + boxRect.height > parentRect.height,
    })
  }, [isActive, position, ox, oy])

  if (!isActive || !position || x == null) return null

  const left = flip.x ? position.x - ox : position.x + ox
  const top = flip.y ? position.y - oy : position.y + oy

  const boxStyle: CSSProperties = {
    position: 'absolute',
    left,
    top,
    transform: `translate(${flip.x ? '-100%' : '0'}, ${flip.y ? '-100%' : '0'})`,
    background: 'var(--pltly-hover-bg, rgba(26, 26, 46, 0.95))',
    border: '1px solid var(--pltly-hover-border, #555)',
    borderRadius: 4,
    padding: '6px 10px',
    fontSize: 12,
    color: 'var(--pltly-hover-color, #eee)',
    pointerEvents: 'none',
    whiteSpace: 'nowrap',
    zIndex: 1000,
    ...style,
  }

  return (
    <div ref={boxRef} className={className} style={boxStyle}>
      {children(groups, x)}
    </div>
  )
}
