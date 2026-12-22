import type { Layout } from 'plotly.js'
import type { PlotTheme } from '../core/theme'

export { DARK_THEME, LIGHT_THEME, type PlotTheme } from '../core/theme'

/** Returns Plotly layout properties for the given theme.
 *  Uses transparent backgrounds by default — the host app's background shows through. */
export function themedLayout(theme: PlotTheme): Partial<Layout> {
  return {
    paper_bgcolor: 'transparent',
    plot_bgcolor: 'transparent',
    font: { color: theme.font },
    xaxis: {
      gridcolor: theme.grid,
      linecolor: theme.grid,
      zerolinecolor: theme.grid,
    },
    yaxis: {
      gridcolor: theme.grid,
      linecolor: theme.grid,
      zerolinecolor: theme.grid,
    },
  }
}
