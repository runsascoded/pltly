import { type DualAxisAlignment, type TickDensity } from '../plotly/dual-axis';
export interface UseAlignedDualAxesOptions {
    /** Values for the left (y) axis */
    values1: number[];
    /** Values for the right (y2) axis */
    values2: number[];
    /** Tick density: pixel-based or explicit count range */
    density?: TickDensity;
    /** Plot area height in px (required when using pxPerTick density) */
    height?: number;
    /** @deprecated Use `density: { nticks: { min, max } }` instead */
    minTicks?: number;
    /** @deprecated Use `density: { nticks: { min, max } }` instead */
    maxTicks?: number;
    /** If true, force each axis to include 0. Default: true */
    includeZero?: boolean;
}
/**
 * React convenience hook wrapping `alignDualAxes`. Auto-computes ranges
 * from value arrays. Returns `null` if alignment can't be computed
 * (empty arrays, equal min/max, etc.) — caller should use Plotly defaults.
 */
export declare function useAlignedDualAxes(options: UseAlignedDualAxesOptions): DualAxisAlignment | null;
//# sourceMappingURL=useAlignedDualAxes.d.ts.map