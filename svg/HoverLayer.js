import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * `<SvgPlot>`'s hover layer: pointer → `hoverPoints` → `hoverLabels` → SVG, with plotly-compatible
 * `onHover` / `onUnhover` events. It owns the pointer state, so a pointer move re-renders only this
 * layer (the `Scene`, marks and legend are untouched).
 *
 * Gestures, matching the plotly backend (`usePlotlyHoverDismiss` + plotly's own handlers):
 * - mouse: moving over the plot area hovers; leaving it (or moving onto the legend) unhovers.
 * - touch: a tap on the plot area shows the hover at the tap point (without an `onHover` event,
 *   as plotly's tap-to-click path); a drag/scroll clears it, even when it ends on the plot; a tap
 *   off the plot clears it (`src/interaction/hoverDismiss.ts`, shared with the plotly backend).
 * - a click or tap on the plot area emits `onClick` with the points it hovers (a drag doesn't).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { defaultMeasureText } from './measure';
import { hoverChanged, hoverPoints, placedEventPoint } from './hover';
import { hoverLabels } from './hoverLabels';
import { listenHoverDismiss } from '../interaction/hoverDismiss';
import { movedBeyondTap, pointOf } from '../interaction/tap';
// plotly: constants/alignment.ts
const LINE_SPACING = 1.3;
function Text({ t, className }) {
    const { x, y, lines, font } = t;
    return (_jsx("text", { className: className, x: x, y: y, textAnchor: t.anchor, fontFamily: font.family, fontSize: font.size, fill: font.color, style: { whiteSpace: 'pre' }, children: lines.length === 1
            ? lines[0]
            : lines.map((l, i) => _jsx("tspan", { className: "line", x: x, y: y, dy: `${i * LINE_SPACING}em`, children: l }, i)) }));
}
export function HoverLayer({ scene, data, measureText, onHover, onUnhover, onClick, disableDismiss = false }) {
    const gRef = useRef(null);
    const [pointer, setPointer] = useState(null);
    const model = scene.hover;
    const measure = useMemo(() => measureText ?? defaultMeasureText(), [measureText]);
    const result = useMemo(() => pointer ? hoverPoints(model, pointer) : null, [model, pointer]);
    const labels = useMemo(() => result ? hoverLabels(result, model, measure) : null, [result, model, measure]);
    const toEvent = (r) => r.points.map(p => ({ ...placedEventPoint(p, model), data: data[p.trace.index] ?? p.trace.input }));
    const handlers = useRef({ onHover, onUnhover, onClick, toEvent });
    handlers.current = { onHover, onUnhover, onClick, toEvent };
    // Pointer tracking + touch taps + clicks + dismissal
    const sceneRef = useRef(scene);
    sceneRef.current = scene;
    useEffect(() => {
        const svg = gRef.current?.ownerSVGElement;
        if (!svg)
            return;
        const local = (p) => {
            const r = svg.getBoundingClientRect();
            return { x: p.x - r.left, y: p.y - r.top };
        };
        const onPlotArea = (target, p) => {
            if (!p || !target || !svg.contains(target) || target.closest('.pltly-legend'))
                return false;
            const { x, y } = local(p);
            const { plot } = sceneRef.current;
            return x >= plot.x && x <= plot.x + plot.width && y >= plot.y && y <= plot.y + plot.height;
        };
        const onMove = (e) => {
            const p = { x: e.clientX, y: e.clientY };
            if (onPlotArea(e.target, p))
                setPointer({ ...local(p), silent: false, event: e });
            else
                setPointer(null);
        };
        const onLeave = () => setPointer(null);
        // touch: a tap on the plot area hovers at its start point (plotly: dragElement → clickFn → Fx.click)
        let touchStart = null;
        const onTouchStart = (e) => {
            const p = pointOf(e);
            touchStart = onPlotArea(e.target, p) ? p : null;
        };
        const onTouchEnd = (e) => {
            const start = touchStart;
            touchStart = null;
            if (start && !movedBeyondTap(start, pointOf(e)))
                setPointer({ ...local(start), silent: true, event: e });
        };
        let mouseDown = null;
        const onMouseDown = (e) => { mouseDown = pointOf(e); };
        const onPlotClick = (e) => {
            const p = { x: e.clientX, y: e.clientY };
            const { onClick, toEvent } = handlers.current;
            if (!onClick || !onPlotArea(e.target, p) || movedBeyondTap(mouseDown, p))
                return;
            const r = hoverPoints(sceneRef.current.hover, local(p));
            if (r?.points.length)
                onClick({ points: toEvent(r), event: e, xvals: [r.xval], yvals: [r.yval] });
        };
        svg.addEventListener('mousedown', onMouseDown);
        svg.addEventListener('click', onPlotClick);
        svg.addEventListener('mousemove', onMove);
        svg.addEventListener('mouseleave', onLeave);
        svg.addEventListener('touchstart', onTouchStart, { passive: true });
        document.addEventListener('touchend', onTouchEnd);
        const stopDismiss = disableDismiss ? undefined : listenHoverDismiss({
            clear: () => setPointer(null),
            keep: (target, p) => onPlotArea(target, p),
        });
        return () => {
            svg.removeEventListener('mousedown', onMouseDown);
            svg.removeEventListener('click', onPlotClick);
            svg.removeEventListener('mousemove', onMove);
            svg.removeEventListener('mouseleave', onLeave);
            svg.removeEventListener('touchstart', onTouchStart);
            document.removeEventListener('touchend', onTouchEnd);
            stopDismiss?.();
        };
    }, [disableDismiss]);
    // Events (plotly `_hover`'s tail + `unhover.raw`)
    const emitted = useRef(null);
    useEffect(() => {
        const { onHover, onUnhover, toEvent } = handlers.current;
        const prev = emitted.current;
        const next = result && result.points.length ? result : null;
        if (!next) {
            emitted.current = null;
            if (prev)
                onUnhover?.({ points: toEvent(prev), event: pointer?.event });
            return;
        }
        const changed = hoverChanged(prev, next);
        emitted.current = next;
        if (!changed || pointer?.silent)
            return;
        if (prev)
            onUnhover?.({ points: toEvent(prev), event: pointer?.event });
        onHover?.({ points: toEvent(next), event: pointer?.event, xvals: [next.xval], yvals: [next.yval] });
    }, [result, pointer]);
    const parts = [];
    if (labels) {
        labels.spikes.forEach((s, i) => parts.push(s.kind === 'line'
            ? _jsx("line", { className: "pltly-spikeline", x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, stroke: s.stroke, strokeWidth: s.width, strokeDasharray: s.dasharray ?? undefined, shapeRendering: "crispEdges" }, `s${i}`)
            : _jsx("circle", { className: "pltly-spikeline", cx: s.cx, cy: s.cy, r: s.r, fill: s.fill }, `s${i}`)));
        const c = labels.common;
        if (c) {
            parts.push(_jsxs("g", { className: "pltly-hover-axis", transform: `translate(${c.x},${c.y})`, children: [_jsx("path", { d: c.path, fill: c.fill, stroke: c.stroke, strokeWidth: 1 }), _jsx(Text, { t: c.text })] }, "axis"));
        }
        labels.labels.forEach(l => parts.push(_jsxs("g", { className: "pltly-hover-label", "data-trace": l.trace, transform: `translate(${l.x},${l.y})`, children: [l.nameRect && _jsx("rect", { x: l.nameRect.x, y: l.nameRect.y, width: l.nameRect.width, height: l.nameRect.height, fill: l.nameRect.fill }), l.name && _jsx(Text, { t: l.name, className: "name" }), _jsx("path", { d: l.path, fill: l.fill, stroke: l.stroke, strokeWidth: 1 }), _jsx(Text, { t: l.nums, className: "nums" })] }, `l${l.trace}-${l.index}`)));
        const u = labels.unified;
        if (u) {
            parts.push(_jsxs("g", { className: "pltly-hover-unified", transform: `translate(${u.x},${u.y})`, children: [_jsx("rect", { className: "bg", x: u.bg.x, y: u.bg.y, width: u.bg.width, height: u.bg.height, fill: u.bg.fill, stroke: u.bg.stroke, strokeWidth: u.bg.strokeWidth, shapeRendering: "crispEdges" }), u.title && _jsx(Text, { t: u.title, className: "title" }), u.items.map(it => {
                        const { line, marker, bar } = it.symbol;
                        return (_jsxs("g", { className: "pltly-hover-item", "data-trace": it.trace, transform: `translate(${it.x},${it.y})`, children: [_jsxs("g", { className: "symbol", opacity: it.symbolOpacity === 1 ? undefined : it.symbolOpacity, children: [line && _jsx("line", { x1: line.x1, y1: line.y, x2: line.x2, y2: line.y, stroke: line.color, strokeWidth: line.width, strokeDasharray: line.dasharray || undefined }), bar && _jsx("rect", { x: bar.x, y: bar.y, width: bar.width, height: bar.height, fill: bar.fill, stroke: bar.stroke ?? undefined, strokeWidth: bar.stroke ? bar.strokeWidth : undefined }), marker && _jsx("circle", { cx: marker.x, cy: marker.y, r: marker.r, fill: marker.color })] }), _jsx(Text, { t: it.text })] }, it.trace));
                    })] }, "unified"));
        }
    }
    return _jsx("g", { ref: gRef, className: "pltly-hover", pointerEvents: "none", children: parts });
}
