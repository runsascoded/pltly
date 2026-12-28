import { opacity } from '../core/color'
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

/** The layout keys `themedHoverLabel` reads. */
interface HoverBackground {
  hovermode?: unknown
  hoverlabel?: { bgcolor?: string }
  paper_bgcolor?: string
  legend?: { bgcolor?: string }
}

/**
 * A layout's unified hover box on the theme's background, where it would otherwise be white: plotly draws the box on
 * `hoverlabel.bgcolor`, else the legend's background over the paper's over white, so on `themedLayout`'s transparent
 * paper it's white, under the dark theme's light text. A layout with its own `hoverlabel.bgcolor`, an opaque paper
 * or legend, or no unified hover keeps its box. Both backends' `<Plot>` apply it after the app's layout.
 */
export function themedHoverLabel<L>(layout: L, theme: PlotTheme): L {
  const { hovermode, hoverlabel, paper_bgcolor, legend } = layout as HoverBackground
  if (hovermode !== 'x unified' && hovermode !== 'y unified') return layout
  if (hoverlabel?.bgcolor || paper_bgcolor === undefined || opacity(paper_bgcolor) > 0 || opacity(legend?.bgcolor) > 0) return layout
  return { ...layout, hoverlabel: { ...hoverlabel, bgcolor: theme.bg } }
}
