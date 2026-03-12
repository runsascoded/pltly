export interface AlignDualAxesOptions {
    /** Data range for left (y) axis: [min, max] */
    range1: [number, number];
    /** Data range for right (y2) axis: [min, max] */
    range2: [number, number];
    /** Min number of gridlines. Default: 4 */
    minTicks?: number;
    /** Max number of gridlines. Default: 8 */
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
 */
export declare function alignDualAxes(options: AlignDualAxesOptions): DualAxisAlignment | null;
//# sourceMappingURL=dual-axis.d.ts.map