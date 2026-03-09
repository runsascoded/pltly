import type { CSSProperties } from 'react';
import type { Layout, Config, PlotData } from 'plotly.js';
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
    /** Trace names for legend interaction (auto-detected from data if omitted) */
    traceNames?: string[];
    onInitialized?: () => void;
    onUpdate?: () => void;
    onLegendClick?: (data: unknown) => boolean;
    onLegendDoubleClick?: () => boolean;
}
/**
 * Drop-in replacement for react-plotly.js `<Plot>` that wires together:
 * - Mobile scroll fix (`dragmode: false` + `fixedrange`)
 * - Dark/light theme detection
 * - Legend hover highlight (with `fadeColor`)
 * - Click-to-solo traces
 * - Container width detection
 *
 * All features can be individually disabled. All react-plotly.js props pass through.
 */
export declare function Plot({ data, layout: userLayout, config: userConfig, style, disableMobileFix, disableTheme, disableLegendHover, disableSoloTrace, traceNames: userTraceNames, onInitialized: userOnInit, onUpdate: userOnUpdate, onLegendClick: userOnLegendClick, onLegendDoubleClick: userOnLegendDoubleClick, }: PlotProps): import("react/jsx-runtime").JSX.Element;
//# sourceMappingURL=Plot.d.ts.map