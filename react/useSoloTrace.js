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
    // Track which trace was just un-soloed, to suppress its hover until mouse moves away
    const [unsoloedTrace, setUnsoloedTrace] = useState(null);
    const soloTraceRef = useRef(soloTrace);
    soloTraceRef.current = soloTrace;
    // Clear suppression when hover moves to a different trace (or clears)
    useEffect(() => {
        if (unsoloedTrace && hoverTrace !== unsoloedTrace) {
            setUnsoloedTrace(null);
        }
    }, [hoverTrace, unsoloedTrace]);
    // Clear stale state when the referenced name disappears from traceNames
    // (e.g. plot structure changed so the pinned/suppressed trace no longer exists)
    useEffect(() => {
        if (!isControlled && internalSolo && !traceNames.includes(internalSolo))
            setInternalSolo(null);
        if (unsoloedTrace && !traceNames.includes(unsoloedTrace))
            setUnsoloedTrace(null);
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
        setUnsoloedTrace(isUnsolo ? clickedName : null);
        return false; // prevent default Plotly legend click behavior
    }, [traceNames, setSolo]);
    const resetSolo = useCallback(() => {
        setUnsoloedTrace(soloTraceRef.current);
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
