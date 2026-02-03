/**
 * Build Plotly traces for aggregated data.
 *
 * Reference: ~/c/awair/www/src/components/AwairChart.tsx (lines 617-974)
 */
import { AggregatedPoint } from '../core/aggregate';
import { SmoothedPoint } from '../core/rolling';
export interface TraceConfig {
    /** Metric key */
    metric: string;
    /** Display name */
    name: string;
    /** Line color */
    color: string;
    /** Show stddev bands */
    showStddev?: boolean;
    /** Stddev band opacity (default: 0.3) */
    stddevOpacity?: number;
}
export interface BuildTracesOptions {
    /** Aggregated data */
    data: AggregatedPoint[];
    /** Smoothed data (optional) */
    smoothed?: SmoothedPoint<AggregatedPoint>[] | null;
    /** Trace configurations */
    traces: TraceConfig[];
    /** X-axis type */
    xAxisType?: 'date' | 'linear';
    /** Raw line opacity when smoothing enabled (default: 0.5) */
    rawOpacity?: number;
    /** Raw line width (default: 1 when smoothed, 2 otherwise) */
    rawLineWidth?: number;
    /** Smoothed line width (default: 3) */
    smoothedLineWidth?: number;
}
export interface PlotlyTrace {
    x: (number | string | null)[];
    y: (number | null)[];
    type: 'scatter';
    mode: 'lines';
    name: string;
    line?: {
        color: string;
        width: number;
        dash?: string;
    };
    fill?: 'tonexty';
    fillcolor?: string;
    showlegend?: boolean;
    hovertemplate?: string;
    legendgroup?: string;
}
/**
 * Build Plotly traces for aggregated data.
 *
 * For each metric, returns traces in order:
 * 1. Stddev lower bound (hidden, for fill reference)
 * 2. Stddev upper bound (with fill to lower)
 * 3. Raw/aggregated line (thin when smoothing, normal otherwise)
 * 4. Smoothed line (thick, only when smoothing enabled)
 */
export declare function buildTraces(options: BuildTracesOptions): PlotlyTrace[];
//# sourceMappingURL=traces.d.ts.map