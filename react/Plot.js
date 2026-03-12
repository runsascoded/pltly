import { jsx as _jsx } from "react/jsx-runtime";
import { useMemo, useEffect, useRef, useCallback } from 'react';
import { useContainerWidth } from './useContainerWidth';
import { useTheme } from './useTheme';
import { useLegendHover } from './useLegendHover';
import { useSoloTrace } from './useSoloTrace';
import { usePlotlyHoverDismiss } from './usePlotlyHoverDismiss';
import { usePlotlyBrush } from './usePlotlyBrush';
import { themedLayout } from '../plotly/theme';
import { fadeColor } from '../plotly/fade';
import { autoMobileLayout, autoMobileConfig } from '../mobile/touch';
/** CSS that prevents unwanted mobile touch behaviors on the plot container */
const TOUCH_SAFE_STYLE = {
    WebkitTouchCallout: 'none',
    WebkitUserSelect: 'none',
    userSelect: 'none',
    WebkitTapHighlightColor: 'transparent',
};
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
export function Plot({ data, layout: userLayout, config: userConfig, style, plotly: plotlyProp, disableMobileFix = false, disableTheme = false, disableLegendHover = false, disableSoloTrace = false, disableHoverDismiss = false, highlight, traceNames: userTraceNames, fallback, onInitialized: userOnInit, onUpdate: userOnUpdate, onLegendClick: userOnLegendClick, onLegendDoubleClick: userOnLegendDoubleClick, onRelayout, onDoubleClick, onAfterPlot, brush: brushOpt, onBrushChange, soloMode = 'fade', customHover, }) {
    const { ref, width } = useContainerWidth();
    const plotDivRef = useRef(null);
    const initializedRef = useRef(false);
    const { theme } = useTheme();
    const hoverDismiss = usePlotlyHoverDismiss(ref);
    const brushOptions = brushOpt === true ? {} : brushOpt || undefined;
    const { selection: brushSelection, setup: brushSetup } = usePlotlyBrush(ref, brushOptions);
    const names = useMemo(() => userTraceNames ?? data.map(d => d.name).filter((n) => !!n), [userTraceNames, data]);
    const { hoverTrace, handlers: legendHandlers } = useLegendHover(ref, names);
    const { activeTrace, onLegendClick, onLegendDoubleClick } = useSoloTrace(names, hoverTrace);
    const mergedLayout = useMemo(() => {
        const base = {};
        if (!disableTheme)
            Object.assign(base, themedLayout(theme));
        if (!disableMobileFix)
            Object.assign(base, autoMobileLayout());
        const merged = { ...base, ...userLayout };
        // Deep-merge axis objects so user xaxis/yaxis don't clobber themed gridcolor etc.
        for (const key of ['xaxis', 'yaxis', 'xaxis2', 'yaxis2']) {
            if (base[key] && userLayout?.[key]) {
                ;
                merged[key] = { ...base[key], ...userLayout[key] };
            }
        }
        if (customHover)
            merged.hovermode = 'x';
        return merged;
    }, [disableTheme, disableMobileFix, theme, userLayout, customHover]);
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
            if (soloMode === 'hide')
                return { ...trace, visible: 'legendonly' };
            const line = 'line' in trace ? trace.line : undefined;
            const color = typeof line === 'object' && line && 'color' in line
                ? line.color
                : undefined;
            if (!color || !color.startsWith('#'))
                return { ...trace, opacity: 0.3 };
            return { ...trace, line: { ...line, color: fadeColor(color) } };
        });
    }, [data, highlight, activeTrace, disableLegendHover, disableSoloTrace, soloMode]);
    // Suppress native hover when customHover is active
    const finalData = useMemo(() => {
        if (!customHover)
            return styledData;
        return styledData.map(trace => {
            const t = trace;
            const patched = { ...t, hoverinfo: 'none' };
            delete patched.hovertemplate;
            return patched;
        });
    }, [styledData, customHover]);
    // Forward brush selection changes to callback
    useEffect(() => {
        if (brushOpt && onBrushChange)
            onBrushChange(brushSelection);
    }, [brushOpt, onBrushChange, brushSelection]);
    const useInternalLegend = !highlight;
    const afterRender = useCallback((isInit) => {
        if (useInternalLegend && !disableLegendHover) {
            if (isInit)
                legendHandlers.onInitialized();
            else
                legendHandlers.onUpdate();
        }
        if (!disableHoverDismiss)
            hoverDismiss();
        if (brushOpt)
            brushSetup();
        onAfterPlot?.();
        if (isInit)
            userOnInit?.();
        else
            userOnUpdate?.();
    }, [useInternalLegend, disableLegendHover, disableHoverDismiss, brushOpt, legendHandlers, hoverDismiss, brushSetup, onAfterPlot, userOnInit, userOnUpdate]);
    // Plotly event wiring (called once on first render)
    const bindEvents = useCallback((plotDiv) => {
        const el = plotDiv;
        el.on?.('plotly_legendclick', (event) => {
            if (useInternalLegend && !disableSoloTrace) {
                return onLegendClick(event);
            }
            return userOnLegendClick?.(event) ?? true;
        });
        el.on?.('plotly_legenddoubleclick', () => {
            if (useInternalLegend && !disableSoloTrace) {
                return onLegendDoubleClick();
            }
            return userOnLegendDoubleClick?.() ?? true;
        });
        if (onRelayout)
            el.on?.('plotly_relayout', onRelayout);
        if (onDoubleClick)
            el.on?.('plotly_doubleclick', onDoubleClick);
        if (customHover) {
            el.on?.('plotly_hover', customHover.handleHover);
            el.on?.('plotly_unhover', customHover.handleUnhover);
        }
    }, [useInternalLegend, disableSoloTrace, onLegendClick, onLegendDoubleClick, userOnLegendClick, userOnLegendDoubleClick, onRelayout, onDoubleClick, customHover]);
    const loadPlotly = useMemo(() => {
        if (typeof plotlyProp === 'function')
            return plotlyProp;
        if (plotlyProp)
            return () => Promise.resolve(plotlyProp);
        return () => {
            const win = window.Plotly;
            if (win)
                return Promise.resolve(win);
            return import('plotly.js-dist-min').then(m => m.default ?? m);
        };
    }, [plotlyProp]);
    // Call Plotly.react() when data/layout/config change
    useEffect(() => {
        const plotDiv = plotDivRef.current;
        if (!plotDiv || width <= 0)
            return;
        loadPlotly().then(P => {
            if (!plotDivRef.current)
                return;
            P.react(plotDivRef.current, finalData, mergedLayout, mergedConfig).then(() => {
                if (!initializedRef.current) {
                    initializedRef.current = true;
                    bindEvents(plotDivRef.current);
                    afterRender(true);
                }
                else {
                    afterRender(false);
                }
            });
        });
    }, [finalData, mergedLayout, mergedConfig, width, afterRender, bindEvents, loadPlotly]);
    // Cleanup on unmount
    useEffect(() => {
        return () => {
            const plotDiv = plotDivRef.current;
            if (!plotDiv)
                return;
            loadPlotly().then(P => P.purge(plotDiv));
        };
    }, [loadPlotly]);
    const containerStyle = {
        width: '100%',
        ...(disableMobileFix ? {} : TOUCH_SAFE_STYLE),
        ...style,
    };
    return (_jsx("div", { ref: ref, style: containerStyle, onContextMenu: disableMobileFix ? undefined : e => e.preventDefault(), children: width > 0
            ? _jsx("div", { ref: plotDivRef, style: { width: '100%', height: '100%' } })
            : (fallback ?? _jsx("div", { style: { width: '100%', height: '100%' } })) }));
}
//# sourceMappingURL=Plot.js.map