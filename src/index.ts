/**
 * @rdub/agg-plot - Aggregated timeseries plotting for large datasets
 *
 * @example
 * ```typescript
 * import { useAggregation, buildTraces, generateStepWindows } from '@rdub/agg-plot'
 *
 * const { aggregated, smoothed, window } = useAggregation({
 *   data: myData,
 *   getX: d => d.step,
 *   metrics: ['error'],
 *   getValue: d => d.error,
 *   containerWidth: 800,
 *   windows: generateStepWindows(10000),
 * })
 *
 * const traces = buildTraces({
 *   data: aggregated,
 *   smoothed,
 *   traces: [{ metric: 'error', name: 'Error', color: 'red' }],
 * })
 * ```
 */

// Core algorithms
export {
  aggregate,
  type AggregateOptions,
  type AggregatedPoint,
  type MetricStats,
} from './core/aggregate'

export {
  rolling,
  type RollingOptions,
  type SmoothedPoint,
  type SmoothedMetric,
} from './core/rolling'

export {
  TIME_WINDOWS,
  generateStepWindows,
  findOptimalWindow,
  getValidWindows,
  type WindowConfig,
} from './core/windows'

export {
  detectGaps,
  splitAtGaps,
} from './core/gaps'

// React hooks and components
export {
  useAggregation,
  type UseAggregationOptions,
  type UseAggregationResult,
} from './react/useAggregation'

export {
  AggregationControl,
  type AggregationControlProps,
} from './react/AggregationControl'

// Plotly utilities
export {
  buildTraces,
  type TraceConfig,
  type BuildTracesOptions,
  type PlotlyTrace,
} from './plotly/traces'

export {
  getResponsiveTicks,
  createLayout,
  type ResponsiveTicksOptions,
  type CreateLayoutOptions,
} from './plotly/layout'
