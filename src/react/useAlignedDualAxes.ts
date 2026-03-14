import { useMemo } from 'react'
import { alignDualAxes, type AlignDualAxesOptions, type DualAxisAlignment, type TickDensity } from '../plotly/dual-axis'

export interface UseAlignedDualAxesOptions {
  /** Values for the left (y) axis */
  values1: number[]
  /** Values for the right (y2) axis */
  values2: number[]
  /** Tick density: pixel-based or explicit count range */
  density?: TickDensity
  /** Plot area height in px (required when using pxPerTick density) */
  height?: number
  /** @deprecated Use `density: { nticks: { min, max } }` instead */
  minTicks?: number
  /** @deprecated Use `density: { nticks: { min, max } }` instead */
  maxTicks?: number
  /** If true, force each axis to include 0. Default: true */
  includeZero?: boolean
}

/**
 * React convenience hook wrapping `alignDualAxes`. Auto-computes ranges
 * from value arrays. Returns `null` if alignment can't be computed
 * (empty arrays, equal min/max, etc.) — caller should use Plotly defaults.
 */
export function useAlignedDualAxes(options: UseAlignedDualAxesOptions): DualAxisAlignment | null {
  const { values1, values2, density, height, minTicks, maxTicks, includeZero } = options
  return useMemo(() => {
    if (values1.length === 0 || values2.length === 0) return null
    const finite1 = values1.filter(isFinite)
    const finite2 = values2.filter(isFinite)
    if (finite1.length === 0 || finite2.length === 0) return null
    const min1 = Math.min(...finite1)
    const max1 = Math.max(...finite1)
    const min2 = Math.min(...finite2)
    const max2 = Math.max(...finite2)
    if (min1 === max1 || min2 === max2) return null
    const opts: AlignDualAxesOptions = {
      range1: [min1, max1],
      range2: [min2, max2],
      density,
      height,
      minTicks,
      maxTicks,
      includeZero,
    }
    return alignDualAxes(opts)
  }, [values1, values2, density, height, minTicks, maxTicks, includeZero])
}
