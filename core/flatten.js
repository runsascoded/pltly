/**
 * Utilities for flattening nested AggregatedPoint format to flat fields.
 *
 * Many consumers expect flat `{metric}_avg`, `{metric}_stddev` fields
 * rather than nested `metrics: { [metric]: { mean, stddev, ... } }`.
 */
/**
 * Flatten a single aggregated point's metrics to `{metric}_avg`, `{metric}_stddev`, etc.
 */
export function flattenPoint(point, metrics) {
    const result = {
        x: point.x,
        xEnd: point.xEnd,
        isGap: point.isGap,
        count: 0,
    };
    for (const metric of metrics) {
        const stats = point.metrics[metric];
        if (stats) {
            result[`${metric}_avg`] = isNaN(stats.mean) ? null : stats.mean;
            result[`${metric}_stddev`] = isNaN(stats.stddev) ? null : stats.stddev;
            result[`${metric}_min`] = isNaN(stats.min) ? null : stats.min;
            result[`${metric}_max`] = isNaN(stats.max) ? null : stats.max;
            // Use the first metric's count as the overall count
            if (result.count === 0) {
                result.count = stats.count;
            }
        }
        else {
            result[`${metric}_avg`] = null;
            result[`${metric}_stddev`] = null;
            result[`${metric}_min`] = null;
            result[`${metric}_max`] = null;
        }
    }
    return result;
}
/**
 * Flatten an array of aggregated points.
 */
export function flattenAll(data, metrics) {
    return data.map(point => flattenPoint(point, metrics));
}
/**
 * Convert flat point back to nested AggregatedPoint format.
 */
export function unflattenPoint(point, metrics) {
    const metricsObj = {};
    for (const metric of metrics) {
        const avg = point[`${metric}_avg`];
        const stddev = point[`${metric}_stddev`];
        const min = point[`${metric}_min`];
        const max = point[`${metric}_max`];
        metricsObj[metric] = {
            mean: typeof avg === 'number' ? avg : NaN,
            stddev: typeof stddev === 'number' ? stddev : NaN,
            min: typeof min === 'number' ? min : NaN,
            max: typeof max === 'number' ? max : NaN,
            count: point.count,
        };
    }
    return {
        x: point.x,
        xEnd: point.xEnd,
        metrics: metricsObj,
        isGap: point.isGap,
    };
}
/**
 * Convert flat points array back to nested AggregatedPoint format.
 */
export function unflattenAll(data, metrics) {
    return data.map(point => unflattenPoint(point, metrics));
}
/**
 * Flatten an aggregated point with Date timestamp.
 */
export function flattenDatePoint(point, metrics) {
    const flat = flattenPoint(point, metrics);
    return {
        timestamp: new Date(flat.x),
        isGap: flat.isGap,
        count: flat.count,
        ...Object.fromEntries(metrics.flatMap(m => [
            [`${m}_avg`, flat[`${m}_avg`]],
            [`${m}_stddev`, flat[`${m}_stddev`]],
        ])),
    };
}
/**
 * Flatten an array of aggregated points with Date timestamps.
 */
export function flattenDateAll(data, metrics) {
    return data.map(point => flattenDatePoint(point, metrics));
}
//# sourceMappingURL=flatten.js.map