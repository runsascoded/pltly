/**
 * Build Plotly traces for aggregated data.
 *
 * Reference: ~/c/awair/www/src/components/AwairChart.tsx (lines 617-974)
 */
import { AggregatedPoint } from '../core/aggregate.js';
import { SmoothedPoint } from '../core/rolling.js';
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
    /** Y-axis assignment (default: 'y') */
    yaxis?: 'y' | 'y2';
    /** Bold header line in unified hover tooltip before this metric's traces */
    hoverHeader?: string;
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
/** A trace `buildTraces` builds: a line, or one edge of a stddev band (the upper one fills down to the lower,
 *  `fill: 'tonexty'`). */
export interface PlotlyTrace {
    type: 'scatter';
    mode: 'lines';
    x: (number | string)[];
    y: (number | null)[];
    name?: string;
    showlegend?: boolean;
    legendgroup?: string;
    hovertemplate?: string;
    hoverinfo?: 'skip';
    line: {
        color: string;
        width: number;
    };
    fill?: 'tonexty';
    fillcolor?: string;
    yaxis?: 'y2';
}
/**
 * Build Plotly traces for aggregated data.
 *
 * For each metric, returns traces in order:
 * 0. Header trace (invisible, for unified hover section label — if hoverHeader set)
 * 1. Stddev lower bound (hidden, for fill reference) — gap-split into segments
 * 2. Stddev upper bound (with fill to lower) — gap-split into segments
 * 3. Raw/aggregated line (thin when smoothing, normal otherwise)
 * 4. Smoothed line (thick, only when smoothing enabled)
 */
export declare function buildTraces(options: BuildTracesOptions): PlotlyTrace[];
