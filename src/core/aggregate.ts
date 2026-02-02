/**
 * Window aggregation: reduce data points to windows with mean/stddev.
 *
 * Reference: ~/c/awair/www/src/hooks/useDataAggregation.ts (aggregateData function)
 */

export interface AggregateOptions<T> {
  /** Function to extract x-value (time or step index) */
  getX: (d: T) => number
  /** Metric keys to aggregate */
  metrics: string[]
  /** Function to get metric value */
  getValue: (d: T, metric: string) => number | null
  /** Window size in x-units */
  windowSize: number
  /** Threshold for gap detection (multiple of windowSize, default: 3) */
  gapThreshold?: number
}

export interface MetricStats {
  mean: number
  stddev: number
  min: number
  max: number
  count: number
}

export interface AggregatedPoint {
  /** Window start x-value */
  x: number
  /** Window end x-value */
  xEnd: number
  /** Per-metric aggregations */
  metrics: Record<string, MetricStats>
  /** Whether this is a gap marker (null values) */
  isGap?: boolean
}

/**
 * Aggregate data into windows with mean/stddev per metric.
 * Inserts gap markers where data is missing.
 */
export function aggregate<T>(
  data: T[],
  options: AggregateOptions<T>
): AggregatedPoint[] {
  const { getX, metrics, getValue, windowSize, gapThreshold = 3 } = options

  if (data.length === 0) return []

  // Group data into windows
  const windows = new Map<number, T[]>()

  for (const d of data) {
    const x = getX(d)
    const windowStart = Math.floor(x / windowSize) * windowSize
    if (!windows.has(windowStart)) {
      windows.set(windowStart, [])
    }
    windows.get(windowStart)!.push(d)
  }

  // Sort window keys
  const sortedKeys = Array.from(windows.keys()).sort((a, b) => a - b)

  // Compute aggregations for each window
  const result: AggregatedPoint[] = []
  const gapThresholdValue = windowSize * gapThreshold

  for (let i = 0; i < sortedKeys.length; i++) {
    const windowStart = sortedKeys[i]

    // Insert gap marker if there's a large gap from the previous window
    if (i > 0) {
      const prevEnd = sortedKeys[i - 1] + windowSize
      const gap = windowStart - prevEnd
      if (gap > gapThresholdValue) {
        // Insert gap marker at midpoint
        const gapMidpoint = (prevEnd + windowStart) / 2
        result.push({
          x: gapMidpoint,
          xEnd: gapMidpoint,
          metrics: Object.fromEntries(
            metrics.map(m => [m, { mean: NaN, stddev: NaN, min: NaN, max: NaN, count: 0 }])
          ),
          isGap: true,
        })
      }
    }

    const points = windows.get(windowStart)!
    const metricsResult: Record<string, MetricStats> = {}

    for (const metric of metrics) {
      const values: number[] = []
      for (const p of points) {
        const v = getValue(p, metric)
        if (v !== null && !isNaN(v)) {
          values.push(v)
        }
      }

      if (values.length === 0) {
        metricsResult[metric] = { mean: NaN, stddev: NaN, min: NaN, max: NaN, count: 0 }
      } else {
        const count = values.length
        const sum = values.reduce((a, b) => a + b, 0)
        const mean = sum / count
        const min = Math.min(...values)
        const max = Math.max(...values)

        // Population stddev
        const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / count
        const stddev = Math.sqrt(variance)

        metricsResult[metric] = { mean, stddev, min, max, count }
      }
    }

    result.push({
      x: windowStart,
      xEnd: windowStart + windowSize,
      metrics: metricsResult,
    })
  }

  return result
}
