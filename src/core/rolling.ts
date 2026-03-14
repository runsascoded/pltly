/**
 * Rolling average with O(n) two-pointer algorithm.
 *
 * Reference: ~/c/awair/www/src/hooks/useMultiDeviceAggregation.ts (applyRollingAverage)
 */

export interface RollingOptions<T> {
  getX: (d: T) => number
  metrics: string[]
  getValue: (d: T, metric: string) => number | null
  /** Window size in x-units (centered: ±windowSize/2) or log-space units */
  windowSize: number
  /** X-axis scale for window boundaries. Default: 'linear' */
  xScale?: 'linear' | 'log'
}

export interface RollingRawOptions<T, O> extends RollingOptions<T> {
  /** Function to create output with smoothed values */
  createOutput: (original: T, smoothed: Record<string, SmoothedMetric>) => O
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
 *
 * Uses Welford's online algorithm for numerically stable variance computation.
 */
export function rolling<T>(
  data: T[],
  options: RollingOptions<T>
): SmoothedPoint<T>[] {
  const { getX, metrics, getValue, windowSize, xScale = 'linear' } = options

  if (data.length === 0) return []

  const isLog = xScale === 'log'
  const halfWindow = windowSize / 2
  const result: SmoothedPoint<T>[] = []

  // For each metric, use two-pointer technique with a queue of values
  // left pointer tracks window start, right pointer tracks window end

  // Per-metric state for two-pointer algorithm
  interface MetricState {
    left: number           // Left pointer index
    right: number          // Right pointer index (exclusive)
    values: number[]       // Queue of values currently in window
    sum: number            // Running sum
    sumSq: number          // Running sum of squares
  }

  const states: Record<string, MetricState> = {}
  for (const metric of metrics) {
    states[metric] = { left: 0, right: 0, values: [], sum: 0, sumSq: 0 }
  }

  for (let i = 0; i < data.length; i++) {
    const currentX = getX(data[i])
    let windowStart: number, windowEnd: number
    if (isLog && currentX > 0) {
      // In log scale, window is multiplicative: [x / sqrt(ratio), x * sqrt(ratio)]
      const factor = Math.exp(halfWindow)
      windowStart = currentX / factor
      windowEnd = currentX * factor
    } else {
      windowStart = currentX - halfWindow
      windowEnd = currentX + halfWindow
    }

    const smoothed: Record<string, SmoothedMetric> = {}

    for (const metric of metrics) {
      const state = states[metric]

      // Advance right pointer: add new values that entered the window
      while (state.right < data.length && getX(data[state.right]) <= windowEnd) {
        const v = getValue(data[state.right], metric)
        if (v !== null && !isNaN(v)) {
          state.values.push(v)
          state.sum += v
          state.sumSq += v * v
        }
        state.right++
      }

      // Advance left pointer: remove old values that left the window
      while (state.left < data.length && getX(data[state.left]) < windowStart) {
        const v = getValue(data[state.left], metric)
        if (v !== null && !isNaN(v)) {
          const removed = state.values.shift()!
          state.sum -= removed
          state.sumSq -= removed * removed
        }
        state.left++
      }

      const count = state.values.length
      if (count === 0) {
        smoothed[metric] = { mean: NaN, stddev: NaN, count: 0 }
      } else {
        const mean = state.sum / count
        // Variance using sum of squares: Var = E[X²] - E[X]²
        const variance = Math.max(0, state.sumSq / count - mean * mean)
        const stddev = Math.sqrt(variance)

        smoothed[metric] = { mean, stddev, count }
      }
    }

    result.push({
      original: data[i],
      smoothed,
    })
  }

  return result
}

/**
 * Apply rolling average to raw data, returning transformed output.
 *
 * Unlike rolling() which wraps original data in SmoothedPoint,
 * this lets you create custom output types with smoothed values baked in.
 * Useful for creating records with smoothed metric values and optional stddev fields.
 *
 * @example
 * ```typescript
 * const smoothed = rollingRaw(data, {
 *   getX: d => d.timestamp,
 *   metrics: ['temp', 'co2'],
 *   getValue: (d, m) => d[m],
 *   windowSize: 300_000, // 5 minutes
 *   createOutput: (original, smoothed) => ({
 *     ...original,
 *     temp: smoothed.temp.mean,
 *     co2: smoothed.co2.mean,
 *     temp_stddev: smoothed.temp.stddev,
 *     co2_stddev: smoothed.co2.stddev,
 *   }),
 * })
 * ```
 */
export function rollingRaw<T, O>(
  data: T[],
  options: RollingRawOptions<T, O>
): O[] {
  const { createOutput, ...baseOptions } = options
  const smoothedPoints = rolling(data, baseOptions)
  return smoothedPoints.map(sp => createOutput(sp.original, sp.smoothed))
}
