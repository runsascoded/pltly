/**
 * Window aggregation: reduce data points to windows with mean/stddev.
 *
 * Reference: ~/c/awair/www/src/hooks/useDataAggregation.ts (aggregateData function)
 */
export interface AggregateOptions<T> {
    /** Function to extract x-value (time or step index) */
    getX: (d: T) => number;
    /** Metric keys to aggregate */
    metrics: string[];
    /** Function to get metric value */
    getValue: (d: T, metric: string) => number | null;
    /** Window size in x-units (linear) or log-space units (log) */
    windowSize: number;
    /** Threshold for gap detection (multiple of windowSize, default: 3) */
    gapThreshold?: number;
    /** X-axis scale for window boundaries. Default: 'linear' */
    xScale?: 'linear' | 'log';
}
export interface MetricStats {
    mean: number;
    stddev: number;
    min: number;
    max: number;
    count: number;
}
export interface AggregatedPoint {
    /** Window start x-value */
    x: number;
    /** Window end x-value */
    xEnd: number;
    /** Per-metric aggregations */
    metrics: Record<string, MetricStats>;
    /** Whether this is a gap marker (null values) */
    isGap?: boolean;
}
/**
 * Aggregate data into windows with mean/stddev per metric.
 * Inserts gap markers where data is missing.
 */
export declare function aggregate<T>(data: T[], options: AggregateOptions<T>): AggregatedPoint[];
//# sourceMappingURL=aggregate.d.ts.map