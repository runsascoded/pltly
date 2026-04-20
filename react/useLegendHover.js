import { useState, useCallback, useRef, useEffect } from 'react';
/**
 * Attach mouseover/mouseout to Plotly's `.legend .traces` DOM elements.
 * Extracts trace name from `.legendtext`. 100ms debounced mouseout.
 */
export function useLegendHover(plotRef, traceNames) {
    const [hoverTrace, setHoverTrace] = useState(null);
    const debounceRef = useRef(null);
    const listenersRef = useRef([]);
    const cleanup = useCallback(() => {
        for (const { el, over, out } of listenersRef.current) {
            el.removeEventListener('mouseover', over);
            el.removeEventListener('mouseout', out);
        }
        listenersRef.current = [];
    }, []);
    const attach = useCallback(() => {
        cleanup();
        const el = plotRef.current;
        if (!el)
            return;
        const legendTraces = el.querySelectorAll('.legend .traces');
        legendTraces.forEach(traceEl => {
            const textEl = traceEl.querySelector('.legendtext');
            if (!textEl)
                return;
            const name = textEl.textContent?.trim() ?? '';
            if (!traceNames.includes(name))
                return;
            const over = () => {
                if (debounceRef.current) {
                    clearTimeout(debounceRef.current);
                    debounceRef.current = null;
                }
                setHoverTrace(name);
            };
            const out = () => {
                // 16ms debounce (one frame) so moving between adjacent legend items
                // doesn't flash "no hover" — the next mouseover cancels this timeout.
                debounceRef.current = setTimeout(() => { debounceRef.current = null; setHoverTrace(null); }, 16);
            };
            traceEl.addEventListener('mouseover', over);
            traceEl.addEventListener('mouseout', out);
            listenersRef.current.push({ el: traceEl, over, out });
        });
    }, [plotRef, traceNames, cleanup]);
    useEffect(() => {
        return () => {
            cleanup();
            if (debounceRef.current)
                clearTimeout(debounceRef.current);
        };
    }, [cleanup]);
    // Clear stale state when the referenced name disappears from traceNames
    // (e.g. plot structure changed so the hovered trace no longer exists)
    useEffect(() => {
        if (hoverTrace && !traceNames.includes(hoverTrace))
            setHoverTrace(null);
    }, [hoverTrace, traceNames]);
    return {
        hoverTrace,
        handlers: { onInitialized: attach, onUpdate: attach },
    };
}
