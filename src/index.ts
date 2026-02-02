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
  rollingRaw,
  type RollingOptions,
  type RollingRawOptions,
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

export {
  flattenPoint,
  flattenAll,
  flattenDatePoint,
  flattenDateAll,
  unflattenPoint,
  unflattenAll,
  type FlatAggregatedPoint,
  type FlatDateAggregatedPoint,
} from './core/flatten'

export {
  aggregateDate,
  aggregateLinear,
  rollingDate,
  rollingLinear,
  getDefaultWindows,
  type XAxisMode,
  type DateAggregateOptions,
  type DateAggregatedPoint,
  type DateRollingOptions,
  type DateSmoothedPoint,
  type LinearAggregateOptions,
  type LinearAggregatedPoint,
  type LinearRollingOptions,
  type LinearSmoothedPoint,
} from './core/modes'

// React hooks and components
export {
  useAggregation,
  useDateAggregation,
  useLinearAggregation,
  type UseAggregationOptions,
  type UseAggregationResult,
  type UseDateAggregationOptions,
  type UseDateAggregationResult,
  type UseLinearAggregationOptions,
  type UseLinearAggregationResult,
  type DateAggregatedPoint as ReactDateAggregatedPoint,
  type DateSmoothedPoint as ReactDateSmoothedPoint,
} from './react/useAggregation'

export {
  useMultiSeriesAggregation,
  type SeriesData,
  type UseMultiSeriesAggregationOptions,
  type SeriesAggregatedData,
  type UseMultiSeriesAggregationResult,
} from './react/useMultiSeriesAggregation'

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
