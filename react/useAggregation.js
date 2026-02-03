/**
 * React hook for data aggregation.
 *
 * Reference: ~/c/awair/www/src/hooks/useDataAggregation.ts
 */
import { useMemo } from 'react';
import { aggregate } from '../core/aggregate';
import { rolling } from '../core/rolling';
import { findOptimalWindow, getValidWindows, TIME_WINDOWS, generateStepWindows } from '../core/windows';
export function useAggregation(options) {
    const { data, getX, metrics, getValue, containerWidth, windows, targetPxPerPoint = 4, fixedWindowSize, smoothingWindowSize = 0, } = options;
    // Calculate data range
    const dataRange = useMemo(() => {
        if (data.length < 2)
            return 0;
        const xs = data.map(getX);
        return Math.max(...xs) - Math.min(...xs);
    }, [data, getX]);
    // Target points based on container width
    const targetPoints = useMemo(() => Math.max(50, containerWidth / targetPxPerPoint), [containerWidth, targetPxPerPoint]);
    // Get valid windows
    const validWindows = useMemo(() => getValidWindows(windows, dataRange, targetPoints), [windows, dataRange, targetPoints]);
    // Select window
    const window = useMemo(() => {
        if (fixedWindowSize) {
            const fixed = windows.find(w => w.size === fixedWindowSize);
            if (fixed)
                return fixed;
        }
        return findOptimalWindow(validWindows.length > 0 ? validWindows : windows, dataRange, targetPoints);
    }, [windows, validWindows, dataRange, targetPoints, fixedWindowSize]);
    // Aggregate data
    const aggregated = useMemo(() => aggregate(data, { getX, metrics, getValue, windowSize: window.size }), [data, getX, metrics, getValue, window.size]);
    // Apply smoothing if enabled
    const smoothed = useMemo(() => {
        if (smoothingWindowSize <= 0)
            return null;
        return rolling(aggregated, {
            getX: d => d.x,
            metrics,
            getValue: (d, m) => d.metrics[m]?.mean ?? null,
            windowSize: smoothingWindowSize,
        });
    }, [aggregated, metrics, smoothingWindowSize]);
    // Estimated points
    const estimatedPoints = dataRange > 0 ? Math.ceil(dataRange / window.size) : 0;
    return {
        aggregated,
        smoothed,
        window,
        validWindows,
        estimatedPoints,
    };
}
export function useDateAggregation(options) {
    const { data, getTime, metrics, getValue, containerWidth, windows = TIME_WINDOWS, targetPxPerPoint = 4, fixedWindow, smoothingWindow = null, } = options;
    // Convert Date to ms
    const getX = useMemo(() => {
        return (d) => {
            const t = getTime(d);
            return t instanceof Date ? t.getTime() : t;
        };
    }, [getTime]);
    const base = useAggregation({
        data,
        getX,
        metrics,
        getValue,
        containerWidth,
        windows,
        targetPxPerPoint,
        fixedWindowSize: fixedWindow?.size,
        smoothingWindowSize: smoothingWindow?.size ?? 0,
    });
    // Convert to Date output types
    const aggregated = useMemo(() => base.aggregated.map(pt => ({
        time: new Date(pt.x),
        timeEnd: new Date(pt.xEnd),
        metrics: pt.metrics,
        isGap: pt.isGap,
    })), [base.aggregated]);
    const smoothed = useMemo(() => {
        if (!base.smoothed)
            return null;
        return base.smoothed.map((pt, i) => ({
            original: aggregated[i],
            smoothed: pt.smoothed,
        }));
    }, [base.smoothed, aggregated]);
    return {
        aggregated,
        smoothed,
        window: base.window,
        validWindows: base.validWindows,
        estimatedPoints: base.estimatedPoints,
    };
}
export function useLinearAggregation(options) {
    const { data, getX, metrics, getValue, containerWidth, maxSteps, windows, targetPxPerPoint = 4, fixedWindowSize, smoothingWindowSize = 0, } = options;
    // Generate step windows if not provided
    const effectiveWindows = useMemo(() => windows ?? generateStepWindows(maxSteps ?? data.length), [windows, maxSteps, data.length]);
    return useAggregation({
        data,
        getX,
        metrics,
        getValue,
        containerWidth,
        windows: effectiveWindows,
        targetPxPerPoint,
        fixedWindowSize,
        smoothingWindowSize,
    });
}
//# sourceMappingURL=useAggregation.js.map