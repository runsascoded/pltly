import { useState, useCallback, useRef, useEffect } from 'react';
/**
 * Captures Plotly's native `plotly_selected` and `plotly_deselect` events,
 * normalizing the selection into a typed range.
 *
 * Works with any Plotly div ref — use standalone, or wire through `<Plot>`.
 */
export function usePlotlyBrush(containerRef, options = {}) {
    const { axis = 'x', setDragmode = true } = options;
    const [selection, setSelection] = useState(null);
    const cleanupRef = useRef(null);
    const getPlotEl = useCallback(() => {
        const container = containerRef.current;
        if (!container)
            return null;
        return container.querySelector('.js-plotly-plot');
    }, [containerRef]);
    const clearSelection = useCallback(() => {
        setSelection(null);
        const plotEl = getPlotEl();
        if (!plotEl?._fullLayout)
            return;
        const Plotly = window.Plotly;
        if (Plotly) {
            Plotly.relayout(plotEl, { selections: [] });
        }
    }, [getPlotEl]);
    const setup = useCallback(() => {
        cleanupRef.current?.();
        cleanupRef.current = null;
        const plotEl = getPlotEl();
        if (!plotEl)
            return;
        // Auto-set dragmode to 'select' if requested
        if (setDragmode && plotEl._fullLayout) {
            const Plotly = window.Plotly;
            if (Plotly) {
                Plotly.relayout(plotEl, { dragmode: 'select' });
            }
        }
        const handleSelected = (eventData) => {
            if (!eventData?.range) {
                setSelection(null);
                return;
            }
            const { range } = eventData;
            if (axis === 'x') {
                setSelection({ r0: range.x[0], r1: range.x[1] });
            }
            else if (axis === 'y') {
                setSelection({ r0: range.y[0], r1: range.y[1] });
            }
            else {
                setSelection({
                    x0: range.x[0], x1: range.x[1],
                    y0: range.y[0], y1: range.y[1],
                });
            }
        };
        const handleDeselect = () => {
            setSelection(null);
        };
        plotEl.on('plotly_selected', handleSelected);
        plotEl.on('plotly_deselect', handleDeselect);
        cleanupRef.current = () => {
            plotEl.removeAllListeners('plotly_selected');
            plotEl.removeAllListeners('plotly_deselect');
        };
    }, [getPlotEl, axis, setDragmode]);
    useEffect(() => {
        return () => {
            cleanupRef.current?.();
        };
    }, []);
    return { selection, clearSelection, setup };
}
//# sourceMappingURL=usePlotlyBrush.js.map