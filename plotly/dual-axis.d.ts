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
export declare function alignDualAxes(options: AlignDualAxesOptions): DualAxisAlignment | null;
//# sourceMappingURL=dual-axis.d.ts.map