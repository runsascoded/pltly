import { useState, useCallback } from 'react';
/**
 * Click to solo a trace (hide all others), double-click to reset.
 * Integrates with `useLegendHover` — `activeTrace = hoverTrace ?? soloTrace`.
 */
export function useSoloTrace(traceNames, hoverTrace) {
    const [soloTrace, setSoloTrace] = useState(null);
    const onLegendClick = useCallback((event) => {
        const clickedName = event.data[event.curveNumber]?.name;
        if (!clickedName || !traceNames.includes(clickedName))
            return false;
        setSoloTrace(prev => prev === clickedName ? null : clickedName);
        return false; // prevent default Plotly legend click behavior
    }, [traceNames]);
    const onLegendDoubleClick = useCallback(() => {
        setSoloTrace(null);
        return false; // prevent default Plotly legend double-click behavior
    }, []);
    return {
        soloTrace,
        activeTrace: hoverTrace ?? soloTrace ?? null,
        onLegendClick,
        onLegendDoubleClick,
    };
}
//# sourceMappingURL=useSoloTrace.js.map