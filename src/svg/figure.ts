/**
 * `figureOf`: what a `<SvgPlot>` last drew, as plotly keeps `gd.data` / `gd.layout` on its div, so an app can export
 * the plot as shown (`toImage`, in `pltly/svg/static`).
 */
import type { LegendItemRenderer } from './LegendLayer'
import type { SvgModule } from './modules'
import type { Layout, Trace } from './schema'
import { THEME_VARS, type ThemeColors } from './scene'

export interface Figure {
  /** The traces drawn: `data`, then any `linkedTraces`; without legend fades. */
  data: readonly Trace[]
  /** The layout drawn: with any pan's ranges, and the plot's `width` / `height`. */
  layout: Layout
  /** The plot's CSS colors (`THEME_VARS`) for what the layout leaves unset, as `figureOf` read them. */
  themeColors: ThemeColors
  /** The plot's custom legend items (`<SvgPlot legendItem>`), if any. */
  legendItem?: LegendItemRenderer
  /** The modules the plot was given (`<SvgPlot modules>`). */
  modules?: readonly SvgModule[]
}

/** The class of `<SvgPlot>`'s outer `<div>`. */
export const SVG_PLOT_CLASS = 'pltly-svg-plot'

const figures = new WeakMap<Element, Omit<Figure, 'themeColors'>>()

/** `<SvgPlot>` records what it draws. */
export function recordFigure(root: Element, figure: Omit<Figure, 'themeColors'>): void {
  figures.set(root, figure)
}

/** The figure of the `<SvgPlot>` that `el` is in, or else the first one inside it (e.g. a chart's container). */
export function figureOf(el: Element | null | undefined): Figure | undefined {
  const root = el?.closest(`.${SVG_PLOT_CLASS}`) ?? el?.querySelector(`.${SVG_PLOT_CLASS}`)
  const figure = root && figures.get(root)
  if (!figure) return undefined
  const css = getComputedStyle(root)
  const themeColors: ThemeColors = {}
  for (const [name, cssVar] of Object.entries(THEME_VARS) as [keyof ThemeColors, string][]) {
    const color = css.getPropertyValue(cssVar).trim()
    if (color) themeColors[name] = color
  }
  return { ...figure, themeColors }
}
