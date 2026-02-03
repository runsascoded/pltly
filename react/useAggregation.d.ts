/**
 * React hook for data aggregation.
 *
 * Reference: ~/c/awair/www/src/hooks/useDataAggregation.ts
 */
import { AggregatedPoint } from '../core/aggregate';
import { SmoothedPoint, SmoothedMetric } from '../core/rolling';
import { WindowConfig } from '../core/windows';
export interface UseAggregationOptions<T> {
    /** Raw data points */
    data: T[];
    /** X-value accessor */
    getX: (d: T) => number;
    /** Metrics to aggregate */
    metrics: string[];
    /** Metric value accessor */
    getValue: (d: T, metric: string) => number | null;
    /** Container width in pixels */
    containerWidth: number;
    /** Available window configurations */
    windows: WindowConfig[];
    /** Target pixels per point (default: 4) */
    targetPxPerPoint?: number;
    /** Fixed window size (overrides auto-selection) */
    fixedWindowSize?: number;
    /** Rolling average window size in x-units (0 = disabled) */
    smoothingWindowSize?: number;
}
export interface UseAggregationResult {
    /** Aggregated data points */
    aggregated: AggregatedPoint[];
    /** Smoothed data (if smoothing enabled) */
    smoothed: SmoothedPoint<AggregatedPoint>[] | null;
    /** Current window config */
    window: WindowConfig;
    /** Valid windows for current data range */
    validWindows: WindowConfig[];
    /** Estimated points at current window */
    estimatedPoints: number;
}
export declare function useAggregation<T>(options: UseAggregationOptions<T>): UseAggregationResult;
export interface UseDateAggregationOptions<T> {
    /** Raw data points */
    data: T[];
    /** Timestamp accessor (Date or ms) */
    getTime: (d: T) => Date | number;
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
    /** Fixed window (overrides auto-selection) */
    fixedWindow?: WindowConfig;
    /** Smoothing window (null = disabled) */
    smoothingWindow?: WindowConfig | null;
}
export interface DateAggregatedPoint {
    time: Date;
    timeEnd: Date;
    metrics: Record<string, {
        mean: number;
        stddev: number;
        min: number;
        max: number;
        count: number;
    }>;
    isGap?: boolean;
}
export interface DateSmoothedPoint {
    original: DateAggregatedPoint;
    smoothed: Record<string, SmoothedMetric>;
}
export interface UseDateAggregationResult {
    aggregated: DateAggregatedPoint[];
    smoothed: DateSmoothedPoint[] | null;
    window: WindowConfig;
    validWindows: WindowConfig[];
    estimatedPoints: number;
}
export declare function useDateAggregation<T>(options: UseDateAggregationOptions<T>): UseDateAggregationResult;
export interface UseLinearAggregationOptions<T> {
    /** Raw data points */
    data: T[];
    /** X-value accessor (step index) */
    getX: (d: T) => number;
    /** Metrics to aggregate */
    metrics: string[];
    /** Metric value accessor */
    getValue: (d: T, metric: string) => number | null;
    /** Container width in pixels */
    containerWidth: number;
    /** Max step for window generation (default: data length) */
    maxSteps?: number;
    /** Available window configurations (default: generated from maxSteps) */
    windows?: WindowConfig[];
    /** Target pixels per point (default: 4) */
    targetPxPerPoint?: number;
    /** Fixed window size (overrides auto-selection) */
    fixedWindowSize?: number;
    /** Smoothing window size (0 = disabled) */
    smoothingWindowSize?: number;
}
export type UseLinearAggregationResult = UseAggregationResult;
export declare function useLinearAggregation<T>(options: UseLinearAggregationOptions<T>): UseLinearAggregationResult;
//# sourceMappingURL=useAggregation.d.ts.map