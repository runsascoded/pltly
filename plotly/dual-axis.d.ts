/** Tick density specification: either pixel-based or explicit count */
export type TickDensity = {
    pxPerTick: {
        min: number;
        max: number;
    };
} | {
    nticks: {
        min: number;
        max: number;
    };
};
export interface AlignDualAxesOptions {
    /** Data range for left (y) axis: [min, max] */
    range1: [number, number];
    /** Data range for right (y2) axis: [min, max] */
    range2: [number, number];
    /** Tick density: pixel-based or explicit count range. Default: nticks 4–8 */
    density?: TickDensity;
    /** Plot area height in px (required when using pxPerTick density) */
    height?: number;
    /** @deprecated Use `density: { nticks: { min, max } }` instead */
    minTicks?: number;
    /** @deprecated Use `density: { nticks: { min, max } }` instead */
    maxTicks?: number;
    /** If true, force each axis to include 0 in its range. Default: true */
    includeZero?: boolean;
}
export interface DualAxisAlignment {
    /** Aligned axis config for yaxis */
    yaxis: {
        range: [number, number];
        dtick: number;
    };
    /** Aligned axis config for yaxis2 */
    yaxis2: {
        range: [number, number];
        dtick: number;
    };
    /** Number of gridlines (shared) */
    tickCount: number;
}
/**
 * Compute aligned `dtick` + `range` for two y-axes so they share the same
 * number of gridlines. Both axes use "round number" tick intervals from the
 * 1-2-2.5-5 family.
 *
 * Returns `null` if no good alignment is found (caller should fall back to
 * Plotly defaults).
 *
 * Either backend draws the result. On the SVG backend, `yaxis2: { tickmode: 'sync', syncround: true }` does
 * much the same from the layout alone: `y` keeps its own ticks and only `y2`'s range stretches, refitted to the
 * plot's height on every layout.
 */
export declare function alignDualAxes(options: AlignDualAxesOptions): DualAxisAlignment | null;
