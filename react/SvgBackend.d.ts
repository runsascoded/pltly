import type { PlotBaseProps } from './plot-props.js';
import type { UseTraceHighlightReturn } from './useTraceHighlight.js';
import type { DoubleClick } from '../svg/pan.js';
import { type SvgPlotProps } from '../svg/SvgPlot.js';
import { type Layout as SvgLayout, type Trace as SvgTrace } from '../svg/schema.js';
/** `<Plot>` props with no SVG-backend implementation yet (any value throws). */
export declare const SVG_UNSUPPORTED_PROPS: readonly ["brush", "onBrushChange", "onDoubleClick", "onLegendClick", "onLegendDoubleClick", "onInitialized", "onUpdate", "onAfterPlot"];
/** The `config` the SVG backend accepts: plotly's keys it ignores (no modebar, always responsive, no scroll zoom),
 *  `doubleClick`, and `touchDrag` (pltly's). */
export interface SvgConfig {
    /** On the plot area, after a pan or zoom: see `DoubleClick`. */
    doubleClick?: DoubleClick;
    /** Not plotly's: touch drags pan / zoom (per `dragmode`), and so don't scroll the page. Default `false`: a swipe
     *  over the plot always scrolls the page; only the mouse (and pen) zoom. */
    touchDrag?: boolean;
    displayModeBar?: boolean | 'hover';
    displaylogo?: boolean;
    responsive?: boolean;
    showTips?: boolean;
    doubleClickDelay?: number;
    deferAutoMargin?: boolean;
    scrollZoom?: false;
}
/** `<SvgBackend>`'s props: `<Plot>`'s, with the SVG schema's `data` / `layout` (`pltly/svg`'s `Trace` / `Layout`) in
 *  place of plotly's, and without the props in `SVG_UNSUPPORTED_PROPS`. */
export interface SvgBackendProps extends PlotBaseProps {
    data: SvgTrace[];
    layout?: SvgLayout;
    config?: SvgConfig;
    /** Only `0` (or `'auto'`, the same here): the SVG backend doesn't pre-reserve bold legend text's width. */
    legendLetterSpacing?: 0 | 'auto';
    /** Secondary traces that follow the active legend item (e.g. rolling averages, trendlines): called with the
     *  active trace (or null) and the data; the returned traces are drawn after the faded ones. */
    linkedTraces?: SvgPlotProps['linkedTraces'];
    /** Custom legend items (`size` + `render`), in place of plotly's symbol and text; see `<SvgPlot legendItem>`. */
    legendItem?: SvgPlotProps['legendItem'];
    /** Called after a pan, with plotly's `plotly_relayout` update (`'xaxis.range[0]'`, …). */
    onRelayout?: SvgPlotProps['onRelayout'];
    /** A custom legend's state (`useTraceHighlight`), as on `<Plot>`: the plot's own legend no longer hovers, pins or
     *  solos, the traces take `highlight.fadeTraces`' styles, and `fadeInactiveAxis` and `linkedTraces` follow
     *  `highlight.activeTrace`. */
    highlight?: UseTraceHighlightReturn;
}
/** What `checkSvgProps` reads: `SvgBackendProps`, or `<Plot>`'s props on their way to it. */
export type SvgCheckedProps = Partial<Record<(typeof SVG_UNSUPPORTED_PROPS)[number], unknown>> & {
    config?: object;
    legendLetterSpacing?: number | 'auto';
};
/** Throw `UnsupportedFeatureError` for props the SVG backend can't honor. */
export declare function checkSvgProps(props: SvgCheckedProps, provider?: {
    legendLetterSpacing?: number | 'auto';
}): void;
export declare function SvgBackend(props: SvgBackendProps): import("react/jsx-runtime").JSX.Element;
