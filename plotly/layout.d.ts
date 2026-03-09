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
    /** Secondary Y-axis title (enables yaxis2 when set) */
    yAxis2Title?: string;
    /** Secondary Y-axis scale (default: 'linear') */
    yAxis2Type?: 'linear' | 'log';
    /** Secondary Y-axis side (default: 'right') */
    yAxis2Side?: 'left' | 'right';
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