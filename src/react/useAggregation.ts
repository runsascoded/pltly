/**
 * React hook for data aggregation.
 *
 * Reference: ~/c/awair/www/src/hooks/useDataAggregation.ts
 */

import { useMemo } from 'react'
import { aggregate, AggregatedPoint } from '../core/aggregate'
import { rolling, SmoothedPoint } from '../core/rolling'
import { WindowConfig, findOptimalWindow, getValidWindows } from '../core/windows'

export interface UseAggregationOptions<T> {
  /** Raw data points */
  data: T[]
  /** X-value accessor */
  getX: (d: T) => number
  /** Metrics to aggregate */
  metrics: string[]
  /** Metric value accessor */
  getValue: (d: T, metric: string) => number | null
  /** Container width in pixels */
  containerWidth: number
  /** Available window configurations */
  windows: WindowConfig[]
  /** Target pixels per point (default: 4) */
  targetPxPerPoint?: number
  /** Fixed window size (overrides auto-selection) */
  fixedWindowSize?: number
  /** Rolling average window size in x-units (0 = disabled) */
  smoothingWindowSize?: number
}

export interface UseAggregationResult {
  /** Aggregated data points */
  aggregated: AggregatedPoint[]
  /** Smoothed data (if smoothing enabled) */
  smoothed: SmoothedPoint<AggregatedPoint>[] | null
  /** Current window config */
  window: WindowConfig
  /** Valid windows for current data range */
  validWindows: WindowConfig[]
  /** Estimated points at current window */
  estimatedPoints: number
}

export function useAggregation<T>(
  options: UseAggregationOptions<T>
): UseAggregationResult {
  const {
    data,
    getX,
    metrics,
    getValue,
    containerWidth,
    windows,
    targetPxPerPoint = 4,
    fixedWindowSize,
    smoothingWindowSize = 0,
  } = options

  // Calculate data range
  const dataRange = useMemo(() => {
    if (data.length < 2) return 0
    const xs = data.map(getX)
    return Math.max(...xs) - Math.min(...xs)
  }, [data, getX])

  // Target points based on container width
  const targetPoints = useMemo(
    () => Math.max(50, containerWidth / targetPxPerPoint),
    [containerWidth, targetPxPerPoint]
  )

  // Get valid windows
  const validWindows = useMemo(
    () => getValidWindows(windows, dataRange, targetPoints),
    [windows, dataRange, targetPoints]
  )

  // Select window
  const window = useMemo(() => {
    if (fixedWindowSize) {
      const fixed = windows.find(w => w.size === fixedWindowSize)
      if (fixed) return fixed
    }
    return findOptimalWindow(validWindows.length > 0 ? validWindows : windows, dataRange, targetPoints)
  }, [windows, validWindows, dataRange, targetPoints, fixedWindowSize])

  // Aggregate data
  const aggregated = useMemo(
    () => aggregate(data, { getX, metrics, getValue, windowSize: window.size }),
    [data, getX, metrics, getValue, window.size]
  )

  // Apply smoothing if enabled
  const smoothed = useMemo(() => {
    if (smoothingWindowSize <= 0) return null
    return rolling(aggregated, {
      getX: d => d.x,
      metrics,
      getValue: (d, m) => d.metrics[m]?.mean ?? null,
      windowSize: smoothingWindowSize,
    })
  }, [aggregated, metrics, smoothingWindowSize])

  // Estimated points
  const estimatedPoints = dataRange > 0 ? Math.ceil(dataRange / window.size) : 0

  return {
    aggregated,
    smoothed,
    window,
    validWindows,
    estimatedPoints,
  }
}
