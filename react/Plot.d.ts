import React from 'react';
import type { ComponentType, CSSProperties } from 'react';
import type { Data, Layout, Config, PlotRelayoutEvent } from 'plotly.js';
import { mergePlotLayouts } from './mergePlotLayouts.js';
import type { UsePlotlyBrushOptions, BrushSelection } from './usePlotlyBrush.js';
import type { UseTraceHighlightReturn } from './useTraceHighlight.js';
import type { UseCustomHoverReturn } from './useCustomHover.js';
import { type StyleFn, type StyleOverride } from '../interaction/fade.js';
/** A `<Plot>` renderer other than plotly: gets all of `<Plot>`'s props. */
export type PlotBackend = ComponentType<PlotProps>;
export interface PlotProps {
    /** Renderer: `'plotly'` (default), or a component taking these props, e.g. `SvgBackend` from
     *  `pltly/react/svg` (`pltly/svg`'s `<SvgPlot>`, experimental; see specs/svg-backend.md), which throws
     *  `UnsupportedFeatureError` naming any prop it doesn't support yet. Passed in rather than named, so
     *  apps that only use plotly don't bundle the SVG backend. */
    backend?: 'plotly' | PlotBackend;
    /** SVG backend only: `false` downgrades unsupported `data`/`layout` attributes from throwing
     *  `UnsupportedFeatureError` to warnings. Default `true`. */
    strict?: boolean;
    data: Data[];
    layout?: Partial<Layout>;
    config?: Partial<Config>;
    style?: CSSProperties;
    /** Pre-loaded Plotly instance, or async loader function.
     *  Precedence: this prop > PlotlyProvider > window.Plotly > import('plotly.js') */
    plotly?: typeof import('plotly.js') | (() => Promise<typeof import('plotly.js')>);
    /** Disable automatic mobile touch fixes (default: false) */
    disableMobileFix?: boolean;
    /** Disable automatic theme detection (default: false) */
    disableTheme?: boolean;
    /** Disable legend hover highlight (default: false) */
    disableLegendHover?: boolean;
    /** Disable click-to-solo (default: false) */
    disableSoloTrace?: boolean;
    /** Disable hover dismiss on outside click (default: false) */
    disableHoverDismiss?: boolean;
    /** With `hovermode: 'x unified'`: keep the hover box's top here, px from the figure's top. By default
     *  it moves up and down with the hovered points. */
    unifiedHoverY?: number;
    /** Disable solo/pin dismiss on outside click (default: false). When false,
     *  any document-level click outside the plot's legend items / data points
     *  / annotations / `[data-pltly-keep-pin]` regions resets the soloed
     *  trace, matching the hover-dismiss behavior. Consumers can mark
     *  controls (toggles, dropdowns, etc.) with `data-pltly-keep-pin` so
     *  clicks there preserve the pin. */
    disableSoloDismiss?: boolean;
    /** External trace highlight state (for custom legends). When provided, disables
        internal legend hover/solo and uses this instead. */
    highlight?: UseTraceHighlightReturn;
    /** Trace names for legend interaction (auto-detected from data if omitted) */
    traceNames?: string[];
    /** Loading fallback shown before first render */
    fallback?: React.ReactNode;
    onInitialized?: () => void;
    onUpdate?: () => void;
    onLegendClick?: (data: unknown) => boolean;
    onLegendDoubleClick?: () => boolean;
    /** Called on Plotly `plotly_hover` event (raw trace hover, not legend hover) */
    onHover?: (event: any) => void;
    /** Called on Plotly `plotly_unhover` event */
    onUnhover?: (event: any) => void;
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
    /** How to handle non-solo traces: 'fade' (opacity/color) or 'hide' (visible: false).
     *  Use 'hide' for stacked bar charts where fading doesn't remove the trace from the stack.
     *  Default: 'fade' */
    soloMode?: 'fade' | 'hide';
    /** Replace Plotly's native hover with custom React hover. When provided,
     *  suppresses native tooltips and wires plotly_hover/unhover to the hook's handlers. */
    customHover?: UseCustomHoverReturn;
    /** Enable drag-to-reorder legend items. Callback receives new trace name order. */
    onTraceReorder?: (newOrder: string[]) => void;
    /** Called when the active (highlighted) trace changes. null = no trace active. */
    onActiveTraceChange?: (name: string | null) => void;
    /** Called when the hovered legend trace changes (transient). null = not hovering. */
    onHoverTraceChange?: (name: string | null) => void;
    /** Controlled solo/pin. When provided (incl. `null`), pltly's internal solo
     *  state is ignored; the parent owns it. Pair with `onSoloTraceChange`.
     *  Useful for sharing a pin across multiple plots (bidirectional brushing). */
    soloTrace?: string | null;
    /** Fires when user interaction would change the solo value. In controlled
     *  mode, pass the new value back via `soloTrace` to complete the update. */
    onSoloTraceChange?: (name: string | null) => void;
    /** External active-trace signal (typically another plot's local active). Fills
     *  in the visual brush (fade + bold + linked traces) when there's no local
     *  hover/pin, enabling cross-plot hover brushing. `onActiveTraceChange` still
     *  fires only for local activity. */
    externalActiveTrace?: string | null;
    /** Called when solo/pin is reset (background click, double-click). For consumers
     *  with external solo state (custom legends). */
    onResetSolo?: () => void;
    /** Defer margin calculation to rAF after initial render (fork-only, faster first paint).
     *  Overrides PlotlyProvider default. Upstream plotly.js ignores this. */
    deferAutoMargin?: boolean;
    /** Opacity for faded (non-active) traces. 0–1. When set, overrides fadeColor's
     *  default HSL desaturation with a flat opacity. */
    fadeOpacity?: number;
    /** Font-weight for active legend items. Default: 600 (semi-bold).
     *  Overrides PlotlyProvider default. Set 'normal' to disable bolding. */
    boldWeight?: number | 'bold' | 'normal';
    /** Letter-spacing (px) applied to non-bold legend items to pre-reserve width,
     *  preventing layout shift when bold is applied. 'auto' derives from boldWeight.
     *  Set 0 to disable. Default: 'auto'. Overrides PlotlyProvider default. */
    legendLetterSpacing?: number | 'auto';
    /** Fade the non-associated Y-axis when a trace is highlighted on a dual-axis plot.
     *  When enabled, hovering/pinning a y2 trace fades y1 axis labels+gridlines, and vice versa.
     *  Default: false */
    fadeInactiveAxis?: boolean;
    /** Content rendered below the plot. Typically a `<LegendRow>` for custom legends
     *  with icons, buttons, or other toolbar content. */
    legendRow?: React.ReactNode;
    /** Secondary traces that follow the active legend item (e.g. rolling averages,
     *  trendlines). Called with the active trace object (or null) and the original
     *  data array. Returned traces are appended after solo/fade and updated via
     *  `Plotly.restyle` (not full re-plot) to avoid hover-reset loops. */
    linkedTraces?: (activeTrace: Data | null, allData: Data[]) => Data[];
    /** Called when a Plotly annotation with `captureevents: true` is clicked.
     *  Receives the annotation index and the annotation object. */
    onClickAnnotation?: (event: {
        index: number;
        annotation: any;
        fullAnnotation: any;
    }) => void;
    /** Called when a Plotly annotation with `captureevents: true` is hovered. */
    onHoverAnnotation?: (event: {
        index: number;
        annotation: any;
        fullAnnotation: any;
    }) => void;
    /** Called when a Plotly annotation with `captureevents: true` is unhovered. */
    onUnhoverAnnotation?: (event: {
        index: number;
        annotation: any;
        fullAnnotation: any;
    }) => void;
    /** Plotly attribute overrides applied to the active (hovered/pinned) trace.
     *  Receives the trace and its index; returns a Plotly attribute bag (nested
     *  objects ok — flattened to dot-paths internally) or null/undefined for no
     *  override. Applied via grouped scalar `Plotly.restyle` (no full re-plot).
     *  Reapplied in `afterplot` so a subsequent `Plotly.react` re-installs it. */
    activeStyle?: StyleFn;
    /** Plotly attribute overrides applied to inactive traces while *some* trace
     *  is active. When omitted but fade is enabled, defaults to `{ opacity:
     *  fadeOpacity ?? 1 }` (today's behavior). When `null`/undefined is returned
     *  for a trace, no override is applied. Same restyle/reapply semantics as
     *  `activeStyle`. Ignored under `soloMode: 'hide'`. */
    inactiveStyle?: StyleFn;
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
export declare function PlotlyPlot({ backend: _backend, strict: _strict, data, layout: userLayout, config: userConfig, style, plotly: plotlyProp, disableMobileFix, disableTheme, disableLegendHover, disableSoloTrace, disableHoverDismiss, unifiedHoverY, disableSoloDismiss, highlight, traceNames: userTraceNames, fallback, onInitialized: userOnInit, onUpdate: userOnUpdate, onLegendClick: userOnLegendClick, onLegendDoubleClick: userOnLegendDoubleClick, onHover: userOnHover, onUnhover: userOnUnhover, onRelayout, onDoubleClick, onAfterPlot, brush: brushOpt, onBrushChange, soloMode, customHover, onTraceReorder, onActiveTraceChange, onHoverTraceChange, soloTrace: soloTraceProp, onSoloTraceChange, externalActiveTrace, onResetSolo: userOnResetSolo, deferAutoMargin, fadeOpacity, boldWeight: boldWeightProp, legendLetterSpacing: legendLetterSpacingProp, fadeInactiveAxis, legendRow, linkedTraces: linkedTracesFn, onClickAnnotation, onHoverAnnotation, onUnhoverAnnotation, activeStyle, inactiveStyle, }: PlotProps): import("react/jsx-runtime").JSX.Element;
