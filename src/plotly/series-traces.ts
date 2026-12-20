import type { Annotations, LayoutAxis, PlotData } from 'plotly.js'
import { fmtNum, fmtPct } from '../core/fmt'
import type { LabelMode, PctOf, PlotMode, ValueMode } from '../core/plot-modes'

const { max } = Math

/** Value labels' font px, and the smallest plotly may shrink inside labels to before hiding them. */
const LABEL_FONT = 11
const LABEL_MIN_FONT = 8
/** Px per character of a label at `LABEL_FONT`, and between a label and its bar. */
const LABEL_CHAR_PX = 6.6
const LABEL_PAD_PX = 4

/** One series over a plot's x values; `null` where it has no value. */
export interface PlotSeries {
  name: string
  color: string
  values: (number | null)[]
}

export interface SeriesTracesOpts {
  mode: PlotMode
  value: ValueMode
  pctOf?: PctOf
  /** After the count in hover labels, e.g. " vehicles". */
  unit?: string
  /** Bars' value labels (see `labelModes`). Those above bars need `plotWidth` and `plotHeight`. */
  labels?: LabelMode
  /** The plot area's px size, to place labels: across their bar where they fit, else rotated, else none, with
   *  room over the tallest bar for those above. */
  plotWidth?: number
  plotHeight?: number
  /** The layout's `bargap`, if it sets one (plotly's default: 0.2). */
  bargap?: number
}

export interface SeriesTraces {
  traces: Partial<PlotData>[]
  barmode: 'stack' | 'group'
  /** Tick format, and range where labels need room. */
  yaxis: Partial<LayoutAxis>
  /** `layout.uniformtext` (missing from `@types/plotly.js`), for labels inside bars. */
  uniformtext?: { mode: 'hide', minsize: number }
  /** Stacks' totals. */
  annotations?: Partial<Annotations>[]
}

/** Each value as a fraction of its base (`pctOf`). `null` stays `null`; a zero base gives 0. */
export function seriesFractions(series: readonly PlotSeries[], pctOf: PctOf): (number | null)[][] {
  const over = (v: number | null, base: number) => v === null ? null : base > 0 ? v / base : 0
  if (pctOf === 'peak') {
    return series.map(({ values }) => {
      const peak = max(...values.map(v => v ?? 0))
      return values.map(v => over(v, peak))
    })
  }
  const totals = (series[0]?.values ?? []).map((_, i) => series.reduce((sum, { values }) => sum + (values[i] ?? 0), 0))
  return series.map(({ values }) => values.map((v, i) => over(v, totals[i])))
}

/** How labels fit over bars `barPx` wide: across, rotated (when one line's height fits), or not at all; and the
 *  px they stand above their bars. */
function labelFit(texts: string[], barPx: number): { angle: 0 | -90, abovePx: number } | null {
  const widest = max(0, ...texts.map(t => t.length)) * LABEL_CHAR_PX
  if (widest <= barPx) return { angle: 0, abovePx: LABEL_FONT + 2 * LABEL_PAD_PX }
  if (LABEL_FONT + 2 <= barPx) return { angle: -90, abovePx: widest + 2 * LABEL_PAD_PX }
  return null
}

/**
 * Traces for `series` over `x`, as stacked / grouped bars or lines, showing counts or %; hover labels show
 * both. Spread the rest into the layout: `barmode`, the y axis's format and range, and, for value labels,
 * `uniformtext` and `annotations`.
 */
export function seriesTraces(x: (number | string)[], series: readonly PlotSeries[], {
  mode, value, pctOf = 'total', unit = '', labels = 'off', plotWidth, plotHeight, bargap = 0.2,
}: SeriesTracesOpts): SeriesTraces {
  const fracs = seriesFractions(series, pctOf)
  const pct = value === 'pct'
  const pctText = pctOf === 'peak' ? ' of peak' : ''
  const ys = series.map(({ values }, k) => pct ? fracs[k] : values)
  const fmt = pct ? fmtPct : fmtNum
  const texts = ys.map(vs => vs.map(v => v === null ? '' : fmt(v)))
  const slotPx = plotWidth ? plotWidth / max(x.length, 1) * (1 - bargap) : 0
  const barPx = mode === 'group' ? slotPx / max(series.length, 1) : slotPx
  const totals = x.map((_, i) => ys.reduce((sum, vs) => sum + (vs[i] ?? 0), 0))
  // labels above bars: each bar's (grouped), or each stack's total; their fit sets the room over the tallest
  const outside = mode !== 'lines' && labels === 'out' && plotWidth && plotHeight
    ? mode === 'group'
      ? { fit: labelFit(texts.flat(), barPx), top: max(0, ...ys.flat().map(v => v ?? 0)) }
      : { fit: labelFit(totals.map(fmt), slotPx), top: max(0, ...totals) }
    : null
  // labels inside: across stacked segments (short and wide); across grouped bars if they fit, else along them
  const inside = mode !== 'lines' && labels === 'in'
    ? { angle: mode === 'group' ? labelFit(texts.flat(), barPx)?.angle ?? 0 : 0 }
    : null
  const traces = series.map(({ name, color, values }, k) => {
    const common = {
      name,
      x,
      y: ys[k],
      customdata: values.map((v, i) => [v, fracs[k][i]]),
      hovertemplate: pct
        ? `%{customdata[1]:.1%}${pctText} (%{customdata[0]:,.0f}${unit})<extra>${name}</extra>`
        : `%{customdata[0]:,.0f}${unit} (%{customdata[1]:.1%}${pctText})<extra>${name}</extra>`,
    }
    const text = { text: texts[k], texttemplate: '%{text}', textfont: { size: LABEL_FONT } }
    return (mode === 'lines'
      // lines bridge a missing value instead of breaking
      ? { ...common, type: 'scatter', mode: 'lines+markers', connectgaps: true, line: { color, width: 2 }, marker: { color, size: 5 } }
      : {
        ...common,
        type: 'bar',
        marker: { color },
        ...inside
          ? { ...text, textposition: 'inside', insidetextanchor: 'middle', textangle: inside.angle }
          : outside?.fit && mode === 'group'
            ? { ...text, textposition: 'outside', textangle: outside.fit.angle, cliponaxis: false }
            : { textposition: 'none' },
      }) as Partial<PlotData>
  })
  const { fit } = outside ?? {}
  const annotations = fit && mode === 'stack'
    ? x.map((xi, i): Partial<Annotations> => ({
      x: xi, y: totals[i], text: fmt(totals[i]), showarrow: false, yanchor: 'bottom', yshift: LABEL_PAD_PX,
      // (a number in plotly, a string in its types)
      textangle: fit.angle as unknown as string, font: { size: LABEL_FONT },
    }))
    : undefined
  // plotly's autorange leaves no room for labels above bars
  const range = fit && plotHeight && outside!.top > 0
    ? [0, outside!.top * plotHeight / max(plotHeight - fit.abovePx, plotHeight / 2) * 1.02]
    : pct && mode === 'stack' && pctOf === 'total' ? [0, 1] : undefined
  return {
    traces,
    barmode: mode === 'group' ? 'group' : 'stack',
    yaxis: { tickformat: pct ? '.0%' : '~s', rangemode: 'tozero', ...range && { range } },
    ...inside && { uniformtext: { mode: 'hide' as const, minsize: LABEL_MIN_FONT } },
    ...annotations && { annotations },
  }
}
