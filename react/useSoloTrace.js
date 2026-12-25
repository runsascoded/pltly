import { useState, useCallback, useRef, useEffect } from 'react';
/**
 * Click to pin a trace (solo it), click again or double-click to unpin.
 *
 * Pin takes priority over hover for plot rendering:
 * - `activeTrace = soloTrace ?? hoverTrace` (pin wins)
 * - When pinned, hovering other LIs shows a bold preview (click-to-switch signal)
 *   but does NOT change the plot.
 *
 * When un-pinning (clicking the active solo trace), hover is temporarily suppressed
 * so the visual change is immediate even though the cursor is still on the legend item.
 */
export function useSoloTrace(traceNames, hoverTrace, options) {
    const isControlled = options?.controlledSolo !== undefined;
    const onControlledSoloChange = options?.onControlledSoloChange;
    const [internalSolo, setInternalSolo] = useState(null);
    const soloTrace = isControlled ? (options.controlledSolo ?? null) : internalSolo;
    // The trace just un-soloed, its hover suppressed until the pointer moves off it. `stale`: when a legend click
    // un-soloed it, the hover then, if another trace's. The clicked item is under the pointer, but its mouseover (a
    // continuous event, which React renders after the discrete click) may not have landed yet: until hover changes,
    // that older hover isn't the pointer moving off.
    const [unsoloed, setUnsoloed] = useState(null);
    const unsoloedTrace = unsoloed?.trace ?? null;
    const soloTraceRef = useRef(soloTrace);
    soloTraceRef.current = soloTrace;
    const hoverRef = useRef(hoverTrace ?? null);
    hoverRef.current = hoverTrace ?? null;
    // Clear suppression when hover moves to a different trace (or clears)
    useEffect(() => {
        if (!unsoloed)
            return;
        const { trace, stale } = unsoloed;
        const hover = hoverTrace ?? null;
        if (hover === trace) {
            if (stale !== undefined)
                setUnsoloed({ trace });
        }
        else if (stale === undefined || hover !== stale)
            setUnsoloed(null);
    }, [hoverTrace, unsoloed]);
    // Clear stale state when the referenced name disappears from traceNames
    // (e.g. plot structure changed so the pinned/suppressed trace no longer exists)
    useEffect(() => {
        if (!isControlled && internalSolo && !traceNames.includes(internalSolo))
            setInternalSolo(null);
        if (unsoloedTrace && !traceNames.includes(unsoloedTrace))
            setUnsoloed(null);
    }, [traceNames, isControlled, internalSolo, unsoloedTrace]);
    const setSolo = useCallback((next) => {
        if (isControlled)
            onControlledSoloChange?.(next);
        else
            setInternalSolo(next);
    }, [isControlled, onControlledSoloChange]);
    const onLegendClick = useCallback((event) => {
        const clickedName = event.data[event.curveNumber]?.name;
        if (!clickedName || !traceNames.includes(clickedName))
            return false;
        const isUnsolo = soloTraceRef.current === clickedName;
        setSolo(isUnsolo ? null : clickedName);
        const hover = hoverRef.current;
        setUnsoloed(isUnsolo ? { trace: clickedName, ...hover !== clickedName && { stale: hover } } : null);
        return false; // prevent default Plotly legend click behavior
    }, [traceNames, setSolo]);
    const resetSolo = useCallback(() => {
        const trace = soloTraceRef.current;
        setUnsoloed(trace ? { trace } : null);
        setSolo(null);
    }, [setSolo]);
    const onLegendDoubleClick = useCallback(() => {
        resetSolo();
        return false; // prevent default Plotly legend double-click behavior
    }, [resetSolo]);
    const effectiveHover = (hoverTrace && hoverTrace === unsoloedTrace) ? null : (hoverTrace ?? null);
    // Pin takes priority: when pinned, plot stays on soloTrace regardless of hover
    const activeTrace = soloTrace ?? effectiveHover ?? null;
    // Preview: when pinned, show which trace hover is on (for bold LI styling)
    // Only set when hovering a *different* trace than the pinned one
    const previewTrace = soloTrace && effectiveHover && effectiveHover !== soloTrace
        ? effectiveHover
        : null;
    return {
        soloTrace,
        activeTrace,
        previewTrace,
        onLegendClick,
        onLegendDoubleClick,
        resetSolo,
    };
}
