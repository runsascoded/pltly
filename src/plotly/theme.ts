import type { PlotTheme } from '../core/theme'

export { DARK_THEME, LIGHT_THEME, type PlotTheme } from '../core/theme'

export interface ThemedAxis {
  gridcolor: string
  linecolor: string
  zerolinecolor: string
}

/** `themedLayout`'s keys: a layout either backend takes. */
export interface ThemedLayout {
  paper_bgcolor: string
  plot_bgcolor: string
  font: { color: string }
  xaxis: ThemedAxis
  yaxis: ThemedAxis
}

/** Returns Plotly layout properties for the given theme.
 *  Uses transparent backgrounds by default — the host app's background shows through. */
export function themedLayout(theme: PlotTheme): ThemedLayout {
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
