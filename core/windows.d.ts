/**
 * Window configuration and selection logic.
 *
 * Reference: ~/c/awair/www/src/hooks/useDataAggregation.ts (TIME_WINDOWS, findOptimalWindow)
 */
export interface WindowConfig {
    /** Human-readable label */
    label: string;
    /** Size in x-units */
    size: number;
}
/** Standard time-based windows (milliseconds) */
export declare const TIME_WINDOWS: WindowConfig[];
/**
 * Generate step-based windows (1, 2, 5, 10, 20, 50, 100, ...).
 */
export declare function generateStepWindows(maxSteps: number): WindowConfig[];
/**
 * Generate log-scale windows. Each window spans equal distance in log-space,
 * producing geometric boundaries in data space.
 *
 * The returned `size` is in log-space units (pass to `aggregate`/`rolling` with `xScale: 'log'`).
 */
export declare function generateLogWindows(options: {
    /** Maximum x value in data */
    max: number;
    /** Minimum x value in data (default: 1, to avoid log(0)) */
    min?: number;
    /** Number of windows to generate at each ratio level. Default: generate standard series */
    ratios?: number[];
}): WindowConfig[];
/**
 * Find optimal window size for target point count.
 * Uses log-space distance to minimize perceptual error.
 */
export declare function findOptimalWindow(windows: WindowConfig[], dataRange: number, targetPoints: number): WindowConfig;
/**
 * Filter windows to those producing reasonable point counts.
 */
export declare function getValidWindows(windows: WindowConfig[], dataRange: number, targetPoints: number, minPoints?: number, maxPoints?: number): WindowConfig[];
//# sourceMappingURL=windows.d.ts.map