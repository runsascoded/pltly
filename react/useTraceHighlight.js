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
    const debounceRef = useRef(null);
    const soloTraceRef = useRef(soloTrace);
    soloTraceRef.current = soloTrace;
    // 100ms debounced clear on mouseout, matching useLegendHover behavior
    const setHoverTrace = useCallback((name) => {
        if (debounceRef.current)
            clearTimeout(debounceRef.current);
        if (name === null) {
            debounceRef.current = setTimeout(() => setHoverTraceRaw(null), 100);
        }
        else {
            setHoverTraceRaw(name);
        }
    }, []);
    // Clear debounce timer on unmount
    useEffect(() => {
        return () => {
            if (debounceRef.current)
                clearTimeout(debounceRef.current);
        };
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
    const effectiveHover = (hoverTrace && hoverTrace === unsoloedTrace) ? null : (hoverTrace ?? null);
    const activeTrace = effectiveHover ?? soloTrace ?? null;
    const fadeTraces = useCallback((data) => {
        if (!activeTrace)
            return data;
        return data.map(trace => {
            if (trace.name === activeTrace)
                return trace;
            const line = 'line' in trace ? trace.line : undefined;
            const color = typeof line === 'object' && line && 'color' in line
                ? line.color
                : undefined;
            if (!color || !color.startsWith('#'))
                return { ...trace, opacity: 0.3 };
            return { ...trace, line: { ...line, color: fadeColor(color) } };
        });
    }, [activeTrace]);
    return useMemo(() => ({
        activeTrace,
        soloTrace,
        setHoverTrace,
        toggleSolo,
        resetSolo,
        fadeTraces,
    }), [activeTrace, soloTrace, setHoverTrace, toggleSolo, resetSolo, fadeTraces]);
}
//# sourceMappingURL=useTraceHighlight.js.map