/**
 * Rolling average with O(n) two-pointer algorithm.
 *
 * Reference: ~/c/awair/www/src/hooks/useMultiDeviceAggregation.ts (applyRollingAverage)
 */
export interface RollingOptions<T> {
    getX: (d: T) => number;
    metrics: string[];
    getValue: (d: T, metric: string) => number | null;
    /** Window size in x-units (centered: ±windowSize/2) or log-space units */
    windowSize: number;
    /** X-axis scale for window boundaries. Default: 'linear' */
    xScale?: 'linear' | 'log';
}
export interface RollingRawOptions<T, O> extends RollingOptions<T> {
    /** Function to create output with smoothed values */
    createOutput: (original: T, smoothed: Record<string, SmoothedMetric>) => O;
}
export interface SmoothedMetric {
    mean: number;
    stddev: number;
    count: number;
}
export interface SmoothedPoint<T> {
    /** Original data point */
    original: T;
    /** Per-metric smoothed values */
    smoothed: Record<string, SmoothedMetric>;
}
/**
 * Apply centered rolling average with O(n) two-pointer algorithm.
 * Computes mean and stddev within rolling window.
 *
 * Uses Welford's online algorithm for numerically stable variance computation.
 */
export declare function rolling<T>(data: T[], options: RollingOptions<T>): SmoothedPoint<T>[];
/**
 * Apply rolling average to raw data, returning transformed output.
 *
 * Unlike rolling() which wraps original data in SmoothedPoint,
 * this lets you create custom output types with smoothed values baked in.
 * Useful for creating records with smoothed metric values and optional stddev fields.
 *
 * @example
 * ```typescript
 * const smoothed = rollingRaw(data, {
 *   getX: d => d.timestamp,
 *   metrics: ['temp', 'co2'],
 *   getValue: (d, m) => d[m],
 *   windowSize: 300_000, // 5 minutes
 *   createOutput: (original, smoothed) => ({
 *     ...original,
 *     temp: smoothed.temp.mean,
 *     co2: smoothed.co2.mean,
 *     temp_stddev: smoothed.temp.stddev,
 *     co2_stddev: smoothed.co2.stddev,
 *   }),
 * })
 * ```
 */
export declare function rollingRaw<T, O>(data: T[], options: RollingRawOptions<T, O>): O[];
//# sourceMappingURL=rolling.d.ts.map