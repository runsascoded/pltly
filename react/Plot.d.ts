import React from 'react';
import type { CSSProperties } from 'react';
import type { Layout, Config, PlotData } from 'plotly.js';
import type { UseTraceHighlightReturn } from './useTraceHighlight';
export interface PlotProps {
    data: Array<Partial<PlotData>>;
    layout?: Partial<Layout>;
    config?: Partial<Config>;
    style?: CSSProperties;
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
    /** Loading fallback for lazy-loaded react-plotly.js */
    fallback?: React.ReactNode;
    onInitialized?: () => void;
    onUpdate?: () => void;
    onLegendClick?: (data: unknown) => boolean;
    onLegendDoubleClick?: () => boolean;
}
/**
 * Drop-in replacement for react-plotly.js `<Plot>` that wires together:
 * - Mobile scroll fix (`dragmode: false` + `fixedrange`)
 * - Touch/selection prevention CSS
 * - Dark/light theme detection (transparent bg by default)
 * - Legend hover highlight (with `fadeColor`)
 * - Click-to-solo traces
 * - Hover dismiss on outside click
 * - Container width detection
 * - Lazy-loaded react-plotly.js (code-split)
 *
 * All features can be individually disabled.
 */
export declare function Plot({ data, layout: userLayout, config: userConfig, style, disableMobileFix, disableTheme, disableLegendHover, disableSoloTrace, disableHoverDismiss, highlight, traceNames: userTraceNames, fallback, onInitialized: userOnInit, onUpdate: userOnUpdate, onLegendClick: userOnLegendClick, onLegendDoubleClick: userOnLegendDoubleClick, }: PlotProps): import("react/jsx-runtime").JSX.Element;
//# sourceMappingURL=Plot.d.ts.map