/**
 * Hook for aggregating multiple data series with a shared window.
 *
 * Smoothing is applied to raw data BEFORE aggregation, so stddev bands
 * reflect actual variance in the underlying data (not variance in aggregated means).
 *
 * Reference: ~/c/awair/www/src/hooks/useMultiDeviceAggregation.ts
 */

import { useMemo } from 'react'
import { aggregate, AggregatedPoint } from '../core/aggregate'
import { detectGaps } from '../core/gaps'
import { rollingRaw } from '../core/rolling'
import { WindowConfig, findOptimalWindow, getValidWindows, TIME_WINDOWS } from '../core/windows'

export interface SeriesData<T> {
  id: string | number
  name: string
  data: T[]
}

export interface UseMultiSeriesAggregationOptions<T> {
  /** Array of series to aggregate */
  series: SeriesData<T>[]
  /** X-value accessor */
  getX: (d: T) => number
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
  /** Fixed window size (overrides auto-selection) */
  fixedWindowSize?: number
  /** Smoothing window size in x-units (0 = disabled) */
  smoothingWindowSize?: number
  /** X-axis range filter [start, end] (optional) */
  xRange?: [number, number] | null
  /** Gap threshold multiplier (default: 3) */
  gapThreshold?: number
}

export interface SeriesAggregatedData {
  id: string | number
  name: string
  /** Raw data aggregated into windows */
  aggregated: AggregatedPoint[]
  /** Smoothed raw data aggregated into windows (null if smoothing disabled) */
  smoothed: AggregatedPoint[] | null
}

export interface UseMultiSeriesAggregationResult {
  /** Aggregated data for each series */
  series: SeriesAggregatedData[]
  /** Current window config */
  window: WindowConfig
  /** Valid windows for combined data range */
  validWindows: WindowConfig[]
  /** Estimated points at current window */
  estimatedPoints: number
}

/**
 * Aggregate multiple series using a shared window.
 * Window is selected based on combined data range across all series.
 *
 * When smoothing is enabled, raw data is smoothed BEFORE aggregation.
 * This preserves the true variance of the underlying data in stddev bands.
 * Gaps in the aggregated data are detected and smoothed points within gaps are nulled.
 */
export function useMultiSeriesAggregation<T>(
  options: UseMultiSeriesAggregationOptions<T>
): UseMultiSeriesAggregationResult {
  const {
    series,
    getX,
    metrics,
    getValue,
    containerWidth,
    windows = TIME_WINDOWS,
    targetPxPerPoint = 4,
    fixedWindowSize,
    smoothingWindowSize = 0,
    xRange,
    gapThreshold = 3,
  } = options

  // Calculate combined data range from all series
  const combinedRange = useMemo(() => {
    let minX = Infinity
    let maxX = -Infinity

    for (const s of series) {
      for (const d of s.data) {
        const x = getX(d)
        if (x < minX) minX = x
        if (x > maxX) maxX = x
      }
    }

    if (xRange) {
      minX = Math.max(minX, xRange[0])
      maxX = Math.min(maxX, xRange[1])
    }

    return minX <= maxX ? maxX - minX : 0
  }, [series, getX, xRange])

  // Target points based on container width
  const targetPoints = useMemo(
    () => Math.max(50, containerWidth / targetPxPerPoint),
    [containerWidth, targetPxPerPoint]
  )

  // Get valid windows based on combined range
  const validWindows = useMemo(
    () => getValidWindows(windows, combinedRange, targetPoints),
    [windows, combinedRange, targetPoints]
  )

  // Select window
  const window = useMemo(() => {
    if (fixedWindowSize) {
      const fixed = windows.find(w => w.size === fixedWindowSize)
      if (fixed) return fixed
    }
    return findOptimalWindow(
      validWindows.length > 0 ? validWindows : windows,
      combinedRange,
      targetPoints
    )
  }, [windows, validWindows, combinedRange, targetPoints, fixedWindowSize])

  // Aggregate each series with the shared window
  const aggregatedSeries = useMemo(() => {
    return series.map(s => {
      // Filter data to xRange if specified
      let dataInRange = s.data
      if (xRange) {
        dataInRange = s.data.filter(d => {
          const x = getX(d)
          return x >= xRange[0] && x <= xRange[1]
        })
      }

      // Aggregate raw data
      const aggregated = aggregate(dataInRange, {
        getX,
        metrics,
        getValue,
        windowSize: window.size,
        gapThreshold,
      })

      // Smoothing: apply to raw data BEFORE aggregation
      let smoothed: AggregatedPoint[] | null = null
      if (smoothingWindowSize > 0) {
        // Sort data by x-value (required for rolling's two-pointer algorithm)
        const sortedData = [...s.data].sort((a, b) => getX(a) - getX(b))

        // Smooth the full dataset (for accurate edge values), then filter to range
        const smoothedData = rollingRaw(sortedData, {
          getX,
          metrics,
          getValue,
          windowSize: smoothingWindowSize,
          createOutput: (original, smoothedMetrics) => {
            // Create a new object with smoothed metric values
            const result: Record<string, unknown> = { __x: getX(original) }
            for (const m of metrics) {
              result[m] = smoothedMetrics[m]?.mean ?? getValue(original, m)
              result[`${m}_stddev`] = smoothedMetrics[m]?.stddev ?? 0
            }
            return result
          },
        })

        // Filter smoothed data to range
        let smoothedInRange = smoothedData
        if (xRange) {
          smoothedInRange = smoothedData.filter(d => {
            const x = d.__x as number
            return x >= xRange[0] && x <= xRange[1]
          })
        }

        // Aggregate the smoothed data
        const smoothedAggregated = aggregate(smoothedInRange, {
          getX: d => d.__x as number,
          metrics,
          getValue: (d, m) => d[m] as number | null,
          windowSize: window.size,
          gapThreshold,
        })

        // Replace computed stddevs with averaged pre-computed rolling stddevs
        // The aggregate function computes stddev from smoothed means, but we want
        // the average of the rolling stddevs that were computed on raw data
        for (const aggPoint of smoothedAggregated) {
          if (aggPoint.isGap) continue

          // Find smoothed points in this window
          const windowStart = aggPoint.x
          const windowEnd = aggPoint.xEnd
          const pointsInWindow = smoothedInRange.filter(d => {
            const x = d.__x as number
            return x >= windowStart && x < windowEnd
          })

          if (pointsInWindow.length > 0) {
            for (const m of metrics) {
              // Average the pre-computed rolling stddevs
              const stddevs = pointsInWindow
                .map(d => d[`${m}_stddev`] as number)
                .filter(v => v !== undefined && !isNaN(v))
              if (stddevs.length > 0) {
                const avgStddev = stddevs.reduce((a, b) => a + b, 0) / stddevs.length
                aggPoint.metrics[m].stddev = avgStddev
              }
            }
          }
        }

        // Detect gaps in raw aggregated data and null out smoothed points in gaps
        const realPoints = aggregated.filter(d => !d.isGap)
        const gapThresholdValue = window.size * gapThreshold
        const gapIndices = detectGaps(realPoints, d => d.x, gapThresholdValue)

        // Build gap ranges
        const gapRanges: Array<{ start: number; end: number }> = gapIndices.map(i => ({
          start: realPoints[i - 1].x,
          end: realPoints[i].x,
        }))

        // Null out smoothed points that fall within gaps
        smoothed = smoothedAggregated.map(d => {
          for (const gap of gapRanges) {
            if (d.x > gap.start && d.x < gap.end) {
              // Create a gap marker with NaN values
              return {
                ...d,
                isGap: true,
                metrics: Object.fromEntries(
                  metrics.map(m => [m, { mean: NaN, stddev: NaN, min: NaN, max: NaN, count: 0 }])
                ),
              }
            }
          }
          return d
        })
      }

      return {
        id: s.id,
        name: s.name,
        aggregated,
        smoothed,
      }
    })
  }, [series, getX, metrics, getValue, window.size, smoothingWindowSize, xRange, gapThreshold])

  // Estimated points
  const estimatedPoints = combinedRange > 0 ? Math.ceil(combinedRange / window.size) : 0

  return {
    series: aggregatedSeries,
    window,
    validWindows,
    estimatedPoints,
  }
}
