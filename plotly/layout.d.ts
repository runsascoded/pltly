/**
 * Plotly layout helpers.
 *
 * Reference: ~/c/awair/www/src/components/AwairChart.tsx
 */
import type { Layout } from 'plotly.js';
export interface ResponsiveTicksOptions {
    /** Container width */
    width: number;
    /** X-axis range [min, max] */
    range: [number, number];
    /** X-axis type */
    type: 'date' | 'linear';
    /** Target pixels per tick (default: 80) */
    pxPerTick?: number;
}
/**
 * Generate responsive tick configuration for Plotly layout.
 */
export declare function getResponsiveTicks(options: ResponsiveTicksOptions): {
    dtick: number | string;
    tickformat?: string;
};
export interface CreateLayoutOptions {
    title?: string;
    xAxisType?: 'date' | 'linear';
    xAxisTitle?: string;
    yAxisTitle?: string;
    yAxisType?: 'linear' | 'log';
    showLegend?: boolean;
    theme?: 'light' | 'dark';
    margin?: {
        t?: number;
        r?: number;
        b?: number;
        l?: number;
    };
}
/**
 * Create layout with sensible defaults for aggregated data.
 */
export declare function createLayout(options?: CreateLayoutOptions): Partial<Layout>;
//# sourceMappingURL=layout.d.ts.map