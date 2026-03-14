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
  /** Window size in x-units (linear) or log-space units (log) */
  windowSize: number
  /** Threshold for gap detection (multiple of windowSize, default: 3) */
  gapThreshold?: number
  /** X-axis scale for window boundaries. Default: 'linear' */
  xScale?: 'linear' | 'log'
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
  const { getX, metrics, getValue, windowSize, gapThreshold = 3, xScale = 'linear' } = options

  if (data.length === 0) return []

  const isLog = xScale === 'log'

  // Group data into windows
  const windows = new Map<number, T[]>()

  for (const d of data) {
    const x = getX(d)
    if (isLog && x <= 0) continue // skip non-positive values in log mode
    const mapped = isLog ? Math.log(x) : x
    const windowStart = Math.floor(mapped / windowSize) * windowSize
    if (!windows.has(windowStart)) {
      windows.set(windowStart, [])
    }
    windows.get(windowStart)!.push(d)
  }

  // Sort window keys (in log-space or linear-space)
  const sortedKeys = Array.from(windows.keys()).sort((a, b) => a - b)

  // Compute aggregations for each window
  const result: AggregatedPoint[] = []
  const gapThresholdValue = windowSize * gapThreshold

  for (let i = 0; i < sortedKeys.length; i++) {
    const windowKey = sortedKeys[i]

    // Insert gap marker if there's a large gap from the previous window
    if (i > 0) {
      const prevEnd = sortedKeys[i - 1] + windowSize
      const gap = windowKey - prevEnd
      if (gap > gapThresholdValue) {
        const gapMidpoint = (prevEnd + windowKey) / 2
        const gapX = isLog ? Math.exp(gapMidpoint) : gapMidpoint
        result.push({
          x: gapX,
          xEnd: gapX,
          metrics: Object.fromEntries(
            metrics.map(m => [m, { mean: NaN, stddev: NaN, min: NaN, max: NaN, count: 0 }])
          ),
          isGap: true,
        })
      }
    }

    const points = windows.get(windowKey)!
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

    // Convert window boundaries back to data space
    const xStart = isLog ? Math.exp(windowKey) : windowKey
    const xEnd = isLog ? Math.exp(windowKey + windowSize) : windowKey + windowSize

    result.push({
      x: xStart,
      xEnd,
      metrics: metricsResult,
    })
  }

  return result
}
