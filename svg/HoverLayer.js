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
 *
 * Heatmap cells: the hovered one has an outline (a ring in the font color, cased in the background's, just outside
 * the cell; not a tap's), as has the pinned one (`pltly-heatmap-cell--pinned`; the hovered one's is fainter then). A click or tap
 * on a cell pins it (again unpins); Escape or a click elsewhere unpins. A tab stop over the panel takes the keyboard:
 * arrows step the hovered cell (`onHover`), Enter or Space clicks it, Escape clears.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { subplotAt } from './scene.js';
import { defaultMeasureText } from '../core/measure.js';
import { cellBox, cellsPanel, hoverChanged, hoverPoints, middleCell, placedEventPoint, stepCell } from './hover.js';
import { hoverLabels } from './hoverLabels.js';
import { SymbolShapes } from './LegendLayer.js';
import { TextAt } from './TextLines.js';
import { listenHoverDismiss } from '../interaction/hoverDismiss.js';
import { movedBeyondTap, pointOf, touchSequence } from '../interaction/tap.js';
import { sameCell } from '../interaction/cells.js';
import { useOutsideDismiss } from '../interaction/useOutsideDismiss.js';
const STEPS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
const { abs, max } = Math;
export function HoverLayer({ scene, data, measureText, onHover, onUnhover, onClick, disableDismiss = false, unifiedHoverY, paused = false, scrub = false, pinnedCell, pinCells = true }) {
    const gRef = useRef(null);
    const [pointer, setPointer] = useState(null);
    const model = scene.hover;
    const measure = useMemo(() => measureText ?? defaultMeasureText(), [measureText]);
    const result = useMemo(() => pointer && !paused ? hoverPoints(model, pointer) : null, [model, pointer, paused]);
    const labels = useMemo(() => result ? hoverLabels(result, model, measure, { unifiedHoverY }) : null, [result, model, measure, unifiedHoverY]);
    // Heatmap cells: the pinned one (the caller's, else the layer's own), the hovered ones, and the keyboard's last
    const [ownPin, setOwnPin] = useState(null);
    const controlled = pinnedCell !== undefined;
    const pin = controlled ? pinnedCell : ownPin;
    useOutsideDismiss(!controlled && ownPin !== null, () => setOwnPin(null), target => !!gRef.current?.ownerSVGElement?.contains(target));
    const hovered = result?.points.flatMap(p => p.cell && p.trace.kind === 'heatmap' ? [{ trace: p.trace.index, cell: p.cell }] : []) ?? [];
    const panel = useMemo(() => cellsPanel(model), [model]);
    const focusRef = useRef(null);
    const kb = useRef(null);
    const [ringed, setRinged] = useState(false);
    // (a click's focus: Chrome takes a script's `focus()` with nothing focused before as `:focus-visible`)
    const clickFocus = useRef(false);
    const toEvent = (r) => r.points.map(p => ({ ...placedEventPoint(p, model), data: data[p.trace.index] ?? p.trace.input }));
    // a click (or Enter) on the plot area: a heatmap cell's pins it (and the keyboard steps from it), and `onClick`
    const click = (r, event) => {
        const p = r.points.find(p => p.cell && p.trace.kind === 'heatmap');
        if (p?.cell && pinCells) {
            const ref = { trace: p.trace.index, cell: p.cell };
            if (!controlled)
                setOwnPin(prev => sameCell(prev, ref) ? null : ref);
            kb.current = ref;
            if (event.type === 'click' && focusRef.current && document.activeElement !== focusRef.current) {
                clickFocus.current = true;
                focusRef.current.focus({ preventScroll: true });
                clickFocus.current = false;
            }
        }
        onClick?.({ points: toEvent(r), event, xvals: [r.xval], yvals: [r.yval] });
    };
    const handlers = useRef({ onHover, onUnhover, click, toEvent });
    handlers.current = { onHover, onUnhover, click, toEvent };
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
            if (!onPlotArea(e.target, p) || movedBeyondTap(mouseDown, p))
                return;
            const r = hoverPoints(sceneRef.current.hover, local(p));
            if (r?.points.length)
                handlers.current.click(r, e);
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
    // The keyboard: focus hovers the hovered cell, the pinned one, the last, or the middle one (keyboard focus only: a
    // click on a cell focuses the tab stop too, so arrows step from it)
    const center = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
    const inView = (ref) => ref && cellBox(model, ref) ? ref : null;
    const start = () => inView(hovered[0]) ?? inView(pin) ?? inView(kb.current) ?? middleCell(model);
    const go = (ref, event) => {
        const b = cellBox(model, ref);
        if (!b)
            return;
        kb.current = ref;
        setPointer({ ...center(b), silent: false, event, keyboard: true });
    };
    const keys = panel && {
        tabIndex: 0,
        role: 'group',
        'aria-roledescription': 'heatmap',
        'aria-label': 'Heatmap cells: arrow keys move between them, Enter pins one, Escape clears',
        style: { outline: 'none' },
        onFocus: (e) => {
            if (clickFocus.current || !e.currentTarget.matches(':focus-visible'))
                return;
            setRinged(true);
            const s = start();
            if (s)
                go(s, e.nativeEvent);
        },
        onBlur: () => {
            setRinged(false);
            setPointer(p => p?.keyboard ? null : p);
        },
        onKeyDown: (e) => {
            const step = STEPS[e.key];
            const cur = inView(hovered[0]);
            if (step) {
                e.preventDefault();
                // (the first key hovers where the keyboard starts)
                const next = cur ? stepCell(model, cur, step) : start();
                if (next)
                    go(next, e.nativeEvent);
            }
            else if (e.key === 'Enter' || e.key === ' ') {
                const b = cur && cellBox(model, cur);
                const r = b && hoverPoints(model, center(b));
                if (!r?.points.length)
                    return;
                e.preventDefault();
                click(r, e.nativeEvent);
            }
            else if (e.key === 'Escape') {
                // (not `preventDefault`: the hover dock's Escape unpins too)
                setPointer(null);
                if (!controlled)
                    setOwnPin(null);
            }
        },
    };
    const parts = [];
    const ring = (b, key, state, opacity) => (_jsxs("g", { className: `pltly-heatmap-cell pltly-heatmap-cell--${state}`, opacity: opacity, children: [_jsx("rect", { x: b.x - 2, y: b.y - 2, width: b.width + 4, height: b.height + 4, fill: "none", stroke: model.bgColor, strokeWidth: 4 }), _jsx("rect", { x: b.x - 2, y: b.y - 2, width: b.width + 4, height: b.height + 4, fill: "none", stroke: scene.font.color, strokeWidth: 2 })] }, key));
    const pinBox = pin ? cellBox(model, pin) : null;
    // (not a tap's: its cell is the click's, pinned or unpinned)
    if (!pointer?.silent)
        hovered.forEach(ref => {
            const b = sameCell(ref, pin) ? null : cellBox(model, ref);
            if (b)
                parts.push(ring(b, `c${ref.trace}-${ref.cell.join('-')}`, 'hover', pinBox ? 0.5 : undefined));
        });
    if (pinBox)
        parts.push(ring(pinBox, 'pin', 'pinned'));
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
    return (_jsxs("g", { ref: gRef, className: "pltly-hover", pointerEvents: "none", children: [keys && panel && (_jsx("rect", { ref: focusRef, className: "pltly-cells-focus", ...keys, x: panel.x - 2, y: panel.y - 2, width: panel.width + 4, height: panel.height + 4, rx: 3, fill: "none", stroke: ringed ? scene.font.color : 'none', strokeWidth: 1.5, strokeOpacity: 0.8 })), parts] }));
}
