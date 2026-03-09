import { jsx as _jsx } from "react/jsx-runtime";
import { useMemo } from 'react';
import { useContainerWidth } from './useContainerWidth';
import { useTheme } from './useTheme';
import { useLegendHover } from './useLegendHover';
import { useSoloTrace } from './useSoloTrace';
import { themedLayout } from '../plotly/theme';
import { fadeColor } from '../plotly/fade';
import { autoMobileLayout, autoMobileConfig } from '../mobile/touch';
/**
 * Lazy-load react-plotly.js so pltly doesn't bundle it.
 * Consumers must have `react-plotly.js` installed.
 */
let PlotComponent = null;
function getPlotComponent() {
    if (!PlotComponent) {
        try {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            PlotComponent = require('react-plotly.js').default;
        }
        catch {
            throw new Error('pltly: react-plotly.js is required as a peer dependency');
        }
    }
    return PlotComponent;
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
export function Plot({ data, layout: userLayout, config: userConfig, style, disableMobileFix = false, disableTheme = false, disableLegendHover = false, disableSoloTrace = false, traceNames: userTraceNames, onInitialized: userOnInit, onUpdate: userOnUpdate, onLegendClick: userOnLegendClick, onLegendDoubleClick: userOnLegendDoubleClick, }) {
    const ReactPlot = getPlotComponent();
    const { ref, width } = useContainerWidth();
    const { theme } = useTheme();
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
        const base = { responsive: true };
        if (!disableMobileFix)
            Object.assign(base, autoMobileConfig());
        return { ...base, ...userConfig };
    }, [disableMobileFix, userConfig]);
    const styledData = useMemo(() => {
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
    }, [data, activeTrace, disableLegendHover, disableSoloTrace]);
    const handleInit = () => {
        if (!disableLegendHover)
            legendHandlers.onInitialized();
        userOnInit?.();
    };
    const handleUpdate = () => {
        if (!disableLegendHover)
            legendHandlers.onUpdate();
        userOnUpdate?.();
    };
    const handleLegendClick = (event) => {
        if (!disableSoloTrace)
            return onLegendClick(event);
        return userOnLegendClick?.(event) ?? true;
    };
    const handleLegendDoubleClick = () => {
        if (!disableSoloTrace)
            return onLegendDoubleClick();
        return userOnLegendDoubleClick?.() ?? true;
    };
    return (_jsx("div", { ref: ref, style: { width: '100%', ...style }, children: width > 0 && (_jsx(ReactPlot, { data: styledData, layout: mergedLayout, config: mergedConfig, style: { width: '100%', height: '100%' }, useResizeHandler: true, onInitialized: handleInit, onUpdate: handleUpdate, onLegendClick: handleLegendClick, onLegendDoubleClick: handleLegendDoubleClick })) }));
}
//# sourceMappingURL=Plot.js.map