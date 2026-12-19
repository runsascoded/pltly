import { useState, useCallback, useRef, useEffect } from 'react';
const defaultGroupKey = (trace, _traceIndex) => {
    const t = trace;
    return t.legendgroup ?? t.name ?? '';
};
const defaultPickRepresentative = (points) => {
    return points.find(p => p.y != null) ?? points[0];
};
const EMPTY_STATE = {
    groups: [],
    x: null,
    position: null,
    isActive: false,
};
/**
 * Custom hover hook that groups and deduplicates Plotly hover events.
 * On touch devices, switches to tap-to-toggle mode automatically.
 *
 * Returns hover state + event handlers. Wire the handlers to Plotly events
 * either manually or via `<Plot customHover={...}>`.
 */
export function useCustomHover(options) {
    const { data, groupKey = defaultGroupKey, pickRepresentative = defaultPickRepresentative, unhoverDelay = 50, touch = 'tap-toggle', normalizeX, } = options;
    const [state, setState] = useState(EMPTY_STATE);
    const stateRef = useRef(state);
    stateRef.current = state;
    const unhoverTimer = useRef(null);
    const isTouchRef = useRef(false);
    // Detect touch device on first touch
    useEffect(() => {
        if (touch === false)
            return;
        const onTouch = () => { isTouchRef.current = true; };
        window.addEventListener('touchstart', onTouch, { passive: true, once: true });
        return () => window.removeEventListener('touchstart', onTouch);
    }, [touch]);
    // Dismiss tooltip immediately on touch outside the plot
    useEffect(() => {
        if (touch === false)
            return;
        const onTouchStart = (e) => {
            if (!isTouchRef.current)
                return;
            if (!stateRef.current.isActive)
                return;
            // Touches on the plot are handled by plotly_click → handleClick
            if (e.target?.closest('.js-plotly-plot, .pltly-svg'))
                return;
            setState(EMPTY_STATE);
        };
        document.addEventListener('touchstart', onTouchStart, { passive: true });
        return () => document.removeEventListener('touchstart', onTouchStart);
    }, [touch]);
    // Clear timers on unmount
    useEffect(() => {
        return () => {
            if (unhoverTimer.current)
                clearTimeout(unhoverTimer.current);
        };
    }, []);
    /** Build groups + position from a Plotly event's points array */
    const processEvent = useCallback((event) => {
        const points = event.points ?? [];
        if (points.length === 0)
            return null;
        const hoverPoints = points.map((p) => ({
            traceIndex: p.curveNumber ?? 0,
            pointIndex: p.pointIndex ?? p.pointNumber ?? 0,
            x: p.x,
            y: p.y ?? null,
            name: p.data?.name ?? '',
            customdata: p.customdata,
            trace: data[p.curveNumber ?? 0],
        }));
        const groupMap = new Map();
        for (const hp of hoverPoints) {
            const key = groupKey(hp.trace, hp.traceIndex);
            const existing = groupMap.get(key);
            if (existing)
                existing.push(hp);
            else
                groupMap.set(key, [hp]);
        }
        const groups = [];
        for (const [key, pts] of groupMap) {
            groups.push({
                key,
                point: pickRepresentative(pts),
                allPoints: pts,
            });
        }
        const firstPt = points[0];
        let position = null;
        if (firstPt?.xpx !== undefined) {
            // SVG backend: events carry the point's pixel position
            position = { x: firstPt.xpx, y: firstPt.ypx };
        }
        else if (firstPt) {
            const bbox = event.event?.target?.closest('.plotly')?.getBoundingClientRect();
            if (bbox && firstPt.xaxis && firstPt.yaxis) {
                const xLinear = firstPt.xaxis.d2l ? firstPt.xaxis.d2l(firstPt.x) : firstPt.x;
                const yLinear = firstPt.yaxis.d2l ? firstPt.yaxis.d2l(firstPt.y) : firstPt.y;
                const px = firstPt.xaxis.l2p(xLinear) + (firstPt.xaxis._offset ?? 0);
                const py = firstPt.yaxis.l2p(yLinear) + (firstPt.yaxis._offset ?? 0);
                if (isFinite(px) && isFinite(py)) {
                    position = { x: px, y: py };
                }
            }
            if (!position && event.event) {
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
        return {
            groups,
            x: hoverPoints[0]?.x ?? null,
            position,
            isActive: true,
        };
    }, [data, groupKey, pickRepresentative]);
    const handleHover = useCallback((event) => {
        // On touch, ignore hover events — tap-to-toggle drives state
        if (touch !== false && isTouchRef.current)
            return;
        if (unhoverTimer.current) {
            clearTimeout(unhoverTimer.current);
            unhoverTimer.current = null;
        }
        const newState = processEvent(event);
        if (newState)
            setState(newState);
    }, [touch, processEvent]);
    const handleUnhover = useCallback(() => {
        // On touch, ignore unhover events
        if (touch !== false && isTouchRef.current)
            return;
        if (unhoverTimer.current)
            clearTimeout(unhoverTimer.current);
        unhoverTimer.current = setTimeout(() => {
            setState(EMPTY_STATE);
        }, unhoverDelay);
    }, [touch, unhoverDelay]);
    const handleClick = useCallback((event) => {
        // Only active on touch devices (when touch mode is enabled)
        if (touch === false || !isTouchRef.current)
            return;
        const points = event.points ?? [];
        if (points.length === 0)
            return;
        const rawX = points[0].x;
        const clickedX = normalizeX ? normalizeX(rawX) : rawX;
        // Toggle: if already showing this x, dismiss
        const currentX = normalizeX && stateRef.current.x != null ? normalizeX(stateRef.current.x) : stateRef.current.x;
        if (stateRef.current.isActive && currentX === clickedX) {
            setState(EMPTY_STATE);
            return;
        }
        // Show tooltip at clicked x
        const newState = processEvent(event);
        if (newState)
            setState(newState);
    }, [touch, processEvent]);
    const dismiss = useCallback(() => {
        if (unhoverTimer.current)
            clearTimeout(unhoverTimer.current);
        setState(EMPTY_STATE);
    }, []);
    // Touch-aware mouseleave handler: ignores synthetic mouseleave events
    // that browsers fire after touch interactions. Use this for onMouseLeave
    // instead of dismiss() to avoid clearing tap-toggled tooltips.
    const handleMouseLeave = useCallback(() => {
        if (touch !== false && isTouchRef.current)
            return;
        dismiss();
    }, [touch, dismiss]);
    return {
        ...state,
        handleHover,
        handleUnhover,
        handleClick,
        dismiss,
        handleMouseLeave,
    };
}
