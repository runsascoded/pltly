import { jsx as _jsx } from "react/jsx-runtime";
import { useMemo, useEffect, useRef, useCallback } from 'react';
import { useContainerWidth } from './useContainerWidth';
import { useTheme } from './useTheme';
import { useLegendHover } from './useLegendHover';
import { useSoloTrace } from './useSoloTrace';
import { usePlotlyHoverDismiss } from './usePlotlyHoverDismiss';
import { usePlotlyBrush } from './usePlotlyBrush';
import { useLegendDragReorder } from './useLegendDragReorder';
import { themedLayout } from '../plotly/theme';
import { fadeColor } from '../plotly/fade';
import { autoMobileLayout, autoMobileConfig } from '../mobile/touch';
import { usePlotlyLoader, usePlotlyConfig } from './PlotlyProvider';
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
export function Plot({ data, layout: userLayout, config: userConfig, style, plotly: plotlyProp, disableMobileFix = false, disableTheme = false, disableLegendHover = false, disableSoloTrace = false, disableHoverDismiss = false, highlight, traceNames: userTraceNames, fallback, onInitialized: userOnInit, onUpdate: userOnUpdate, onLegendClick: userOnLegendClick, onLegendDoubleClick: userOnLegendDoubleClick, onHover: userOnHover, onUnhover: userOnUnhover, onRelayout, onDoubleClick, onAfterPlot, brush: brushOpt, onBrushChange, soloMode = 'fade', customHover, onTraceReorder, onActiveTraceChange, onHoverTraceChange, onResetSolo: userOnResetSolo, deferAutoMargin, fadeOpacity, }) {
    const { ref, width } = useContainerWidth();
    const plotDivRef = useRef(null);
    const initializedRef = useRef(false);
    const { theme } = useTheme();
    const hoverDismiss = usePlotlyHoverDismiss(ref);
    const brushOptions = brushOpt === true ? {} : brushOpt || undefined;
    const { selection: brushSelection, setup: brushSetup } = usePlotlyBrush(ref, brushOptions);
    const names = useMemo(() => userTraceNames ?? data.map(d => d.name).filter((n) => !!n), [userTraceNames, data]);
    const { handlers: dragReorderHandlers, isDragging } = useLegendDragReorder(ref, names, onTraceReorder);
    const { hoverTrace, handlers: legendHandlers } = useLegendHover(ref, names);
    const { activeTrace, soloTrace, previewTrace, onLegendClick, onLegendDoubleClick, resetSolo } = useSoloTrace(names, hoverTrace);
    // Expose highlight state to consumers
    useEffect(() => { onActiveTraceChange?.(activeTrace); }, [activeTrace, onActiveTraceChange]);
    useEffect(() => { onHoverTraceChange?.(hoverTrace); }, [hoverTrace, onHoverTraceChange]);
    // Bold legend text for active + preview traces.
    // Must run both on state change AND after Plotly re-renders (which recreates DOM).
    const applyLegendBold = useCallback(() => {
        const plotDiv = ref.current;
        if (!plotDiv)
            return;
        const legendTexts = plotDiv.querySelectorAll('.legend .traces .legendtext');
        legendTexts.forEach(el => {
            const name = el.textContent?.trim() ?? '';
            const bold = name === activeTrace || name === previewTrace;
            el.style.fontWeight = bold ? 'bold' : '';
        });
    }, [activeTrace, previewTrace, ref]);
    useEffect(applyLegendBold, [applyLegendBold]);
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
    const providerConfig = usePlotlyConfig();
    const mergedConfig = useMemo(() => {
        const base = { responsive: true, displayModeBar: false };
        if (!disableMobileFix)
            Object.assign(base, autoMobileConfig());
        const merged = { ...base, ...userConfig };
        // deferAutoMargin: prop overrides provider, provider overrides default (off)
        const dam = deferAutoMargin ?? providerConfig.deferAutoMargin;
        if (dam !== undefined)
            merged.deferAutoMargin = dam;
        return merged;
    }, [disableMobileFix, userConfig, deferAutoMargin, providerConfig.deferAutoMargin]);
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
            if (fadeOpacity !== undefined)
                return { ...trace, opacity: fadeOpacity };
            const line = 'line' in trace ? trace.line : undefined;
            const color = typeof line === 'object' && line && 'color' in line
                ? line.color
                : undefined;
            if (!color || !color.startsWith('#'))
                return { ...trace, opacity: 0.3 };
            return { ...trace, line: { ...line, color: fadeColor(color) } };
        });
    }, [data, highlight, activeTrace, disableLegendHover, disableSoloTrace, soloMode, fadeOpacity]);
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
    // Raise the active trace's SVG group above others (SVG paints last-on-top)
    const effectiveActiveTrace = highlight ? highlight.activeTrace : activeTrace;
    const raiseActiveTrace = useCallback(() => {
        const plotDiv = plotDivRef.current;
        if (!plotDiv || !effectiveActiveTrace)
            return;
        const idx = finalData.findIndex(t => t.name === effectiveActiveTrace);
        if (idx < 0)
            return;
        const traceGroups = plotDiv.querySelectorAll('.plot .trace');
        const el = traceGroups[idx];
        if (el?.parentNode)
            el.parentNode.appendChild(el);
    }, [effectiveActiveTrace, finalData]);
    const useInternalLegend = !highlight;
    const afterRender = useCallback((isInit) => {
        // Always attach legend handlers if hover callbacks are provided (even when fade is disabled)
        if (useInternalLegend && (!disableLegendHover || onActiveTraceChange || onHoverTraceChange)) {
            if (isInit)
                legendHandlers.onInitialized();
            else
                legendHandlers.onUpdate();
        }
        if (!disableHoverDismiss)
            hoverDismiss();
        if (brushOpt)
            brushSetup();
        if (onTraceReorder)
            dragReorderHandlers.onUpdate();
        raiseActiveTrace();
        applyLegendBold();
        onAfterPlot?.();
        if (isInit)
            userOnInit?.();
        else
            userOnUpdate?.();
    }, [useInternalLegend, disableLegendHover, onActiveTraceChange, onHoverTraceChange, disableHoverDismiss, brushOpt, onTraceReorder, legendHandlers, hoverDismiss, brushSetup, dragReorderHandlers, raiseActiveTrace, applyLegendBold, onAfterPlot, userOnInit, userOnUpdate]);
    // Plotly event wiring (called after each Plotly.react when initializedRef was reset)
    const bindEvents = useCallback((plotDiv) => {
        const el = plotDiv;
        // Remove previous listeners to avoid accumulation across re-binds
        for (const evt of ['plotly_legendclick', 'plotly_legenddoubleclick', 'plotly_relayout', 'plotly_doubleclick', 'plotly_hover', 'plotly_unhover', 'plotly_click']) {
            el.removeAllListeners?.(evt);
        }
        el.on?.('plotly_legendclick', (event) => {
            if (isDragging())
                return false;
            // Always intercept clicks when callbacks are provided (prevents Plotly's native toggle)
            if (useInternalLegend && (!disableSoloTrace || onActiveTraceChange)) {
                return onLegendClick(event);
            }
            return userOnLegendClick?.(event) ?? true;
        });
        el.on?.('plotly_legenddoubleclick', () => {
            if (isDragging())
                return false;
            userOnResetSolo?.();
            if (useInternalLegend && (!disableSoloTrace || onActiveTraceChange)) {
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
            el.on?.('plotly_click', customHover.handleClick);
        }
        else {
            if (userOnHover)
                el.on?.('plotly_hover', userOnHover);
            if (userOnUnhover)
                el.on?.('plotly_unhover', userOnUnhover);
        }
    }, [useInternalLegend, disableSoloTrace, onActiveTraceChange, onLegendClick, onLegendDoubleClick, userOnLegendClick, userOnLegendDoubleClick, userOnHover, userOnUnhover, onRelayout, onDoubleClick, customHover, isDragging]);
    // Click on plot background / empty legend space → unpin.
    // Attached to the outer container ref (always mounted), not plotDivRef (only after Plotly loads).
    useEffect(() => {
        const container = ref.current;
        if (!container)
            return;
        const handler = (e) => {
            const target = e.target;
            // Don't unpin if clicking on a legend item (handled by plotly_legendclick)
            if (target.closest('.legend .traces'))
                return;
            // Don't unpin if clicking on a trace data point
            if (target.closest('.trace'))
                return;
            if (!disableSoloTrace)
                resetSolo();
            userOnResetSolo?.();
        };
        container.addEventListener('click', handler);
        return () => container.removeEventListener('click', handler);
    }, [ref, disableSoloTrace, resetSolo, userOnResetSolo]);
    const providerLoader = usePlotlyLoader();
    const loadPlotly = useMemo(() => {
        if (typeof plotlyProp === 'function')
            return plotlyProp;
        if (plotlyProp)
            return () => Promise.resolve(plotlyProp);
        if (providerLoader)
            return providerLoader;
        // Check for globally loaded Plotly (e.g. CDN script tag)
        const win = window.Plotly;
        if (win)
            return () => Promise.resolve(win);
        // No Plotly source configured — provide or use PlotlyProvider
        return null;
    }, [plotlyProp, providerLoader]);
    // Call Plotly.react() when data/layout/config change
    useEffect(() => {
        const plotDiv = plotDivRef.current;
        if (!plotDiv || width <= 0 || !loadPlotly)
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
        // Reset initialized flag on cleanup so bindEvents runs again after
        // StrictMode remount or dep change (Plotly.purge in the unmount effect
        // removes all event bindings, so they must be re-bound).
        return () => { initializedRef.current = false; };
    }, [finalData, mergedLayout, mergedConfig, width, afterRender, bindEvents, loadPlotly]);
    // Cleanup on unmount
    useEffect(() => {
        return () => {
            const plotDiv = plotDivRef.current;
            if (!plotDiv || !loadPlotly)
                return;
            loadPlotly().then(P => P.purge(plotDiv));
        };
    }, [loadPlotly]);
    // Outside-touch dismiss for customHover
    useEffect(() => {
        if (!customHover)
            return;
        const container = ref.current;
        if (!container)
            return;
        const onTouchOutside = (e) => {
            if (!container.contains(e.target)) {
                customHover.dismiss();
            }
        };
        document.addEventListener('touchstart', onTouchOutside, { passive: true });
        return () => document.removeEventListener('touchstart', onTouchOutside);
    }, [customHover, ref]);
    const containerStyle = {
        width: '100%',
        ...(disableMobileFix ? {} : TOUCH_SAFE_STYLE),
        ...style,
    };
    const onMouseLeave = customHover?.handleMouseLeave;
    return (_jsx("div", { ref: ref, style: containerStyle, onContextMenu: disableMobileFix ? undefined : e => e.preventDefault(), onMouseLeave: onMouseLeave, children: width > 0
            ? _jsx("div", { ref: plotDivRef, style: { width: '100%', height: '100%' } })
            : (fallback ?? _jsx("div", { style: { width: '100%', height: '100%' } })) }));
}
//# sourceMappingURL=Plot.js.map