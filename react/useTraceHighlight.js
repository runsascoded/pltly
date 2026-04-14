import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { fadeColor } from '../plotly/fade';
export function useTraceHighlight(traceNames, opts) {
    const debounceMs = opts?.debounceMs ?? 0;
    const [hoverTrace, setHoverTraceRaw] = useState(null);
    const [soloTrace, setSoloTrace] = useState(null);
    const [unsoloedTrace, setUnsoloedTrace] = useState(null);
    const [pinnedTrace, setPinnedTrace] = useState(null);
    const soloTraceRef = useRef(soloTrace);
    soloTraceRef.current = soloTrace;
    const debounceRef = useRef(null);
    // Cleanup debounce timer on unmount
    useEffect(() => {
        return () => { if (debounceRef.current)
            clearTimeout(debounceRef.current); };
    }, []);
    const setHoverTrace = useCallback((name) => {
        if (debounceRef.current) {
            clearTimeout(debounceRef.current);
            debounceRef.current = null;
        }
        if (name === null && debounceMs > 0) {
            debounceRef.current = setTimeout(() => { debounceRef.current = null; setHoverTraceRaw(null); }, debounceMs);
        }
        else {
            setHoverTraceRaw(name);
        }
    }, [debounceMs]);
    // Clear unsolo suppression when hover moves to a different trace
    useEffect(() => {
        if (unsoloedTrace && hoverTrace !== unsoloedTrace) {
            setUnsoloedTrace(null);
        }
    }, [hoverTrace, unsoloedTrace]);
    // Clear stale state when referenced names disappear from traceNames
    // (e.g. plot structure changed so the hovered/pinned/soloed trace no longer exists)
    useEffect(() => {
        if (hoverTrace && !traceNames.includes(hoverTrace))
            setHoverTraceRaw(null);
        if (soloTrace && !traceNames.includes(soloTrace))
            setSoloTrace(null);
        if (pinnedTrace && !traceNames.includes(pinnedTrace))
            setPinnedTrace(null);
        if (unsoloedTrace && !traceNames.includes(unsoloedTrace))
            setUnsoloedTrace(null);
    }, [traceNames, hoverTrace, soloTrace, pinnedTrace, unsoloedTrace]);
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
        if (!activeTrace) {
            // Plotly.react doesn't revert attrs that become undefined in new data,
            // so opacity set during fade stays stuck on reset. Force-emit user value
            // (or 1) to clear any stale _fullData.opacity.
            return data.map(trace => ({
                ...trace,
                opacity: trace.opacity ?? 1,
            }));
        }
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
    const handlers = useCallback((label) => ({
        onPointerEnter: (e) => {
            if (e.pointerType !== 'touch')
                setHoverTrace(label);
        },
        onPointerLeave: (e) => {
            if (e.pointerType !== 'touch')
                setHoverTrace(null);
        },
        onClick: () => {
            if (pinnedTrace === label)
                setHoverTraceRaw(null);
            setPinnedTrace(prev => prev === label ? null : label);
        },
    }), [setHoverTrace, pinnedTrace]);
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
        handlers,
    }), [activeTrace, soloTrace, setHoverTrace, toggleSolo, resetSolo, fadeTraces, pinnedTrace, togglePin, clearPin, handlers]);
}
//# sourceMappingURL=useTraceHighlight.js.map