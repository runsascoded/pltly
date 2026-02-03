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
export { aggregate, } from './core/aggregate';
export { rolling, rollingRaw, } from './core/rolling';
export { TIME_WINDOWS, generateStepWindows, findOptimalWindow, getValidWindows, } from './core/windows';
export { detectGaps, splitAtGaps, } from './core/gaps';
export { flattenPoint, flattenAll, flattenDatePoint, flattenDateAll, unflattenPoint, unflattenAll, } from './core/flatten';
export { aggregateDate, aggregateLinear, rollingDate, rollingLinear, getDefaultWindows, } from './core/modes';
// React hooks and components
export { useAggregation, useDateAggregation, useLinearAggregation, } from './react/useAggregation';
export { useMultiSeriesAggregation, } from './react/useMultiSeriesAggregation';
export { AggregationControl, } from './react/AggregationControl';
// Plotly utilities
export { buildTraces, } from './plotly/traces';
export { getResponsiveTicks, createLayout, } from './plotly/layout';
//# sourceMappingURL=index.js.map