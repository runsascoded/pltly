import { useState, useCallback, useRef, useEffect } from 'react';
const defaultGroupKey = (trace, _traceIndex) => {
    const t = trace;
    return t.legendgroup ?? t.name ?? '';
};
const defaultPickRepresentative = (points) => {
    return points.find(p => p.y != null) ?? points[0];
};
/**
 * Custom hover hook that groups and deduplicates Plotly hover events.
 *
 * Returns hover state + event handlers. Wire the handlers to Plotly events
 * either manually or via `<Plot customHover={...}>`.
 */
export function useCustomHover(options) {
    const { data, groupKey = defaultGroupKey, pickRepresentative = defaultPickRepresentative, unhoverDelay = 50, } = options;
    const [state, setState] = useState({
        groups: [],
        x: null,
        position: null,
        isActive: false,
    });
    const unhoverTimer = useRef(null);
    // Clear timer on unmount
    useEffect(() => {
        return () => {
            if (unhoverTimer.current)
                clearTimeout(unhoverTimer.current);
        };
    }, []);
    const handleHover = useCallback((event) => {
        if (unhoverTimer.current) {
            clearTimeout(unhoverTimer.current);
            unhoverTimer.current = null;
        }
        const points = event.points ?? [];
        if (points.length === 0)
            return;
        // Build HoverPoint for each event point
        const hoverPoints = points.map((p) => ({
            traceIndex: p.curveNumber ?? 0,
            pointIndex: p.pointIndex ?? p.pointNumber ?? 0,
            x: p.x,
            y: p.y ?? null,
            name: p.data?.name ?? '',
            customdata: p.customdata,
            trace: data[p.curveNumber ?? 0],
        }));
        // Group by key
        const groupMap = new Map();
        for (const hp of hoverPoints) {
            const key = groupKey(hp.trace, hp.traceIndex);
            const existing = groupMap.get(key);
            if (existing)
                existing.push(hp);
            else
                groupMap.set(key, [hp]);
        }
        // Build groups, preserving trace order
        const groups = [];
        for (const [key, pts] of groupMap) {
            groups.push({
                key,
                point: pickRepresentative(pts),
                allPoints: pts,
            });
        }
        // Pixel position from first point's bounding box
        const firstPt = points[0];
        let position = null;
        if (firstPt) {
            // Plotly provides bbox info on the event
            const bbox = event.event?.target?.closest('.plotly')?.getBoundingClientRect();
            if (bbox && firstPt.xaxis && firstPt.yaxis) {
                // d2l converts data values (e.g. date strings) to linear coords that l2p expects
                const xLinear = firstPt.xaxis.d2l ? firstPt.xaxis.d2l(firstPt.x) : firstPt.x;
                const yLinear = firstPt.yaxis.d2l ? firstPt.yaxis.d2l(firstPt.y) : firstPt.y;
                const px = firstPt.xaxis.l2p(xLinear) + (firstPt.xaxis._offset ?? 0);
                const py = firstPt.yaxis.l2p(yLinear) + (firstPt.yaxis._offset ?? 0);
                if (isFinite(px) && isFinite(py)) {
                    position = { x: px, y: py };
                }
            }
            if (!position && event.event) {
                // Fallback: use mouse position relative to plot container
                const target = event.event.target?.closest('.plotly');
                if (target) {
                    const rect = target.getBoundingClientRect();
                    position = {
                        x: event.event.clientX - rect.left,
                        y: event.event.clientY - rect.top,
                    };
                }
            }
        }
        setState({
            groups,
            x: hoverPoints[0]?.x ?? null,
            position,
            isActive: true,
        });
    }, [data, groupKey, pickRepresentative]);
    const handleUnhover = useCallback(() => {
        if (unhoverTimer.current)
            clearTimeout(unhoverTimer.current);
        unhoverTimer.current = setTimeout(() => {
            setState({ groups: [], x: null, position: null, isActive: false });
        }, unhoverDelay);
    }, [unhoverDelay]);
    return {
        ...state,
        handleHover,
        handleUnhover,
    };
}
//# sourceMappingURL=useCustomHover.js.map