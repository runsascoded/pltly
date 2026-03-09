import { jsx as _jsx } from "react/jsx-runtime";
import { useMemo, lazy, Suspense } from 'react';
import { useContainerWidth } from './useContainerWidth';
import { useTheme } from './useTheme';
import { useLegendHover } from './useLegendHover';
import { useSoloTrace } from './useSoloTrace';
import { usePlotlyHoverDismiss } from './usePlotlyHoverDismiss';
import { themedLayout } from '../plotly/theme';
import { fadeColor } from '../plotly/fade';
import { autoMobileLayout, autoMobileConfig } from '../mobile/touch';
const PlotComponent = lazy(() => import('react-plotly.js'));
/** CSS that prevents unwanted mobile touch behaviors on the plot container */
const TOUCH_SAFE_STYLE = {
    WebkitTouchCallout: 'none',
    WebkitUserSelect: 'none',
    userSelect: 'none',
    WebkitTapHighlightColor: 'transparent',
};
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
export function Plot({ data, layout: userLayout, config: userConfig, style, disableMobileFix = false, disableTheme = false, disableLegendHover = false, disableSoloTrace = false, disableHoverDismiss = false, highlight, traceNames: userTraceNames, fallback, onInitialized: userOnInit, onUpdate: userOnUpdate, onLegendClick: userOnLegendClick, onLegendDoubleClick: userOnLegendDoubleClick, }) {
    const { ref, width } = useContainerWidth();
    const { theme } = useTheme();
    const hoverDismiss = usePlotlyHoverDismiss(ref);
    const names = useMemo(() => userTraceNames ?? data.map(d => d.name).filter((n) => !!n), [userTraceNames, data]);
    const { hoverTrace, handlers: legendHandlers } = useLegendHover(ref, names);
    const { activeTrace, onLegendClick, onLegendDoubleClick } = useSoloTrace(names, hoverTrace);
    const mergedLayout = useMemo(() => {
        const base = {};
        if (!disableTheme)
            Object.assign(base, themedLayout(theme));
        if (!disableMobileFix)
            Object.assign(base, autoMobileLayout());
        return { ...base, ...userLayout };
    }, [disableTheme, disableMobileFix, theme, userLayout]);
    const mergedConfig = useMemo(() => {
        const base = { responsive: true, displayModeBar: false };
        if (!disableMobileFix)
            Object.assign(base, autoMobileConfig());
        return { ...base, ...userConfig };
    }, [disableMobileFix, userConfig]);
    const styledData = useMemo(() => {
        if (highlight)
            return highlight.fadeTraces(data);
        if (disableLegendHover && disableSoloTrace)
            return data;
        if (!activeTrace)
            return data;
        return data.map(trace => {
            if (trace.name === activeTrace)
                return trace;
            const color = typeof trace.line === 'object' && trace.line && 'color' in trace.line
                ? trace.line.color
                : undefined;
            if (!color || !color.startsWith('#'))
                return { ...trace, opacity: 0.3 };
            return { ...trace, line: { ...trace.line, color: fadeColor(color) } };
        });
    }, [data, highlight, activeTrace, disableLegendHover, disableSoloTrace]);
    const useInternalLegend = !highlight;
    const handleInit = () => {
        if (useInternalLegend && !disableLegendHover)
            legendHandlers.onInitialized();
        if (!disableHoverDismiss)
            hoverDismiss();
        userOnInit?.();
    };
    const handleUpdate = () => {
        if (useInternalLegend && !disableLegendHover)
            legendHandlers.onUpdate();
        if (!disableHoverDismiss)
            hoverDismiss();
        userOnUpdate?.();
    };
    const handleLegendClick = (event) => {
        if (useInternalLegend && !disableSoloTrace)
            return onLegendClick(event);
        return userOnLegendClick?.(event) ?? true;
    };
    const handleLegendDoubleClick = () => {
        if (useInternalLegend && !disableSoloTrace)
            return onLegendDoubleClick();
        return userOnLegendDoubleClick?.() ?? true;
    };
    const containerStyle = {
        width: '100%',
        ...(disableMobileFix ? {} : TOUCH_SAFE_STYLE),
        ...style,
    };
    return (_jsx("div", { ref: ref, style: containerStyle, onContextMenu: disableMobileFix ? undefined : e => e.preventDefault(), children: width > 0 && (_jsx(Suspense, { fallback: fallback ?? _jsx("div", { style: { width: '100%', height: '100%' } }), children: _jsx(PlotComponent, { data: styledData, layout: mergedLayout, config: mergedConfig, style: { width: '100%', height: '100%' }, useResizeHandler: true, onInitialized: handleInit, onUpdate: handleUpdate, onLegendClick: handleLegendClick, onLegendDoubleClick: handleLegendDoubleClick }) })) }));
}
//# sourceMappingURL=Plot.js.map