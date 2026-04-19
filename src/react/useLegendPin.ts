import { useState, useCallback, useRef, useMemo } from 'react'

export interface LegendPinItemProps {
  active: boolean
  faded: boolean
  pinned: boolean
  onMouseEnter: () => void
  onMouseLeave: () => void
  onClick: () => void
}

export interface UseLegendPinReturn<T extends string> {
  /** Currently active item (pinned > hovered, null = none) */
  activeItem: T | null
  /** Currently pinned item (null = no pin) */
  pinnedItem: T | null
  /** Effective hover (null when suppressed after unpin) */
  hovered: T | null
  /** Get props to spread onto a `<LegendItem>` */
  getItemProps: (name: T) => LegendPinItemProps
  /** Force-clear pin (for outside-click handlers, reset-all) */
  clear: () => void
}

/**
 * Hover + pin state manager for custom legends built with `<LegendItem>`.
 *
 * Handles the tricky state machine that causes bugs when consumers own it:
 * - **Re-click unpin**: clicking the pinned item unpins, but suppresses
 *   its hover until the pointer truly leaves (prevents instant re-solo)
 * - **Flush adjacency**: works correctly with gap-0 layouts where
 *   `mouseleave(A)` + `mouseenter(B)` fire back-to-back
 *
 * Generic over `T` so consumers keep their narrow string union types.
 */
export function useLegendPin<T extends string>(items: readonly T[]): UseLegendPinReturn<T> {
  const [hovered, setHovered] = useState<T | null>(null)
  const [pinned, setPinned] = useState<T | null>(null)
  const suppressRef = useRef<T | null>(null)

  const effectiveHover = hovered && hovered === suppressRef.current ? null : hovered
  const activeItem = pinned ?? effectiveHover ?? null
  const pinnedItem = pinned

  const getItemProps = useCallback((name: T): LegendPinItemProps => ({
    active: activeItem === name,
    faded: activeItem !== null && activeItem !== name,
    pinned: pinned === name,
    onMouseEnter: () => {
      if (suppressRef.current && suppressRef.current !== name) suppressRef.current = null
      setHovered(name)
    },
    onMouseLeave: () => {
      suppressRef.current = null
      setHovered(prev => prev === name ? null : prev)
    },
    onClick: () => {
      setPinned(prev => {
        if (prev === name) {
          suppressRef.current = name
          return null
        }
        suppressRef.current = null
        return name
      })
    },
  }), [activeItem, pinned])

  const clear = useCallback(() => {
    suppressRef.current = null
    setPinned(null)
  }, [])

  return useMemo(() => ({
    activeItem,
    pinnedItem,
    hovered: effectiveHover,
    getItemProps,
    clear,
  }), [activeItem, pinnedItem, effectiveHover, getItemProps, clear])
}
