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
 * Find optimal window size for target point count.
 * Uses log-space distance to minimize perceptual error.
 */
export declare function findOptimalWindow(windows: WindowConfig[], dataRange: number, targetPoints: number): WindowConfig;
/**
 * Filter windows to those producing reasonable point counts.
 */
export declare function getValidWindows(windows: WindowConfig[], dataRange: number, targetPoints: number, minPoints?: number, maxPoints?: number): WindowConfig[];
//# sourceMappingURL=windows.d.ts.map