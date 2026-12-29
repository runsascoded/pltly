import React, { useRef } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import type { LegendTarget } from '../interaction/legend-targets'

export type LegendSwatchType = 'box' | 'line' | 'icon'

/** A part's event, as `onTarget` gets it: the swatch or the label, hovered, left or clicked (or, from the keyboard,
 *  focused, blurred, Enter / Space on the label, Shift+Enter / Space on the swatch) */
export type LegendTargetHandler = (target: LegendTarget, kind: 'click' | 'hover' | 'unhover') => void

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
  /** Whether this item is pinned (its `aria-pressed`); leave it unset for an item that can't be */
  pinned?: boolean
  /** Toggled off: the swatch hollow (a box outlined, a line dotted), as the plot legends draw it. With no `pinned`, its
   *  `aria-pressed` is whether it's shown; with one, its accessible name ends ", hidden" */
  hidden?: boolean
  /** Custom icon (used when type='icon') */
  icon?: ReactNode
  /** Each part's events (`legend.swatch` / `legend.label`'s split): the swatch and the label get their own hover and
   *  click. With it the item is a tab stop (`tabIndex`), unless `tabIndex` says otherwise. */
  onTarget?: LegendTargetHandler
  /** Click handler (the whole item) */
  onClick?: () => void
  /** Mouse enter handler */
  onMouseEnter?: () => void
  /** Mouse leave handler */
  onMouseLeave?: () => void
  /** Pointer enter handler (prefer over onMouseEnter for touch-awareness) */
  onPointerEnter?: (e: React.PointerEvent) => void
  /** Pointer leave handler */
  onPointerLeave?: (e: React.PointerEvent) => void
  /** Default 0 with `onClick` or `onTarget` (a tab stop), else not focusable; -1 for a roving tab stop */
  tabIndex?: number
  /** Additional CSS class name */
  className?: string
  /** Additional inline styles */
  style?: CSSProperties
}

const SWATCH_SIZE = 12
const LINE_HEIGHT = 3
/** A hollow swatch's outline, px */
const HOLLOW = 1.5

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

/** Its own span's events, for a part */
const partEvents = (onTarget: LegendTargetHandler, target: LegendTarget) => ({
  onClick: (e: React.MouseEvent) => { e.stopPropagation(); onTarget(target, 'click') },
  onPointerEnter: (e: React.PointerEvent) => { if (e.pointerType === 'mouse') onTarget(target, 'hover') },
  onPointerLeave: (e: React.PointerEvent) => { if (e.pointerType === 'mouse') onTarget(target, 'unhover') },
})

/**
 * Legend swatch + label for use in `<LegendRow>` or standalone custom legends.
 *
 * Supports box (colored square), line (horizontal stroke), or custom icon swatches.
 * State props (`active`, `faded`, `pinned`, `hidden`) control visual appearance. With `onTarget`, the swatch and the
 * label each take their own hover and click; from the keyboard, focus hovers the label, Enter / Space click it, and
 * Shift+Enter / Space click the swatch.
 */
export function LegendItem({
  type = 'box',
  color,
  label,
  active = false,
  faded = false,
  pinned,
  hidden,
  icon,
  onTarget,
  onClick,
  onMouseEnter,
  onMouseLeave,
  onPointerEnter,
  onPointerLeave,
  tabIndex,
  className,
  style: userStyle,
}: LegendItemProps) {
  const opacity = faded ? 0.3 : 1
  const fontWeight = pinned ? 600 : 'normal'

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
        background: hidden ? undefined : color,
        borderTop: hidden ? `${LINE_HEIGHT}px dotted ${color}` : undefined,
        boxSizing: 'border-box',
        borderRadius: 1,
      }} />
    )
  } else {
    swatch = (
      <span style={{
        display: 'inline-block',
        width: SWATCH_SIZE,
        height: SWATCH_SIZE,
        background: hidden ? undefined : color,
        border: hidden ? `${HOLLOW}px solid ${color}` : undefined,
        boxSizing: 'border-box',
        borderRadius: 2,
      }} />
    )
  }

  const focusable = !!(onTarget || onClick)
  const onKeyDown = focusable ? (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    if (onTarget) onTarget(e.shiftKey ? 'swatch' : 'label', 'click')
    else onClick?.()
  } : undefined
  // focus hovers the label: keyboard focus only (a click focuses the item too, and the pointer has hovered its part)
  const keyFocus = useRef(false)
  const onFocus = onTarget ? (e: React.FocusEvent) => {
    if (!e.currentTarget.matches(':focus-visible')) return
    keyFocus.current = true
    onTarget('label', 'hover')
  } : undefined
  const onBlur = onTarget ? () => {
    if (!keyFocus.current) return
    keyFocus.current = false
    onTarget('label', 'unhover')
  } : undefined

  return (
    <span
      className={[
        'pltly-legend-item',
        hidden && 'pltly-legend-item--hidden',
        className,
      ].filter(Boolean).join(' ')}
      style={itemStyle}
      role={focusable ? 'button' : undefined}
      aria-pressed={focusable ? pinned ?? (hidden === undefined ? undefined : !hidden) : undefined}
      aria-label={focusable && hidden && pinned !== undefined ? `${label}, hidden` : undefined}
      tabIndex={focusable ? tabIndex ?? 0 : tabIndex}
      onClick={onClick}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      onBlur={onBlur}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      {onTarget
        ? (
          <>
            <span className="pltly-legend-swatch" style={{ display: 'inline-flex' }} {...partEvents(onTarget, 'swatch')}>{swatch}</span>
            <span className="pltly-legend-label" {...partEvents(onTarget, 'label')}>{label}</span>
          </>
        )
        : (
          <>
            {swatch}
            <span>{label}</span>
          </>
        )}
    </span>
  )
}
