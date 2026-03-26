import React from 'react';
import type { CSSProperties } from 'react';
import type { Data, Layout, Config, PlotRelayoutEvent } from 'plotly.js';
import type { UsePlotlyBrushOptions, BrushSelection } from './usePlotlyBrush';
import type { UseTraceHighlightReturn } from './useTraceHighlight';
import type { UseCustomHoverReturn } from './useCustomHover';
export interface PlotProps {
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
    /** Called when solo/pin is reset (background click, double-click). For consumers
     *  with external solo state (custom legends). */
    onResetSolo?: () => void;
    /** Defer margin calculation to rAF after initial render (fork-only, faster first paint).
     *  Overrides PlotlyProvider default. Upstream plotly.js ignores this. */
    deferAutoMargin?: boolean;
    /** Opacity for faded (non-active) traces. 0–1. When set, overrides fadeColor's
     *  default HSL desaturation with a flat opacity. */
    fadeOpacity?: number;
}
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
export declare function Plot({ data, layout: userLayout, config: userConfig, style, plotly: plotlyProp, disableMobileFix, disableTheme, disableLegendHover, disableSoloTrace, disableHoverDismiss, highlight, traceNames: userTraceNames, fallback, onInitialized: userOnInit, onUpdate: userOnUpdate, onLegendClick: userOnLegendClick, onLegendDoubleClick: userOnLegendDoubleClick, onHover: userOnHover, onUnhover: userOnUnhover, onRelayout, onDoubleClick, onAfterPlot, brush: brushOpt, onBrushChange, soloMode, customHover, onTraceReorder, onActiveTraceChange, onHoverTraceChange, onResetSolo: userOnResetSolo, deferAutoMargin, fadeOpacity, }: PlotProps): import("react/jsx-runtime").JSX.Element;
//# sourceMappingURL=Plot.d.ts.map