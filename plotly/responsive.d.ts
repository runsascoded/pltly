/** Linear interpolation clamped to [minV, maxV] range */
export declare function lerp(width: number, minW: number, maxW: number, minV: number, maxV: number): number;
/** Abbreviated year ticks for narrow screens: 2024 → '24, at -45°.
 *  @deprecated `yearTicks` shows as many years as fit, unrotated. */
export declare function narrowYearTicks(years: number[]): {
    tickmode: 'array';
    tickvals: string[];
    ticktext: string[];
    tickangle: number;
};
type MarginObj = {
    t: number;
    r: number;
    b: number;
    l: number;
};
/** Width-adaptive margins; uses `narrow` overrides when `width` < `threshold` (default 600) */
export declare function responsiveMargins(width: number, defaults: MarginObj, narrow?: Partial<MarginObj>, threshold?: number): MarginObj;
export {};
