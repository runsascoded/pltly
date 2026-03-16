import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { fadeColor } from '../plotly/fade';
/**
 * Decoupled trace highlight/solo hook. Owns the state machine + fading logic,
 * with imperative setters the app calls from its own legend UI.
 *
 * For apps using Plotly's built-in legend, use `<Plot>` directly (which wires
 * `useLegendHover` + `useSoloTrace` internally). This hook is for custom legends.
 */
export function useTraceHighlight(traceNames) {
    const [hoverTrace, setHoverTraceRaw] = useState(null);
    const [soloTrace, setSoloTrace] = useState(null);
    const [unsoloedTrace, setUnsoloedTrace] = useState(null);
    const [pinnedTrace, setPinnedTrace] = useState(null);
    const soloTraceRef = useRef(soloTrace);
    soloTraceRef.current = soloTrace;
    const setHoverTrace = useCallback((name) => {
        setHoverTraceRaw(name);
    }, []);
    // Clear unsolo suppression when hover moves to a different trace
    useEffect(() => {
        if (unsoloedTrace && hoverTrace !== unsoloedTrace) {
            setUnsoloedTrace(null);
        }
    }, [hoverTrace, unsoloedTrace]);
    const toggleSolo = useCallback((name) => {
        if (!traceNames.includes(name))
            return;
        const isUnsolo = soloTraceRef.current === name;
        setSoloTrace(isUnsolo ? null : name);
        setUnsoloedTrace(isUnsolo ? name : null);
    }, [traceNames]);
    const resetSolo = useCallback(() => {
        setUnsoloedTrace(soloTraceRef.current);
        setSoloTrace(null);
    }, []);
    const togglePin = useCallback((name) => {
        if (!traceNames.includes(name))
            return;
        setPinnedTrace(prev => prev === name ? null : name);
    }, [traceNames]);
    const clearPin = useCallback(() => {
        setPinnedTrace(null);
    }, []);
    const effectiveHover = (hoverTrace && hoverTrace === unsoloedTrace) ? null : (hoverTrace ?? null);
    // Pin takes priority: when pinned, hover doesn't change the active trace
    const activeTrace = pinnedTrace ?? effectiveHover ?? soloTrace ?? null;
    const fadeTraces = useCallback((data) => {
        if (!activeTrace)
            return data;
        return data.map(trace => {
            if (trace.name === activeTrace)
                return trace;
            // When pinned and hovering a different trace, show it at 0.7 opacity
            if (pinnedTrace && trace.name === effectiveHover) {
                return { ...trace, opacity: 0.7 };
            }
            const line = 'line' in trace ? trace.line : undefined;
            const color = typeof line === 'object' && line && 'color' in line
                ? line.color
                : undefined;
            if (!color || !color.startsWith('#'))
                return { ...trace, opacity: 0.3 };
            return { ...trace, line: { ...line, color: fadeColor(color) } };
        });
    }, [activeTrace, pinnedTrace, effectiveHover]);
    return useMemo(() => ({
        activeTrace,
        soloTrace,
        setHoverTrace,
        toggleSolo,
        resetSolo,
        fadeTraces,
        pinnedTrace,
        isPinned: pinnedTrace !== null,
        togglePin,
        clearPin,
    }), [activeTrace, soloTrace, setHoverTrace, toggleSolo, resetSolo, fadeTraces, pinnedTrace, togglePin, clearPin]);
}
//# sourceMappingURL=useTraceHighlight.js.map