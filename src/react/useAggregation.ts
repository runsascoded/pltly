/**
 * React hook for data aggregation.
 *
 * Reference: ~/c/awair/www/src/hooks/useDataAggregation.ts
 */

import { useMemo } from 'react'
import { aggregate, AggregatedPoint } from '../core/aggregate'
import { rolling, SmoothedPoint, SmoothedMetric } from '../core/rolling'
import { WindowConfig, findOptimalWindow, getValidWindows, TIME_WINDOWS, generateStepWindows } from '../core/windows'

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

// ============================================================================
// Date Mode Hook
// ============================================================================

export interface UseDateAggregationOptions<T> {
  /** Raw data points */
  data: T[]
  /** Timestamp accessor (Date or ms) */
  getTime: (d: T) => Date | number
  /** Metrics to aggregate */
  metrics: string[]
  /** Metric value accessor */
  getValue: (d: T, metric: string) => number | null
  /** Container width in pixels */
  containerWidth: number
  /** Available window configurations (default: TIME_WINDOWS) */
  windows?: WindowConfig[]
  /** Target pixels per point (default: 4) */
  targetPxPerPoint?: number
  /** Fixed window (overrides auto-selection) */
  fixedWindow?: WindowConfig
  /** Smoothing window (null = disabled) */
  smoothingWindow?: WindowConfig | null
}

export interface DateAggregatedPoint {
  time: Date
  timeEnd: Date
  metrics: Record<string, { mean: number; stddev: number; min: number; max: number; count: number }>
  isGap?: boolean
}

export interface DateSmoothedPoint {
  original: DateAggregatedPoint
  smoothed: Record<string, SmoothedMetric>
}

export interface UseDateAggregationResult {
  aggregated: DateAggregatedPoint[]
  smoothed: DateSmoothedPoint[] | null
  window: WindowConfig
  validWindows: WindowConfig[]
  estimatedPoints: number
}

export function useDateAggregation<T>(
  options: UseDateAggregationOptions<T>
): UseDateAggregationResult {
  const {
    data,
    getTime,
    metrics,
    getValue,
    containerWidth,
    windows = TIME_WINDOWS,
    targetPxPerPoint = 4,
    fixedWindow,
    smoothingWindow = null,
  } = options

  // Convert Date to ms
  const getX = useMemo(() => {
    return (d: T) => {
      const t = getTime(d)
      return t instanceof Date ? t.getTime() : t
    }
  }, [getTime])

  const base = useAggregation({
    data,
    getX,
    metrics,
    getValue,
    containerWidth,
    windows,
    targetPxPerPoint,
    fixedWindowSize: fixedWindow?.size,
    smoothingWindowSize: smoothingWindow?.size ?? 0,
  })

  // Convert to Date output types
  const aggregated: DateAggregatedPoint[] = useMemo(
    () => base.aggregated.map(pt => ({
      time: new Date(pt.x),
      timeEnd: new Date(pt.xEnd),
      metrics: pt.metrics,
      isGap: pt.isGap,
    })),
    [base.aggregated]
  )

  const smoothed: DateSmoothedPoint[] | null = useMemo(() => {
    if (!base.smoothed) return null
    return base.smoothed.map((pt, i) => ({
      original: aggregated[i],
      smoothed: pt.smoothed,
    }))
  }, [base.smoothed, aggregated])

  return {
    aggregated,
    smoothed,
    window: base.window,
    validWindows: base.validWindows,
    estimatedPoints: base.estimatedPoints,
  }
}

// ============================================================================
// Linear Mode Hook
// ============================================================================

export interface UseLinearAggregationOptions<T> {
  /** Raw data points */
  data: T[]
  /** X-value accessor (step index) */
  getX: (d: T) => number
  /** Metrics to aggregate */
  metrics: string[]
  /** Metric value accessor */
  getValue: (d: T, metric: string) => number | null
  /** Container width in pixels */
  containerWidth: number
  /** Max step for window generation (default: data length) */
  maxSteps?: number
  /** Available window configurations (default: generated from maxSteps) */
  windows?: WindowConfig[]
  /** Target pixels per point (default: 4) */
  targetPxPerPoint?: number
  /** Fixed window size (overrides auto-selection) */
  fixedWindowSize?: number
  /** Smoothing window size (0 = disabled) */
  smoothingWindowSize?: number
}

export type UseLinearAggregationResult = UseAggregationResult

export function useLinearAggregation<T>(
  options: UseLinearAggregationOptions<T>
): UseLinearAggregationResult {
  const {
    data,
    getX,
    metrics,
    getValue,
    containerWidth,
    maxSteps,
    windows,
    targetPxPerPoint = 4,
    fixedWindowSize,
    smoothingWindowSize = 0,
  } = options

  // Generate step windows if not provided
  const effectiveWindows = useMemo(
    () => windows ?? generateStepWindows(maxSteps ?? data.length),
    [windows, maxSteps, data.length]
  )

  return useAggregation({
    data,
    getX,
    metrics,
    getValue,
    containerWidth,
    windows: effectiveWindows,
    targetPxPerPoint,
    fixedWindowSize,
    smoothingWindowSize,
  })
}
