import React from 'react'
import type { CSSProperties, ReactNode } from 'react'

export interface LegendRowProps {
  /** Left-anchored content (icons, info buttons) */
  left?: ReactNode
  /** Center content (legend items — auto-centered) */
  center?: ReactNode
  /** Right-anchored content (mode toggles, buttons) */
  right?: ReactNode
  /** Breakpoint (px) below which layout stacks to two rows. Default: 600 */
  breakpoint?: number
  /** Container width in px (from useContainerWidth or similar). When provided,
   *  drives responsive layout without CSS media/container queries. */
  width?: number
  /** Gap between center (legend) items. Default: 0 (flush adjacency prevents
   *  hover flicker when crossing item boundaries). Set e.g. '0.25em' for
   *  visual separation if hover continuity isn't needed. */
  gap?: number | string
  /** Minimum height (px) to reserve before content loads (reduces CLS). Default: 0 */
  minHeight?: number
  /** Additional CSS class name */
  className?: string
  /** Additional inline styles on the outer container */
  style?: CSSProperties
}

const wideRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  position: 'relative',
  width: '100%',
}

const sideStyle = (side: 'left' | 'right'): CSSProperties => ({
  position: 'absolute',
  top: '50%',
  transform: 'translateY(-50%)',
  [side]: 0,
  display: 'flex',
  alignItems: 'center',
  gap: '0.25em',
})

const narrowContainerStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  width: '100%',
  gap: '0.25em',
}

const narrowCenterStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'center',
  alignItems: 'center',
}

const narrowBottomStyle: CSSProperties = {
  display: 'flex',
  justifyContent: 'flex-start',
  alignItems: 'center',
  width: '100%',
  gap: '0.5em',
}

/**
 * Below-plot toolbar with 3-slot layout: left icons, centered legend, right controls.
 *
 * **Wide** (>breakpoint): single row. Left/right absolutely positioned, center flexed.
 * **Narrow** (<=breakpoint): stacks to two rows. Row 1: centered legend (wraps).
 * Row 2: left + right content, left-justified.
 *
 * Pass `width` (from `useContainerWidth`) for JS-driven responsive layout,
 * or omit to always use the wide layout (CSS container queries are not yet
 * widely enough supported for library use).
 */
export function LegendRow({
  left,
  center,
  right,
  breakpoint = 600,
  width,
  gap = 0,
  minHeight = 0,
  className,
  style: userStyle,
}: LegendRowProps) {
  const isNarrow = width !== undefined && width <= breakpoint
  const hasLeft = !!left
  const hasRight = !!right

  const outerStyle: CSSProperties = {
    ...(minHeight > 0 ? { minHeight } : {}),
    ...userStyle,
  }

  const gapValue = typeof gap === 'number' && gap === 0 ? undefined : gap
  const centerStyle: CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    ...(gapValue !== undefined ? { gap: gapValue } : {}),
  }

  const cls = className ? `pltly-legend-row ${className}` : 'pltly-legend-row'

  if (isNarrow) {
    const hasBottom = hasLeft || hasRight
    return (
      <div className={cls} style={{ ...narrowContainerStyle, ...outerStyle }}>
        {center && <div style={{ ...narrowCenterStyle, ...(gapValue !== undefined ? { gap: gapValue } : {}) }}>{center}</div>}
        {hasBottom && (
          <div style={narrowBottomStyle}>
            {left}
            {right}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className={cls} style={{ ...wideRowStyle, ...outerStyle }}>
      {hasLeft && <div style={sideStyle('left')}>{left}</div>}
      {center && <div style={centerStyle}>{center}</div>}
      {hasRight && <div style={sideStyle('right')}>{right}</div>}
    </div>
  )
}
