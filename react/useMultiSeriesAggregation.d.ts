/**
 * Hook for aggregating multiple data series with a shared window.
 *
 * Smoothing is applied to raw data BEFORE aggregation, so stddev bands
 * reflect actual variance in the underlying data (not variance in aggregated means).
 *
 * Reference: ~/c/awair/www/src/hooks/useMultiDeviceAggregation.ts
 */
import { AggregatedPoint } from '../core/aggregate';
import { WindowConfig } from '../core/windows';
export interface SeriesData<T> {
    id: string | number;
    name: string;
    data: T[];
}
export interface UseMultiSeriesAggregationOptions<T> {
    /** Array of series to aggregate */
    series: SeriesData<T>[];
    /** X-value accessor */
    getX: (d: T) => number;
    /** Metrics to aggregate */
    metrics: string[];
    /** Metric value accessor */
    getValue: (d: T, metric: string) => number | null;
    /** Container width in pixels */
    containerWidth: number;
    /** Available window configurations (default: TIME_WINDOWS) */
    windows?: WindowConfig[];
    /** Target pixels per point (default: 4) */
    targetPxPerPoint?: number;
    /** Fixed window size (overrides auto-selection) */
    fixedWindowSize?: number;
    /** Smoothing window size in x-units (0 = disabled) */
    smoothingWindowSize?: number;
    /** X-axis range filter [start, end] (optional) */
    xRange?: [number, number] | null;
    /** Gap threshold multiplier (default: 3) */
    gapThreshold?: number;
}
export interface SeriesAggregatedData {
    id: string | number;
    name: string;
    /** Raw data aggregated into windows */
    aggregated: AggregatedPoint[];
    /** Smoothed raw data aggregated into windows (null if smoothing disabled) */
    smoothed: AggregatedPoint[] | null;
}
export interface UseMultiSeriesAggregationResult {
    /** Aggregated data for each series */
    series: SeriesAggregatedData[];
    /** Current window config */
    window: WindowConfig;
    /** Valid windows for combined data range */
    validWindows: WindowConfig[];
    /** Estimated points at current window */
    estimatedPoints: number;
}
/**
 * Aggregate multiple series using a shared window.
 * Window is selected based on combined data range across all series.
 *
 * When smoothing is enabled, raw data is smoothed BEFORE aggregation.
 * This preserves the true variance of the underlying data in stddev bands.
 * Gaps in the aggregated data are detected and smoothed points within gaps are nulled.
 */
export declare function useMultiSeriesAggregation<T>(options: UseMultiSeriesAggregationOptions<T>): UseMultiSeriesAggregationResult;
//# sourceMappingURL=useMultiSeriesAggregation.d.ts.map