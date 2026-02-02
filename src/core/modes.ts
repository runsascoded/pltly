/**
 * X-axis mode types for timeseries vs linear data.
 *
 * - 'date': X values are timestamps (Date objects or ms since epoch)
 * - 'linear': X values are numeric indices/steps
 */

import { aggregate, AggregateOptions, AggregatedPoint, MetricStats } from './aggregate'
import { rolling, RollingOptions, SmoothedPoint, SmoothedMetric } from './rolling'
import { TIME_WINDOWS, generateStepWindows, WindowConfig } from './windows'

export type XAxisMode = 'date' | 'linear'

// ============================================================================
// Date Mode Types
// ============================================================================

export interface DateAggregateOptions<T> {
  /** Function to extract timestamp (Date or ms) */
  getTime: (d: T) => Date | number
  /** Metric keys to aggregate */
  metrics: string[]
  /** Function to get metric value */
  getValue: (d: T, metric: string) => number | null
  /** Window config (from TIME_WINDOWS) */
  window: WindowConfig
  /** Threshold for gap detection (multiple of window size, default: 3) */
  gapThreshold?: number
}

export interface DateAggregatedPoint {
  /** Window start timestamp */
  time: Date
  /** Window end timestamp */
  timeEnd: Date
  /** Per-metric aggregations */
  metrics: Record<string, MetricStats>
  /** Whether this is a gap marker */
  isGap?: boolean
}

export interface DateRollingOptions<T> {
  getTime: (d: T) => Date | number
  metrics: string[]
  getValue: (d: T, metric: string) => number | null
  /** Window config (centered: ±size/2) */
  window: WindowConfig
}

export interface DateSmoothedPoint<T> {
  original: T
  smoothed: Record<string, SmoothedMetric>
}

// ============================================================================
// Linear Mode Types
// ============================================================================

export interface LinearAggregateOptions<T> {
  /** Function to extract x-value (step index) */
  getX: (d: T) => number
  /** Metric keys to aggregate */
  metrics: string[]
  /** Function to get metric value */
  getValue: (d: T, metric: string) => number | null
  /** Window size in x-units */
  windowSize: number
  /** Threshold for gap detection (multiple of window size, default: 3) */
  gapThreshold?: number
}

export interface LinearAggregatedPoint {
  /** Window start x-value */
  x: number
  /** Window end x-value */
  xEnd: number
  /** Per-metric aggregations */
  metrics: Record<string, MetricStats>
  /** Whether this is a gap marker */
  isGap?: boolean
}

// LinearRollingOptions and LinearSmoothedPoint are the same as the base types
export type LinearRollingOptions<T> = RollingOptions<T>
export type LinearSmoothedPoint<T> = SmoothedPoint<T>

// ============================================================================
// Date Mode Functions
// ============================================================================

/**
 * Aggregate timeseries data into time-based windows.
 * Timestamps are converted to Date objects in the output.
 */
export function aggregateDate<T>(
  data: T[],
  options: DateAggregateOptions<T>
): DateAggregatedPoint[] {
  const { getTime, metrics, getValue, window, gapThreshold } = options

  const toMs = (d: T): number => {
    const t = getTime(d)
    return t instanceof Date ? t.getTime() : t
  }

  const result = aggregate(data, {
    getX: toMs,
    metrics,
    getValue,
    windowSize: window.size,
    gapThreshold,
  })

  return result.map(pt => ({
    time: new Date(pt.x),
    timeEnd: new Date(pt.xEnd),
    metrics: pt.metrics,
    isGap: pt.isGap,
  }))
}

/**
 * Apply rolling average to timeseries data.
 */
export function rollingDate<T>(
  data: T[],
  options: DateRollingOptions<T>
): DateSmoothedPoint<T>[] {
  const { getTime, metrics, getValue, window } = options

  const toMs = (d: T): number => {
    const t = getTime(d)
    return t instanceof Date ? t.getTime() : t
  }

  return rolling(data, {
    getX: toMs,
    metrics,
    getValue,
    windowSize: window.size,
  })
}

// ============================================================================
// Linear Mode Functions
// ============================================================================

/**
 * Aggregate linear/step data into numeric windows.
 */
export function aggregateLinear<T>(
  data: T[],
  options: LinearAggregateOptions<T>
): LinearAggregatedPoint[] {
  return aggregate(data, options)
}

/**
 * Apply rolling average to linear/step data.
 */
export function rollingLinear<T>(
  data: T[],
  options: LinearRollingOptions<T>
): LinearSmoothedPoint<T>[] {
  return rolling(data, options)
}

// ============================================================================
// Default Windows
// ============================================================================

/** Get default windows for a mode */
export function getDefaultWindows(mode: 'date'): WindowConfig[]
export function getDefaultWindows(mode: 'linear', maxSteps: number): WindowConfig[]
export function getDefaultWindows(mode: XAxisMode, maxSteps?: number): WindowConfig[] {
  if (mode === 'date') {
    return TIME_WINDOWS
  } else {
    return generateStepWindows(maxSteps ?? 10000)
  }
}
