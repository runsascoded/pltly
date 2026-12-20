import { useCallback, useEffect, useRef } from 'react';
import { useHoverTrace } from '../interaction/useHoverTrace.js';
/**
 * Attach mouseover/mouseout to Plotly's `.legend .traces` DOM elements.
 * Extracts trace name from `.legendtext`. Hover state (incl. the 16ms
 * mouseout debounce) is the shared `useHoverTrace`.
 */
export function useLegendHover(plotRef, traceNames) {
    const { hoverTrace, over: overName, out: outName } = useHoverTrace(traceNames);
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
            const over = () => overName(name);
            const out = () => outName();
            traceEl.addEventListener('mouseover', over);
            traceEl.addEventListener('mouseout', out);
            listenersRef.current.push({ el: traceEl, over, out });
        });
    }, [plotRef, traceNames, cleanup, overName, outName]);
    useEffect(() => cleanup, [cleanup]);
    return {
        hoverTrace,
        handlers: { onInitialized: attach, onUpdate: attach },
    };
}
