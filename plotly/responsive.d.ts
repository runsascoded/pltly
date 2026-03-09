import type { Layout, Margin } from 'plotly.js';
/** Linear interpolation clamped to [minV, maxV] range */
export declare function lerp(width: number, minW: number, maxW: number, minV: number, maxV: number): number;
/** Abbreviated year ticks for narrow screens: 2024 → '24, at -45° */
export declare function narrowYearTicks(years: number[]): Partial<Layout['xaxis']>;
type MarginKeys = 't' | 'r' | 'b' | 'l';
type MarginObj = Pick<Margin, MarginKeys>;
/** Width-adaptive margins; uses `narrow` overrides when `width` < `threshold` (default 600) */
export declare function responsiveMargins(width: number, defaults: MarginObj, narrow?: Partial<MarginObj>, threshold?: number): MarginObj;
export {};
//# sourceMappingURL=responsive.d.ts.map