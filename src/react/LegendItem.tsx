import React from 'react'
import type { CSSProperties, ReactNode } from 'react'

export type LegendSwatchType = 'box' | 'line' | 'icon'

export interface LegendItemProps {
  /** Swatch type: colored square, horizontal stroke, or custom icon. Default: 'box' */
  type?: LegendSwatchType
  /** Swatch color */
  color: string
  /** Text label */
  label: string
  /** Whether this item is the active (highlighted/soloed) trace */
  active?: boolean
  /** Whether this item should appear faded (non-active when another is active) */
  faded?: boolean
  /** Whether this item is pinned */
  pinned?: boolean
  /** Custom icon (used when type='icon') */
  icon?: ReactNode
  /** Click handler */
  onClick?: () => void
  /** Mouse enter handler */
  onMouseEnter?: () => void
  /** Mouse leave handler */
  onMouseLeave?: () => void
  /** Pointer enter handler (prefer over onMouseEnter for touch-awareness) */
  onPointerEnter?: (e: React.PointerEvent) => void
  /** Pointer leave handler */
  onPointerLeave?: (e: React.PointerEvent) => void
  /** Additional CSS class name */
  className?: string
  /** Additional inline styles */
  style?: CSSProperties
}

const SWATCH_SIZE = 12
const LINE_HEIGHT = 3

const baseStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.25em',
  padding: '0 0.4em',
  cursor: 'pointer',
  userSelect: 'none',
  WebkitUserSelect: 'none',
  transition: 'opacity 150ms ease',
}

/**
 * Legend swatch + label for use in `<LegendRow>` or standalone custom legends.
 *
 * Supports box (colored square), line (horizontal stroke), or custom icon swatches.
 * State props (`active`, `faded`, `pinned`) control visual appearance.
 */
export function LegendItem({
  type = 'box',
  color,
  label,
  active = false,
  faded = false,
  pinned = false,
  icon,
  onClick,
  onMouseEnter,
  onMouseLeave,
  onPointerEnter,
  onPointerLeave,
  className,
  style: userStyle,
}: LegendItemProps) {
  const opacity = faded ? 0.3 : 1
  const fontWeight = (active || pinned) ? 600 : 'normal'

  const itemStyle: CSSProperties = {
    ...baseStyle,
    opacity,
    fontWeight,
    ...userStyle,
  }

  let swatch: ReactNode
  if (type === 'icon' && icon) {
    swatch = icon
  } else if (type === 'line') {
    swatch = (
      <span style={{
        display: 'inline-block',
        width: SWATCH_SIZE,
        height: LINE_HEIGHT,
        background: color,
        borderRadius: 1,
      }} />
    )
  } else {
    swatch = (
      <span style={{
        display: 'inline-block',
        width: SWATCH_SIZE,
        height: SWATCH_SIZE,
        background: color,
        borderRadius: 2,
      }} />
    )
  }

  return (
    <span
      className={className ? `pltly-legend-item ${className}` : 'pltly-legend-item'}
      style={itemStyle}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      {swatch}
      <span>{label}</span>
    </span>
  )
}
