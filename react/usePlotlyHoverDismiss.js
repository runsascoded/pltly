import { useEffect, useCallback, useRef } from 'react';
import { listenHoverDismiss } from '../interaction/hoverDismiss.js';
/** Plotly throttles hover redraws (`HOVERMINTIME`, 50ms), and on touch it
 *  draws a hover at the release point of a drag *after* our `touchend`
 *  handler runs. Clear again once that has landed. */
const HOVER_SETTLE_MS = 100;
/**
 * Dismiss Plotly hover tooltips when clicking outside the plot area, and after
 * any drag/scroll gesture (even one ending on the plot itself — otherwise the
 * hover box + spikeline plotly draws at the release point are left dangling).
 * A genuine tap/click on the plot keeps its tooltip.
 *
 * Returns a `setup` function to call from `onInitialized` / `onUpdate`.
 */
export function usePlotlyHoverDismiss(containerRef) {
    const cleanupRef = useRef(null);
    const setup = useCallback(() => {
        // Clean up previous listeners
        cleanupRef.current?.();
        cleanupRef.current = null;
        const container = containerRef.current;
        if (!container)
            return;
        const plotEl = container.querySelector('.js-plotly-plot');
        if (!plotEl)
            return;
        // Dismiss hover by clearing the hover layer contents
        const clear = () => {
            const hoverLayer = plotEl.querySelector('.hoverlayer');
            if (hoverLayer) {
                hoverLayer.innerHTML = '';
            }
        };
        // A tap inside the drag layer or hover layer shows/keeps a tooltip
        cleanupRef.current = listenHoverDismiss({
            clear,
            keep: target => !!target.closest('.nsewdrag') || !!target.closest('.hoverlayer'),
            settleMs: HOVER_SETTLE_MS,
        });
    }, [containerRef]);
    // Clean up on unmount
    useEffect(() => {
        return () => {
            cleanupRef.current?.();
        };
    }, []);
    return setup;
}
