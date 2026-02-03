/**
 * X-axis mode types for timeseries vs linear data.
 *
 * - 'date': X values are timestamps (Date objects or ms since epoch)
 * - 'linear': X values are numeric indices/steps
 */
import { aggregate } from './aggregate';
import { rolling } from './rolling';
import { TIME_WINDOWS, generateStepWindows } from './windows';
// ============================================================================
// Date Mode Functions
// ============================================================================
/**
 * Aggregate timeseries data into time-based windows.
 * Timestamps are converted to Date objects in the output.
 */
export function aggregateDate(data, options) {
    const { getTime, metrics, getValue, window, gapThreshold } = options;
    const toMs = (d) => {
        const t = getTime(d);
        return t instanceof Date ? t.getTime() : t;
    };
    const result = aggregate(data, {
        getX: toMs,
        metrics,
        getValue,
        windowSize: window.size,
        gapThreshold,
    });
    return result.map(pt => ({
        time: new Date(pt.x),
        timeEnd: new Date(pt.xEnd),
        metrics: pt.metrics,
        isGap: pt.isGap,
    }));
}
/**
 * Apply rolling average to timeseries data.
 */
export function rollingDate(data, options) {
    const { getTime, metrics, getValue, window } = options;
    const toMs = (d) => {
        const t = getTime(d);
        return t instanceof Date ? t.getTime() : t;
    };
    return rolling(data, {
        getX: toMs,
        metrics,
        getValue,
        windowSize: window.size,
    });
}
// ============================================================================
// Linear Mode Functions
// ============================================================================
/**
 * Aggregate linear/step data into numeric windows.
 */
export function aggregateLinear(data, options) {
    return aggregate(data, options);
}
/**
 * Apply rolling average to linear/step data.
 */
export function rollingLinear(data, options) {
    return rolling(data, options);
}
export function getDefaultWindows(mode, maxSteps) {
    if (mode === 'date') {
        return TIME_WINDOWS;
    }
    else {
        return generateStepWindows(maxSteps ?? 10000);
    }
}
//# sourceMappingURL=modes.js.map