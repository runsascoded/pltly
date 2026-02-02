/**
 * Build Plotly traces for aggregated data.
 *
 * Reference: ~/c/awair/www/src/components/AwairChart.tsx (lines 617-974)
 */

import { AggregatedPoint } from '../core/aggregate'
import { SmoothedPoint } from '../core/rolling'
import { splitAtGaps, detectGaps } from '../core/gaps'

export interface TraceConfig {
  /** Metric key */
  metric: string
  /** Display name */
  name: string
  /** Line color */
  color: string
  /** Show stddev bands */
  showStddev?: boolean
  /** Stddev band opacity (default: 0.3) */
  stddevOpacity?: number
}

export interface BuildTracesOptions {
  /** Aggregated data */
  data: AggregatedPoint[]
  /** Smoothed data (optional) */
  smoothed?: SmoothedPoint<AggregatedPoint>[] | null
  /** Trace configurations */
  traces: TraceConfig[]
  /** X-axis type */
  xAxisType?: 'date' | 'linear'
  /** Raw line opacity when smoothing enabled (default: 0.5) */
  rawOpacity?: number
  /** Raw line width (default: 1 when smoothed, 2 otherwise) */
  rawLineWidth?: number
  /** Smoothed line width (default: 3) */
  smoothedLineWidth?: number
}

export interface PlotlyTrace {
  x: (number | string | null)[]
  y: (number | null)[]
  type: 'scatter'
  mode: 'lines'
  name: string
  line?: { color: string; width: number; dash?: string }
  fill?: 'tonexty'
  fillcolor?: string
  showlegend?: boolean
  hovertemplate?: string
  legendgroup?: string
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
export function buildTraces(options: BuildTracesOptions): PlotlyTrace[] {
  const {
    data,
    smoothed,
    traces: traceConfigs,
    xAxisType = 'linear',
    rawOpacity = 0.5,
    rawLineWidth,
    smoothedLineWidth = 3,
  } = options

  const hasSmoothing = smoothed && smoothed.length > 0
  const defaultRawWidth = hasSmoothing ? 1 : 2
  const actualRawWidth = rawLineWidth ?? defaultRawWidth

  const result: PlotlyTrace[] = []

  for (const config of traceConfigs) {
    const { metric, name, color, showStddev = false, stddevOpacity = 0.3 } = config

    // Format x values based on axis type
    const formatX = (x: number) => xAxisType === 'date' ? new Date(x).toISOString() : x

    // Extract data for this metric
    const xs = data.map(d => formatX(d.x))
    const ys = data.map(d => d.metrics[metric]?.mean ?? null)
    const stddevs = data.map(d => d.metrics[metric]?.stddev ?? 0)

    // Stddev bands (if enabled)
    if (showStddev) {
      // Lower bound
      result.push({
        x: xs,
        y: ys.map((y, i) => y !== null ? y - stddevs[i] : null),
        type: 'scatter',
        mode: 'lines',
        name: `${name} -σ`,
        line: { color: 'transparent', width: 0 },
        showlegend: false,
        legendgroup: metric,
        hovertemplate: '%{y:.2f}<extra>-σ</extra>',
      })

      // Upper bound with fill
      const fillColor = color.startsWith('#')
        ? `rgba(${parseInt(color.slice(1, 3), 16)}, ${parseInt(color.slice(3, 5), 16)}, ${parseInt(color.slice(5, 7), 16)}, ${stddevOpacity})`
        : color

      result.push({
        x: xs,
        y: ys.map((y, i) => y !== null ? y + stddevs[i] : null),
        type: 'scatter',
        mode: 'lines',
        name: `${name} +σ`,
        line: { color: 'transparent', width: 0 },
        fill: 'tonexty',
        fillcolor: fillColor,
        showlegend: false,
        legendgroup: metric,
        hovertemplate: '%{y:.2f}<extra>+σ</extra>',
      })
    }

    // Raw/aggregated line
    result.push({
      x: xs,
      y: ys,
      type: 'scatter',
      mode: 'lines',
      name: hasSmoothing ? `${name} (raw)` : name,
      line: {
        color,
        width: actualRawWidth,
      },
      showlegend: !hasSmoothing,
      legendgroup: metric,
      hovertemplate: `%{y:.4f}<extra>${name}</extra>`,
    })

    // Smoothed line (if smoothing enabled)
    if (hasSmoothing && smoothed) {
      const smoothedXs = smoothed.map(d => formatX(d.original.x))
      const smoothedYs = smoothed.map(d => d.smoothed[metric]?.mean ?? null)

      result.push({
        x: smoothedXs,
        y: smoothedYs,
        type: 'scatter',
        mode: 'lines',
        name,
        line: {
          color,
          width: smoothedLineWidth,
        },
        showlegend: true,
        legendgroup: metric,
        hovertemplate: `%{y:.4f}<extra>${name} (smoothed)</extra>`,
      })
    }
  }

  return result
}
