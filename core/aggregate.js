/**
 * Window aggregation: reduce data points to windows with mean/stddev.
 *
 * Reference: ~/c/awair/www/src/hooks/useDataAggregation.ts (aggregateData function)
 */
/**
 * Aggregate data into windows with mean/stddev per metric.
 * Inserts gap markers where data is missing.
 */
export function aggregate(data, options) {
    const { getX, metrics, getValue, windowSize, gapThreshold = 3 } = options;
    if (data.length === 0)
        return [];
    // Group data into windows
    const windows = new Map();
    for (const d of data) {
        const x = getX(d);
        const windowStart = Math.floor(x / windowSize) * windowSize;
        if (!windows.has(windowStart)) {
            windows.set(windowStart, []);
        }
        windows.get(windowStart).push(d);
    }
    // Sort window keys
    const sortedKeys = Array.from(windows.keys()).sort((a, b) => a - b);
    // Compute aggregations for each window
    const result = [];
    const gapThresholdValue = windowSize * gapThreshold;
    for (let i = 0; i < sortedKeys.length; i++) {
        const windowStart = sortedKeys[i];
        // Insert gap marker if there's a large gap from the previous window
        if (i > 0) {
            const prevEnd = sortedKeys[i - 1] + windowSize;
            const gap = windowStart - prevEnd;
            if (gap > gapThresholdValue) {
                // Insert gap marker at midpoint
                const gapMidpoint = (prevEnd + windowStart) / 2;
                result.push({
                    x: gapMidpoint,
                    xEnd: gapMidpoint,
                    metrics: Object.fromEntries(metrics.map(m => [m, { mean: NaN, stddev: NaN, min: NaN, max: NaN, count: 0 }])),
                    isGap: true,
                });
            }
        }
        const points = windows.get(windowStart);
        const metricsResult = {};
        for (const metric of metrics) {
            const values = [];
            for (const p of points) {
                const v = getValue(p, metric);
                if (v !== null && !isNaN(v)) {
                    values.push(v);
                }
            }
            if (values.length === 0) {
                metricsResult[metric] = { mean: NaN, stddev: NaN, min: NaN, max: NaN, count: 0 };
            }
            else {
                const count = values.length;
                const sum = values.reduce((a, b) => a + b, 0);
                const mean = sum / count;
                const min = Math.min(...values);
                const max = Math.max(...values);
                // Population stddev
                const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / count;
                const stddev = Math.sqrt(variance);
                metricsResult[metric] = { mean, stddev, min, max, count };
            }
        }
        result.push({
            x: windowStart,
            xEnd: windowStart + windowSize,
            metrics: metricsResult,
        });
    }
    return result;
}
//# sourceMappingURL=aggregate.js.map