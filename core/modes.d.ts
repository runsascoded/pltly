/**
 * X-axis mode types for timeseries vs linear data.
 *
 * - 'date': X values are timestamps (Date objects or ms since epoch)
 * - 'linear': X values are numeric indices/steps
 */
import { MetricStats } from './aggregate';
import { RollingOptions, SmoothedPoint, SmoothedMetric } from './rolling';
import { WindowConfig } from './windows';
export type XAxisMode = 'date' | 'linear';
export interface DateAggregateOptions<T> {
    /** Function to extract timestamp (Date or ms) */
    getTime: (d: T) => Date | number;
    /** Metric keys to aggregate */
    metrics: string[];
    /** Function to get metric value */
    getValue: (d: T, metric: string) => number | null;
    /** Window config (from TIME_WINDOWS) */
    window: WindowConfig;
    /** Threshold for gap detection (multiple of window size, default: 3) */
    gapThreshold?: number;
}
export interface DateAggregatedPoint {
    /** Window start timestamp */
    time: Date;
    /** Window end timestamp */
    timeEnd: Date;
    /** Per-metric aggregations */
    metrics: Record<string, MetricStats>;
    /** Whether this is a gap marker */
    isGap?: boolean;
}
export interface DateRollingOptions<T> {
    getTime: (d: T) => Date | number;
    metrics: string[];
    getValue: (d: T, metric: string) => number | null;
    /** Window config (centered: ±size/2) */
    window: WindowConfig;
}
export interface DateSmoothedPoint<T> {
    original: T;
    smoothed: Record<string, SmoothedMetric>;
}
export interface LinearAggregateOptions<T> {
    /** Function to extract x-value (step index) */
    getX: (d: T) => number;
    /** Metric keys to aggregate */
    metrics: string[];
    /** Function to get metric value */
    getValue: (d: T, metric: string) => number | null;
    /** Window size in x-units */
    windowSize: number;
    /** Threshold for gap detection (multiple of window size, default: 3) */
    gapThreshold?: number;
}
export interface LinearAggregatedPoint {
    /** Window start x-value */
    x: number;
    /** Window end x-value */
    xEnd: number;
    /** Per-metric aggregations */
    metrics: Record<string, MetricStats>;
    /** Whether this is a gap marker */
    isGap?: boolean;
}
export type LinearRollingOptions<T> = RollingOptions<T>;
export type LinearSmoothedPoint<T> = SmoothedPoint<T>;
/**
 * Aggregate timeseries data into time-based windows.
 * Timestamps are converted to Date objects in the output.
 */
export declare function aggregateDate<T>(data: T[], options: DateAggregateOptions<T>): DateAggregatedPoint[];
/**
 * Apply rolling average to timeseries data.
 */
export declare function rollingDate<T>(data: T[], options: DateRollingOptions<T>): DateSmoothedPoint<T>[];
/**
 * Aggregate linear/step data into numeric windows.
 */
export declare function aggregateLinear<T>(data: T[], options: LinearAggregateOptions<T>): LinearAggregatedPoint[];
/**
 * Apply rolling average to linear/step data.
 */
export declare function rollingLinear<T>(data: T[], options: LinearRollingOptions<T>): LinearSmoothedPoint<T>[];
/** Get default windows for a mode */
export declare function getDefaultWindows(mode: 'date'): WindowConfig[];
export declare function getDefaultWindows(mode: 'linear', maxSteps: number): WindowConfig[];
//# sourceMappingURL=modes.d.ts.map