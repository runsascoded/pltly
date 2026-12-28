/**
 * `withMeans`: a by-month plot's figure (a trace per year, its points the months) with its means, for a `MeanMode`
 * (`pltly/core`): as grouped bars, `layout.groupmeans` draws them (SVG backend); as a line per year, a dotted line
 * through them. Each year's hover row gets its trailing mean, on either backend.
 */
import { format as d3Format } from 'd3-format'
import { meanLabel, meanLine, meanWindow, seriesMeans, type MeanMode, type SeriesValues } from '../core/means'
import { LIGHT_THEME, type PlotTheme } from '../core/theme'

/** An x value both backends take. */
type XValue = string | number | Date | null

/** A year's trace, as `withMeans` reads it: its points' months (`x`) and values (`y`; other than numbers, missing). */
export interface MeansTrace {
  x?: readonly unknown[]
  y?: readonly unknown[]
  hovertemplate?: string | readonly string[]
}

type Dash = 'solid' | 'dot' | 'dash' | 'longdash' | 'dashdot' | 'longdashdot'

export interface WithMeansOpts {
  mode: MeanMode
  /** How the years are drawn: grouped bars (`layout.groupmeans` draws the means; SVG backend), or a line each (a
   *  dotted line through the means, either backend). */
  plot: 'group' | 'lines'
  /** The years before the first trace, oldest first, as values at its months: a trailing window counts them, so a
   *  range that starts later doesn't shorten the means. Grouped bars draw the last `n - 1` as hidden traces
   *  (`legendonly`, no legend item, named `prior 1` for the year before the first, …); a line's latest-`n` means reach
   *  further back where the last years have no value yet. */
  prior?: SeriesValues
  /** The means' number format in hover text (d3-format). Default `',.1f'` */
  format?: string
  /** What a trace is, in labels (`'5-yr avg'`). Default `'yr'` */
  unit?: string
  /** Bars: `layout.groupmeans`' lines (default: the plot's text and paper colors). Lines: the mean line's (default:
   *  `theme.font`, width 3, dotted). */
  line?: { color?: string, width?: number, dash?: Dash, opacity?: number }
  /** Bars: the wider line under each mean (`layout.groupmeans.underlay`). */
  underlay?: { color?: string, width?: number, opacity?: number }
  /** Lines: the mean line's default color is its text color (`useTheme().theme`). Default `LIGHT_THEME` */
  theme?: PlotTheme
  /** Lines: a legend item for the mean line. Default `false` (the hover box names it) */
  showlegend?: boolean
}

/** A hidden year before the first shown, for trailing windows. */
export interface MeanPriorTrace {
  type: 'bar'
  name: string
  x: XValue[]
  y: (number | null)[]
  visible: 'legendonly'
  showlegend: false
}

/** The dotted line through the means (a line per year). */
export interface MeanLineTrace {
  type: 'scatter'
  mode: 'lines'
  name: string
  x: XValue[]
  y: (number | null)[]
  line: { color: string, width: number, dash: Dash }
  opacity?: number
  showlegend: boolean
  hovertemplate: string
}

/** pltly's `layout.groupmeans` (SVG backend; plotly ignores it), as `withMeans` sets it. */
export interface MeansLayout {
  groupmeans?: {
    visible?: boolean
    window?: number
    hovertemplate?: string
    line?: { color?: string, width?: number, dash?: Dash, opacity?: number }
    underlay?: { color?: string, width?: number, opacity?: number }
  }
}

export interface MeansFigure<T> {
  /** The years' traces (each row's hover with its trailing mean, for a window), after any hidden prior years (bars),
   *  and before the mean line (lines) */
  data: (T | MeanPriorTrace | MeanLineTrace)[]
  /** For `{ ...layout, ...means.layout }` */
  layout: MeansLayout
}

/** `text` in a hover template, before its `<extra>` (the row's name), if any */
function beforeExtra(template: string, text: string): string {
  const k = template.search(/<extra>/i)
  return k < 0 ? template + text : template.slice(0, k) + text + template.slice(k)
}

/**
 * A by-month plot's figure with its means, for `mode`:
 * - **Grouped bars:** `'all'` sets `layout.groupmeans`, each month's mean in the hover box's title (`'avg 12.3'`); a
 *   window, `groupmeans.window`, with the `n - 1` prior years as hidden traces; `'off'`, `groupmeans.visible: false`.
 * - **Lines:** a dotted line through each month's mean (`'all'`), or the latest `n` years' there (a window: `meanLine`),
 *   named by `meanLabel` (`'5-yr avg'`); none for `'off'`.
 * - **Hover:** with a window, each year's row gets its trailing mean (`' (5-yr avg 12.3)'`, before its `<extra>`)
 *   where it has one, as per-point `hovertemplate`s (its own, else `'%{y}'`).
 */
export function withMeans<T extends MeansTrace>(traces: readonly T[], opts: WithMeansOpts): MeansFigure<T> {
  const { mode, plot, prior = [], format = ',.1f', unit = 'yr', line, underlay, theme = LIGHT_THEME, showlegend = false } = opts
  const window = meanWindow(mode)
  const label = meanLabel(mode, unit)
  const fmt = d3Format(format)
  const values = traces.map(t => (t.y ?? []).map(v => typeof v === 'number' ? v : null))
  const before = window === undefined ? [] : prior.slice(Math.max(0, prior.length - (window - 1)))
  const lines = { ...line && { line }, ...underlay && { underlay } }

  let data: (T | MeanPriorTrace | MeanLineTrace)[] = [...traces]
  if (window !== undefined) {
    const means = seriesMeans(values, mode, prior)
    data = traces.map((t, k) => {
      const own = t.hovertemplate
      const templates = (t.y ?? []).map((_, i) => {
        const base = (Array.isArray(own) ? own[i] : own as string | undefined) ?? '%{y}'
        const m = means[k][i]
        return m === null ? base : beforeExtra(base, ` (${label} ${fmt(m)})`)
      })
      return { ...t, hovertemplate: templates }
    })
  }

  const x = traces.reduce<readonly unknown[]>((xs, t) => (t.x?.length ?? 0) > xs.length ? t.x! : xs, []) as readonly XValue[]
  if (plot === 'group') {
    if (mode === 'off') return { data, layout: { groupmeans: { visible: false } } }
    if (window === undefined) return { data, layout: { groupmeans: { ...lines, hovertemplate: `${label} %{groupmean:${format}}` } } }
    const hidden = before.map((y, k): MeanPriorTrace => ({
      type: 'bar', name: `prior ${before.length - k}`, x: [...x], y: y.map(v => v ?? null), visible: 'legendonly', showlegend: false,
    }))
    return { data: [...hidden, ...data], layout: { groupmeans: { ...lines, window } } }
  }

  if (mode === 'off') return { data, layout: {} }
  const mean: MeanLineTrace = {
    type: 'scatter',
    mode: 'lines',
    name: label,
    x: [...x],
    y: meanLine(values, mode, prior),
    line: { color: line?.color ?? theme.font, width: line?.width ?? 3, dash: line?.dash ?? 'dot' },
    ...line?.opacity !== undefined && { opacity: line.opacity },
    showlegend,
    hovertemplate: `%{y:${format}}<extra>${label}</extra>`,
  }
  return { data: [...data, mean], layout: {} }
}
