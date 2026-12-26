import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * `<SvgPlot>`'s hover layer: pointer → `hoverPoints` → `hoverLabels` → SVG, with plotly-compatible
 * `onHover` / `onUnhover` events. It owns the pointer state, so a pointer move re-renders only this
 * layer (the `Scene`, marks and legend are untouched).
 *
 * Gestures, matching the plotly backend (`usePlotlyHoverDismiss` + plotly's own handlers):
 * - mouse: moving over the plot area hovers; leaving it (or moving onto the legend, or an
 *   annotation with `captureevents`) unhovers.
 * - touch: a tap on the plot area shows the hover at the tap point (without an `onHover` event,
 *   as plotly's tap-to-click path); a drag/scroll clears it, even when it ends on the plot; a tap
 *   off the plot clears it (`src/interaction/hoverDismiss.ts`, shared with the plotly backend).
 * - touch, `scrub` (`touch: 'scrub'`): one finger dragged mostly sideways from the plot area moves
 *   the hover with it (with `onHover` events), and the hover stays when it lifts. A swipe the
 *   browser takes as a scroll (`pointercancel`), or a second finger, clears it.
 * - a click or tap on the plot area emits `onClick` with the points it hovers (a drag doesn't).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { subplotAt } from './scene.js';
import { defaultMeasureText } from '../core/measure.js';
import { hoverChanged, hoverPoints, placedEventPoint } from './hover.js';
import { hoverLabels } from './hoverLabels.js';
import { SymbolShapes } from './LegendLayer.js';
import { TextAt } from './TextLines.js';
import { listenHoverDismiss } from '../interaction/hoverDismiss.js';
import { movedBeyondTap, pointOf, touchSequence } from '../interaction/tap.js';
const { abs, max } = Math;
export function HoverLayer({ scene, data, measureText, onHover, onUnhover, onClick, disableDismiss = false, unifiedHoverY, paused = false, scrub = false }) {
    const gRef = useRef(null);
    const [pointer, setPointer] = useState(null);
    const model = scene.hover;
    const measure = useMemo(() => measureText ?? defaultMeasureText(), [measureText]);
    const result = useMemo(() => pointer && !paused ? hoverPoints(model, pointer) : null, [model, pointer, paused]);
    const labels = useMemo(() => result ? hoverLabels(result, model, measure, { unifiedHoverY }) : null, [result, model, measure, unifiedHoverY]);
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
            if (!p || !target || !svg.contains(target) || target.closest('.pltly-legend, .pltly-annotation'))
                return false;
            const { x, y } = local(p);
            return subplotAt(sceneRef.current, x, y) !== null;
        };
        // A mouse hovers as it moves (mouse events, as plotly: whole px), and leaving the plot ends it. A touch tap hovers
        // on its own (`onTouchEnd`), and the mouse events browsers send after one (Linux Chrome: `mousemove` there, then
        // `mouseleave` up the tree) would hover again, emitting `onHover`, then clear it: they come with no pointer events
        // of their own, so mouse events count only after a pointer event that isn't a touch's
        let touchLast = false;
        const onPointer = (e) => { touchLast = e.pointerType === 'touch'; };
        const onMove = (e) => {
            if (touchLast)
                return;
            const p = { x: e.clientX, y: e.clientY };
            if (onPlotArea(e.target, p))
                setPointer({ ...local(p), silent: false, event: e });
            else
                setPointer(null);
        };
        const onLeave = () => {
            if (!touchLast)
                setPointer(null);
        };
        // touch: a tap on the plot area hovers at its start point (plotly: dragElement → clickFn → Fx.click); never after
        // two fingers, wherever one lifts
        const touches = touchSequence();
        const onTouchStart = (e) => {
            const p = pointOf(e);
            touches.down(e, onPlotArea(e.target, p) ? p : null);
        };
        const onTouchEnd = (e) => {
            const seq = touches.up(e);
            if (seq?.start && !seq.multi && !movedBeyondTap(seq.start, seq.end))
                setPointer({ ...local(seq.start), silent: true, event: e });
        };
        let mouseDown = null;
        // (a mouse drag after a scrub is no scrub)
        const onMouseDown = (e) => { mouseDown = pointOf(e); scrubbed = false; };
        const onPlotClick = (e) => {
            const p = { x: e.clientX, y: e.clientY };
            const { onClick, toEvent } = handlers.current;
            if (!onClick || !onPlotArea(e.target, p) || movedBeyondTap(mouseDown, p))
                return;
            const r = hoverPoints(sceneRef.current.hover, local(p));
            if (r?.points.length)
                onClick({ points: toEvent(r), event: e, xvals: [r.xval], yvals: [r.yval] });
        };
        // scrub: the first finger's sideways drag moves the hover; it stays on lift, and the dismissal (a drag) keeps it
        let finger = null;
        let fingers = 0;
        let scrubbing = false;
        let scrubbed = false;
        const onFingerDown = (e) => {
            if (e.pointerType !== 'touch')
                return;
            fingers++;
            if (fingers > 1) {
                // (two fingers pan and pinch: no hover)
                if (finger)
                    setPointer(null);
                finger = null;
                scrubbing = scrubbed = false;
                return;
            }
            scrubbed = false;
            const p = { x: e.clientX, y: e.clientY };
            finger = onPlotArea(e.target, p) ? { id: e.pointerId, start: p } : null;
        };
        const onFingerMove = (e) => {
            if (!finger || e.pointerId !== finger.id)
                return;
            const p = { x: e.clientX, y: e.clientY };
            // (mostly vertical is the browser's: a scroll, then `pointercancel`)
            if (!scrubbing && abs(p.x - finger.start.x) < abs(p.y - finger.start.y))
                return;
            scrubbing = scrubbed = true;
            setPointer({ ...local(p), silent: false, event: e });
        };
        const onFingerUp = (e) => {
            if (e.pointerType !== 'touch')
                return;
            fingers = max(0, fingers - 1);
            if (!finger || e.pointerId !== finger.id)
                return;
            if (e.type === 'pointercancel' && scrubbing) {
                setPointer(null);
                scrubbed = false;
            }
            finger = null;
            scrubbing = false;
        };
        if (scrub) {
            svg.addEventListener('pointerdown', onFingerDown);
            document.addEventListener('pointermove', onFingerMove);
            document.addEventListener('pointerup', onFingerUp);
            document.addEventListener('pointercancel', onFingerUp);
        }
        svg.addEventListener('mousedown', onMouseDown);
        svg.addEventListener('click', onPlotClick);
        svg.addEventListener('pointerdown', onPointer, { capture: true });
        svg.addEventListener('pointermove', onPointer, { capture: true });
        svg.addEventListener('mousemove', onMove);
        svg.addEventListener('mouseleave', onLeave);
        svg.addEventListener('touchstart', onTouchStart, { passive: true });
        document.addEventListener('touchend', onTouchEnd);
        const stopDismiss = disableDismiss ? undefined : listenHoverDismiss({
            clear: () => setPointer(null),
            keep: (target, p) => onPlotArea(target, p),
            keepDrag: () => scrubbed,
        });
        return () => {
            svg.removeEventListener('mousedown', onMouseDown);
            svg.removeEventListener('click', onPlotClick);
            svg.removeEventListener('pointerdown', onPointer, { capture: true });
            svg.removeEventListener('pointermove', onPointer, { capture: true });
            svg.removeEventListener('mousemove', onMove);
            svg.removeEventListener('mouseleave', onLeave);
            svg.removeEventListener('touchstart', onTouchStart);
            document.removeEventListener('touchend', onTouchEnd);
            svg.removeEventListener('pointerdown', onFingerDown);
            document.removeEventListener('pointermove', onFingerMove);
            document.removeEventListener('pointerup', onFingerUp);
            document.removeEventListener('pointercancel', onFingerUp);
            stopDismiss?.();
        };
    }, [disableDismiss, scrub]);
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
            parts.push(_jsxs("g", { className: "pltly-hover-axis", transform: `translate(${c.x},${c.y})`, children: [_jsx("path", { d: c.path, fill: c.fill, stroke: c.stroke, strokeWidth: 1 }), _jsx(TextAt, { t: c.text })] }, "axis"));
        }
        labels.labels.forEach(l => parts.push(_jsxs("g", { className: "pltly-hover-label", "data-trace": l.trace, transform: `translate(${l.x},${l.y})`, children: [l.nameRect && _jsx("rect", { x: l.nameRect.x, y: l.nameRect.y, width: l.nameRect.width, height: l.nameRect.height, fill: l.nameRect.fill }), l.name && _jsx(TextAt, { t: l.name, className: "name" }), _jsx("path", { d: l.path, fill: l.fill, stroke: l.stroke, strokeWidth: 1 }), _jsx(TextAt, { t: l.nums, className: "nums" })] }, `l${l.trace}-${l.index}`)));
        const u = labels.unified;
        if (u) {
            parts.push(_jsxs("g", { className: "pltly-hover-unified", transform: `translate(${u.x},${u.y})`, children: [_jsx("rect", { className: "bg", x: u.bg.x, y: u.bg.y, width: u.bg.width, height: u.bg.height, fill: u.bg.fill, stroke: u.bg.stroke, strokeWidth: u.bg.strokeWidth, shapeRendering: "crispEdges" }), u.title && _jsx(TextAt, { t: u.title, className: "title" }), u.items.map(it => (_jsxs("g", { className: "pltly-hover-item", "data-trace": it.trace, transform: `translate(${it.x},${it.y})`, children: [_jsx("g", { className: "symbol", opacity: it.symbolOpacity === 1 ? undefined : it.symbolOpacity, children: _jsx(SymbolShapes, { symbol: it.symbol }) }), _jsx(TextAt, { t: it.text })] }, it.trace)))] }, "unified"));
        }
    }
    return _jsx("g", { ref: gRef, className: "pltly-hover", pointerEvents: "none", children: parts });
}
