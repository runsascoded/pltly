
const { ceil, floor, max } = Math

/** Px per character of the 11px legend font (Open Sans, mixed case). */
const LEGEND_CHAR_PX = 5.7
/** A horizontal legend item's symbol and padding, before its text (`itemwidth` 30 + 2 × item gap 5). */
const ITEM_PAD_PX = 40
const ITEM_GAP_PX = 5
const ROW_PX = 19
/** Around a legend's rows (2 × 5), and what plotly's automargin keeps below it (up to 12). */
const LEGEND_PAD_PX = 22

export interface LegendRowsOpts {
  /** Names' px widths in the legend's font; default 5.7px per character (11px Open Sans). */
  measure?: (name: string) => number
}

/** Rows plotly's horizontal legend takes for `names` across `width` px (the plot area's, for a centered legend):
 *  one if every item fits, else equal columns as wide as the widest item. */
export function legendRows(names: readonly string[], width: number, { measure = n => n.length * LEGEND_CHAR_PX }: LegendRowsOpts = {}): number {
  if (!names.length) return 0
  const widths = names.map(n => ITEM_PAD_PX + measure(n))
  const total = widths.reduce((a, b) => a + b, 0) + (names.length - 1) * ITEM_GAP_PX
  if (total < width) return 1
  const perRow = max(1, floor((width + ITEM_GAP_PX) / (max(...widths) + ITEM_GAP_PX)))
  return ceil(names.length / perRow)
}

export interface LegendBelowOpts extends LegendRowsOpts {
  /** The legend's items. */
  names: readonly string[]
  /** The plot area's px size (`usePlotAreaWidth`). */
  plotWidth: number
  plotHeight: number
  /** Px from the plot area to the legend, past the x tick labels. */
  below?: number
}

/**
 * A centered horizontal legend a fixed `below` px under the plot area, and the bottom margin that holds it.
 * With `layout.height = margin.t + plotHeight + marginB`, the plot area keeps its height however many rows
 * the legend takes. (plotly places legends by fractions of the plot's height, so a fixed `y` drifts away
 * from the tick labels as the plot grows.)
 */
/** `legendBelow`'s legend: a `layout.legend` either backend takes. */
export interface LegendBelowLegend {
  orientation: 'h'
  traceorder: 'normal'
  x: number
  xanchor: 'center'
  y: number
  yanchor: 'top'
  font: { size: number }
}

export function legendBelow({ names, plotWidth, plotHeight, below = 26, measure }: LegendBelowOpts): { legend: LegendBelowLegend, marginB: number } {
  const rows = legendRows(names, plotWidth, { measure })
  return {
    legend: {
      orientation: 'h',
      // left to right in trace order (plotly reverses a stacked-bar legend, to mirror the stack)
      traceorder: 'normal',
      x: 0.5, xanchor: 'center',
      y: -below / plotHeight, yanchor: 'top',
      font: { size: 11 },
    },
    marginB: below + (rows && rows * ROW_PX + LEGEND_PAD_PX),
  }
}
