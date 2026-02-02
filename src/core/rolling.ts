/**
 * Rolling average with O(n) two-pointer algorithm.
 *
 * Reference: ~/c/awair/www/src/hooks/useMultiDeviceAggregation.ts (applyRollingAverage)
 */

export interface RollingOptions<T> {
  getX: (d: T) => number
  metrics: string[]
  getValue: (d: T, metric: string) => number | null
  /** Window size in x-units (centered: ±windowSize/2) */
  windowSize: number
}

export interface SmoothedMetric {
  mean: number
  stddev: number
  count: number
}

export interface SmoothedPoint<T> {
  /** Original data point */
  original: T
  /** Per-metric smoothed values */
  smoothed: Record<string, SmoothedMetric>
}

/**
 * Apply centered rolling average with O(n) two-pointer algorithm.
 * Computes mean and stddev within rolling window.
 */
export function rolling<T>(
  data: T[],
  options: RollingOptions<T>
): SmoothedPoint<T>[] {
  // TODO: Implement - see ~/c/awair/www/src/hooks/useMultiDeviceAggregation.ts
  throw new Error('Not implemented')
}
