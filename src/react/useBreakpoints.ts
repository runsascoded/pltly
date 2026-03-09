import { useState, useEffect } from 'react'

export interface BreakpointConfig {
  /** Width below which `narrow` is true (default 600) */
  narrow?: number
  /** [show, hide] thresholds for `wide` with hysteresis (default [800, 750]) */
  side?: [number, number]
}

export interface Breakpoints {
  /** Below narrow threshold */
  narrow: boolean
  /** Above side[0], stays true until below side[1] */
  wide: boolean
}

export function useBreakpoints(width: number, config?: BreakpointConfig): Breakpoints {
  const narrowThreshold = config?.narrow ?? 600
  const [showThreshold, hideThreshold] = config?.side ?? [800, 750]

  const [wide, setWide] = useState(width >= showThreshold)

  useEffect(() => {
    if (width >= showThreshold) setWide(true)
    else if (width < hideThreshold) setWide(false)
  }, [width, showThreshold, hideThreshold])

  return {
    narrow: width < narrowThreshold && width > 0,
    wide,
  }
}
