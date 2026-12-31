import React from 'react';
import type { ComponentType } from 'react';
import type { Data, Layout, Config, PlotRelayoutEvent } from 'plotly.js';
import { mergePlotLayouts } from './mergePlotLayouts.js';
import type { UsePlotlyBrushOptions, BrushSelection } from './usePlotlyBrush.js';
import type { UseTraceHighlightReturn } from './useTraceHighlight.js';
import type { PlotBaseProps } from './plot-props.js';
import type { SvgBackendProps } from './SvgBackend.js';
import { type StyleFn, type StyleOverride } from '../interaction/fade.js';
/** A `<Plot>` renderer other than plotly: gets all of `<Plot>`'s props. `SvgBackend` declares its own (plotly-free)
 *  props, and checks at render that `<Plot>`'s fit them. */
export type PlotBackend = ComponentType<PlotProps> | ComponentType<SvgBackendProps>;
export interface PlotProps extends PlotBaseProps {
    /** Renderer: `'plotly'` (default), or a component taking these props, e.g. `SvgBackend` from
     *  `pltly/react/svg` (`pltly/svg`'s `<SvgPlot>`, experimental; see specs/svg-backend.md), which throws
     *  `UnsupportedFeatureError` naming any prop it doesn't support yet. Passed in rather than named, so
     *  apps that only use plotly don't bundle the SVG backend. */
    backend?: 'plotly' | PlotBackend;
    data: Data[];
    layout?: Partial<Layout>;
    config?: Partial<Config>;
    /** Pre-loaded Plotly instance, or async loader function.
     *  Precedence: this prop > PlotlyProvider > window.Plotly > import('plotly.js') */
    plotly?: typeof import('plotly.js') | (() => Promise<typeof import('plotly.js')>);
    /** External trace highlight state (for custom legends). When provided, disables
        internal legend hover/solo and uses this instead. */
    highlight?: UseTraceHighlightReturn;
    /** Loading fallback shown before first render */
    fallback?: React.ReactNode;
    onInitialized?: () => void;
    onUpdate?: () => void;
    onLegendClick?: (data: unknown) => boolean;
    onLegendDoubleClick?: () => boolean;
    /** Called on pan/zoom (Plotly `plotly_relayout` event) */
    onRelayout?: (event: PlotRelayoutEvent) => void;
    /** Called on double-click (Plotly `plotly_doubleclick` event) */
    onDoubleClick?: () => void;
    /** Called after every Plotly render completes (Plotly `plotly_afterplot` event) */
    onAfterPlot?: () => void;
    /** Enable brush selection. Pass options object or `true` for defaults. */
    brush?: boolean | UsePlotlyBrushOptions;
    /** Called when brush selection changes */
    onBrushChange?: (selection: BrushSelection | null) => void;
    /** Defer margin calculation to rAF after initial render (fork-only, faster first paint).
     *  Overrides PlotlyProvider default. Upstream plotly.js ignores this. */
    deferAutoMargin?: boolean;
    /** Letter-spacing (px) applied to non-bold legend items to pre-reserve width,
     *  preventing layout shift when bold is applied. 'auto' derives from boldWeight.
     *  Set 0 to disable. Default: 'auto'. Overrides PlotlyProvider default. */
    legendLetterSpacing?: number | 'auto';
    /** Secondary traces that follow the active legend item (e.g. rolling averages,
     *  trendlines). Called with the active trace object (or null) and the original
     *  data array. Returned traces are appended after solo/fade and updated via
     *  `Plotly.restyle` (not full re-plot) to avoid hover-reset loops. */
    linkedTraces?: (activeTrace: Data | null, allData: Data[]) => Data[];
    /** SVG backend only (plotly draws everything): what the figure needs beyond scatter and bar traces, from
     *  `pltly/svg/modules`. See `SvgBackendProps.modules`. */
    modules?: SvgBackendProps['modules'];
    /** SVG backend only: how the pinned trace's legend item shows it's pinned, beyond the bold (`'box'`, the default,
     *  or `'none'`). See `SvgBackendProps.legendPinStyle`. */
    legendPinStyle?: SvgBackendProps['legendPinStyle'];
    /** SVG backend only: a heatmap's colorbar hovered (`colorbar.highlight`), at a value, and how many cells match; `null`
     *  when it ends. See `SvgBackendProps.onColorbarHover`. */
    onColorbarHover?: SvgBackendProps['onColorbarHover'];
    /** SVG backend only: the colorbar highlight marker's text. See `SvgBackendProps.colorbarLabel`. */
    colorbarLabel?: SvgBackendProps['colorbarLabel'];
}
export type { StyleOverride, StyleFn };
export { mergePlotLayouts };
/**
 * `<Plot>`: dispatches on `backend` (split here so neither backend's hooks are conditional).
 */
export declare function Plot(props: PlotProps): import("react/jsx-runtime").JSX.Element;
/**
 * Plotly `<Plot>` component that wires together:
 * - Mobile scroll fix (`dragmode: false` + `fixedrange`)
 * - Touch/selection prevention CSS
 * - Dark/light theme detection (transparent bg by default)
 * - Legend hover highlight (with `fadeColor`)
 * - Click-to-solo traces
 * - Hover dismiss on outside click
 * - Container width detection
 * - Calls `Plotly.react()` directly (no react-plotly.js dependency)
 *
 * All features can be individually disabled.
 */
export declare function PlotlyPlot({ backend: _backend, strict: _strict, data: dataIn, layout: userLayout, config: userConfig, style, datatable, plotly: plotlyProp, disableMobileFix, disableTheme, fitTicks, disableLegendHover, disableSoloTrace, disableHoverDismiss, unifiedHoverY, disableSoloDismiss, highlight, traceNames: userTraceNames, fallback, onInitialized: userOnInit, onUpdate: userOnUpdate, onLegendClick: userOnLegendClick, onLegendDoubleClick: userOnLegendDoubleClick, onHover: userOnHover, onUnhover: userOnUnhover, onClick: userOnClick, onRelayout, onDoubleClick, onAfterPlot, brush: brushOpt, onBrushChange, soloMode, customHover: ownCustomHover, hover, dock: dockOpts, onTraceReorder, onActiveTraceChange, onHoverTraceChange, soloTrace: soloTraceProp, onSoloTraceChange, externalActiveTrace, onResetSolo: userOnResetSolo, onLegendItem, legendTip, hiddenTraces, onHiddenTracesChange, deferAutoMargin, fadeOpacity, boldWeight: boldWeightProp, legendLetterSpacing: legendLetterSpacingProp, fadeInactiveAxis, legendRow, linkedTraces: linkedTracesFn, onClickAnnotation, onHoverAnnotation, onUnhoverAnnotation, activeStyle, inactiveStyle, onError, xRange, onXRangeChange, pinnedX, onPinnedXChange, }: PlotProps): string | number | boolean | import("react/jsx-runtime").JSX.Element | Iterable<React.ReactNode> | null | undefined;
