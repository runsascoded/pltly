/**
 * `figureOf`: what a `<SvgPlot>` last drew, as plotly keeps `gd.data` / `gd.layout` on its div, so an app can export
 * the plot as shown (`toImage`, in `pltly/svg/static`).
 */
import type { LegendItemRenderer } from './LegendLayer.js';
import type { SvgModule } from './modules.js';
import type { Layout, Trace } from './schema.js';
import { type ThemeColors } from './scene.js';
export interface Figure {
    /** The traces drawn: `data`, then any `linkedTraces`; without legend fades. */
    data: readonly Trace[];
    /** The layout drawn: with any pan's ranges, and the plot's `width` / `height`. */
    layout: Layout;
    /** The plot's CSS colors (`THEME_VARS`) for what the layout leaves unset, as `figureOf` read them. */
    themeColors: ThemeColors;
    /** The plot's custom legend items (`<SvgPlot legendItem>`), if any. */
    legendItem?: LegendItemRenderer;
    /** The modules the plot was given (`<SvgPlot modules>`). */
    modules?: readonly SvgModule[];
}
/** The class of `<SvgPlot>`'s outer `<div>`. */
export declare const SVG_PLOT_CLASS = "pltly-svg-plot";
/** `<SvgPlot>` records what it draws. */
export declare function recordFigure(root: Element, figure: Omit<Figure, 'themeColors'>): void;
/** The figure of the `<SvgPlot>` that `el` is in, or else the first one inside it (e.g. a chart's container). */
export declare function figureOf(el: Element | null | undefined): Figure | undefined;
