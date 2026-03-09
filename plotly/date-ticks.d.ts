/**
 * Smart date tick generation with optional two-line formatting.
 * Produces explicit tickvals/ticktext arrays for Plotly's `tickmode: 'array'`.
 */
export interface GenerateDateTicksOptions {
    /** Date range as [start, end] timestamps (ms) or Date objects */
    range: [number | Date, number | Date];
    /** Container width in pixels */
    containerWidth: number;
    /** Target pixels per tick (default: 80) */
    pxPerTick?: number;
    /** Two-line format: "Hour\nM/D" on date boundaries (default: true) */
    multiLine?: boolean;
}
export interface DateTicksResult {
    tickvals: string[];
    ticktext: string[];
}
/**
 * Generate smart date ticks with optional two-line formatting.
 * On date boundaries (midnight or first tick of a new day), shows "Hour\nM/D".
 */
export declare function generateDateTicks(options: GenerateDateTicksOptions): DateTicksResult;
//# sourceMappingURL=date-ticks.d.ts.map