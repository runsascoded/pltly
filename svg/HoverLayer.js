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
 *   browser takes as a scroll (`pointercancel`), or a second finger, clears it. `scrub: 'any'`: dragged any way (the
 *   page doesn't scroll under it: a non-passive `touchmove`), so the page scrolls only from outside the plot areas.
 * - touch, a long press (`touch: 'pan'`, `longPress`): a finger held still `LONG_PRESS_MS` (a pan hasn't taken it) scrubs
 *   from there, as `scrub`'s, in any direction (the page stays put), and it's no tap or click when it lifts. `loupe`
 *   draws what's under the finger, magnified, above it meanwhile. With `scrub` and `loupe`, a finger held still as long
 *   does the same, the loupe showing until it lifts; one that moves first scrubs without it.
 * - a click or tap on the plot area emits `onClick` with the points it hovers (a drag doesn't).
 *
 * Heatmap cells: the hovered one has an outline (a ring in the font color, cased in the background's, just outside
 * the cell; not a tap's), as has the pinned one (`pltly-heatmap-cell--pinned`; the hovered one's is fainter then). A click or tap
 * on a cell pins it (again unpins); Escape or a click elsewhere unpins, but on a plot area, a legend item or a colorbar
 * (`tapsChart`), or a control on the page (`keepsPin`). A tab stop over the panel takes the keyboard:
 * arrows step the hovered cell (`onHover`), Enter or Space clicks it, Escape clears. Other traces' hovered points in
 * such a figure have a mark (`pltly-point-mark`: a dot in the trace's color, cased in the background's), as have the
 * caller's pinned ones (`pinnedPoints`: the hover dock's). A heatmap's `hovercross`: while a mouse or the keyboard
 * hovers a cell, or a finger's on it (not after it lifts), else while a cell is pinned, the other cells are veiled, but
 * its row and / or column, which carry to the other panels on its axes as bands, the other traces' points there marked
 * (`pltly-point-mark--linked`); a hovered or pinned point there picks the column at it (`hoverCross`). Behind a
 * see-through plot (a themed one's), the casings, the veil, and the loupe, are the page's color (`backdrop.ts`), not
 * plotly's guess (white).
 *
 * A heatmap's picked rows and columns (with `hovercross`; `picks`, the layer's own or the caller's): a row from its band
 * of the y axis's labels (`pltly-pick--row`), a column from a panel under the heatmap on its x axis (a line's; `picks.ts`).
 * A mouse's hover over a row's band crosses it; a click picks the band alone (on a picked one: lets it go), Cmd / Ctrl
 * adds or takes out one, Shift picks the run from the last, and a drag the run it covers (with Cmd / Ctrl: added). A
 * finger's tap on a row's band adds or takes it out (a tap on the line is the line's), and a long press, then a drag,
 * adds the run (the page stays put); a swipe scrolls. The picks show in `hovercross`'s styles (`pickCross`: their
 * union, the rest veiled; a run widens as a whole), a hovered or pinned cross over them, without its own veil. Escape
 * or a tap off the chart lets them go.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { subplotAt } from './scene.js';
import { defaultMeasureText } from '../core/measure.js';
import { cellBox, cellsPanel, hoverChanged, hoverCross, hoverCrossAt, hoverPoints, middleCell, placedEventPoint, pointCenter, pointCrossAt, stepCell } from './hover.js';
import { bandAlong, normalPicks, pickAt, pickCross, pickRegionAt, pickRegions, pickWith, sameBand, samePicks } from './picks.js';
import { hoverLabels } from './hoverLabels.js';
import { SymbolShapes } from './LegendLayer.js';
import { TextAt } from './TextLines.js';
import { listenHoverDismiss } from '../interaction/hoverDismiss.js';
import { movedBeyondTap, pointOf, touchSequence } from '../interaction/tap.js';
import { sameCell, sameCells } from '../interaction/cells.js';
import { tapsChart, useOutsideDismiss } from '../interaction/useOutsideDismiss.js';
import { useBackdropColor } from './backdrop.js';
const STEPS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
const { abs, max, min } = Math;
/** ms a finger held still takes to become a scrub (`touch: 'pan'`), or to show the loupe (`touch: 'scrub'`) */
export const LONG_PRESS_MS = 350;
const UNZOOMED = { x: 1, y: 1 };
/** A stroke `w` px wide as drawn, magnified by `k`: thinner by it, or (each axis its own) not scaled with it */
const strokeAt = (w, k) => k.x === k.y ? { strokeWidth: w / k.x } : { strokeWidth: w, vectorEffect: 'non-scaling-stroke' };
/** px between the finger and the loupe's edge (a fingertip covers ~40) */
const LOUPE_GAP = 36;
/** `hovercross`: the bands' opacity (in the font's color), and the rails' (`outline`) */
const CROSS_BAND = 0.12;
const CROSS_RAIL = 0.8;
export function HoverLayer({ scene, data, measureText, onHover, onUnhover, onClick, onCellsChange, disableDismiss = false, unifiedHoverY, paused = false, scrub, longPress, loupe, pinnedCell, onPinnedCellChange, pinnedPoints, pinCells = true, picks, onPicksChange, onBandHover }) {
    const gRef = useRef(null);
    const [pointer, setPointer] = useState(null);
    // a long press's scrub under way (the loupe shows)
    const [pressing, setPressing] = useState(false);
    // (whether there's a loupe, apart from its options, which change with the scene)
    const withLoupe = !!loupe;
    // a finger down, moving the hover (a scrub, or a long press's)
    const [held, setHeld] = useState(false);
    const loupeClip = `pltly-loupe-${useId().replace(/:/g, '')}`;
    const model = scene.hover;
    const measure = useMemo(() => measureText ?? defaultMeasureText(), [measureText]);
    const result = useMemo(() => pointer && !paused ? hoverPoints(model, pointer) : null, [model, pointer, paused]);
    const labels = useMemo(() => result ? hoverLabels(result, model, measure, { unifiedHoverY }) : null, [result, model, measure, unifiedHoverY]);
    // Heatmap cells: the pinned one (the caller's, else the layer's own), the hovered ones, and the keyboard's last
    const [ownPin, setOwnPin] = useState(null);
    const controlled = pinnedCell !== undefined;
    const pin = controlled ? pinnedCell : ownPin;
    // (the pin a click asks for, from the one shown; kept, or asked of the caller)
    const pinRef = useRef(pin);
    pinRef.current = pin;
    const onPinRef = useRef(onPinnedCellChange);
    onPinRef.current = onPinnedCellChange;
    const setPin = useCallback((next) => {
        const prev = pinRef.current ?? null;
        if (prev === next || sameCell(prev, next))
            return;
        // (so a second call before the next render asks for nothing new)
        pinRef.current = next;
        if (!controlled)
            setOwnPin(next);
        onPinRef.current?.(next);
    }, [controlled]);
    // (only a pin it can change: its own, or the caller's with `onPinnedCellChange`)
    const pinsCells = !controlled || !!onPinnedCellChange;
    useOutsideDismiss(pinsCells && pin != null, () => setPin(null), (target, p) => tapsChart(gRef.current?.ownerSVGElement ?? null, target, p));
    // A heatmap's picked rows and columns: the caller's, else the layer's own; the row band a mouse hovers
    const [ownPicks, setOwnPicks] = useState(null);
    const picksKept = picks !== undefined;
    const shownPicks = picksKept ? normalPicks(picks) : ownPicks;
    const picksKey = shownPicks ? JSON.stringify(shownPicks) : '';
    const picksRef = useRef(shownPicks);
    picksRef.current = shownPicks;
    const onPicksRef = useRef(onPicksChange);
    onPicksRef.current = onPicksChange;
    const setPicks = useCallback((to) => {
        const next = normalPicks(to);
        if (samePicks(picksRef.current, next))
            return;
        picksRef.current = next;
        if (!picksKept)
            setOwnPicks(next);
        onPicksRef.current?.(next);
    }, [picksKept]);
    const rowRegions = useMemo(() => pickRegions(model).filter(r => r.part === 'row'), [model]);
    // (presses pick: there's somewhere to, and the picks are the layer's own or the caller's with `onPicksChange`)
    const picking = pinCells && (!picksKept || !!onPicksChange) && pickRegions(model).length > 0;
    const pickingRef = useRef(picking);
    pickingRef.current = picking;
    useOutsideDismiss(picking && shownPicks !== null, () => setPicks(null), (target, p) => tapsChart(gRef.current?.ownerSVGElement ?? null, target, p));
    const [rowHover, setRowHover] = useState(null);
    const hovered = result?.points.flatMap(p => p.cell && p.trace.kind === 'heatmap' ? [{ trace: p.trace.index, cell: p.cell }] : []) ?? [];
    // (the app's: the hovered cell outlined, and the pin, as they change)
    const shown = useRef({ hovered: null, pinned: null });
    const shownHover = pointer?.silent ? null : hovered[0] ?? null;
    useEffect(() => {
        const next = { hovered: shownHover, pinned: pin ?? null };
        if (sameCells(shown.current, next))
            return;
        shown.current = next;
        onCellsChange?.(next);
    });
    const panel = useMemo(() => cellsPanel(model), [model]);
    // the casings' color, and the loupe's ground: the plot's background, or the page's behind a see-through plot
    const backdrop = useBackdropColor(gRef, !!model.seeThrough && (panel !== null || pinnedPoints !== undefined || !!loupe));
    const bg = backdrop ?? model.bgColor;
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
            if (pinsCells)
                setPin(sameCell(pinRef.current ?? null, ref) ? null : ref);
            kb.current = ref;
            if (event.type === 'click' && focusRef.current && document.activeElement !== focusRef.current) {
                clickFocus.current = true;
                focusRef.current.focus({ preventScroll: true });
                clickFocus.current = false;
            }
        }
        onClick?.({ points: toEvent(r), event, xvals: [r.xval], yvals: [r.yval] });
    };
    const handlers = useRef({ onHover, onUnhover, click, toEvent, setPicks });
    handlers.current = { onHover, onUnhover, click, toEvent, setPicks };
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
        const onPointer = (e) => {
            touchLast = e.pointerType === 'touch';
            if (e.type === 'pointerdown')
                noClick = false;
        };
        const onMove = (e) => {
            if (touchLast)
                return;
            const p = { x: e.clientX, y: e.clientY };
            if (onPlotArea(e.target, p))
                setPointer({ ...local(p), silent: false, event: e });
            else
                setPointer(null);
            // (a row's band of the y axis's labels)
            const band = pickingRef.current && e.target.closest?.('.pltly-pick--row') ? pickAt(sceneRef.current.hover, local(p)) : null;
            setRowHover(b => sameBand(b, band) ? b : band);
        };
        const onLeave = () => {
            if (!touchLast) {
                setPointer(null);
                setRowHover(null);
            }
        };
        // touch: a tap on the plot area hovers at its start point (plotly: dragElement → clickFn → Fx.click); never after
        // two fingers, wherever one lifts
        const touches = touchSequence();
        const onTouchStart = (e) => {
            if (e.touches.length === 1)
                pressed = false;
            const p = pointOf(e);
            touches.down(e, onPlotArea(e.target, p) ? p : null);
        };
        // (a long press's scrub, ended: no tap)
        let pressed = false;
        // (a scrub, ended: not the click a browser may send after it, which comes before the next press)
        let noClick = false;
        const onTouchEnd = (e) => {
            const seq = touches.up(e);
            if (pressed) {
                if (!e.touches.length)
                    pressed = false;
                return;
            }
            if (seq?.start && !seq.multi && !movedBeyondTap(seq.start, seq.end))
                setPointer({ ...local(seq.start), silent: true, event: e });
        };
        let mouseDown = null;
        // (a mouse drag after a scrub is no scrub)
        const onMouseDown = (e) => {
            mouseDown = pointOf(e);
            scrubbed = false;
            // (no text selection: a drag, or Shift-click, picks)
            if (pickingRef.current && pickAt(sceneRef.current.hover, local(mouseDown)))
                e.preventDefault();
        };
        const onPlotClick = (e) => {
            const p = { x: e.clientX, y: e.clientY };
            if (!onPlotArea(e.target, p) || movedBeyondTap(mouseDown, p) || noClick)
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
        // a long press: its timer, until it scrubs or the finger moves past a tap's reach (a pan, or a scroll); `touch:
        // 'pan'`'s, or (`scrub` with a `loupe`) one that shows the loupe
        let hold;
        const claim = longPress;
        const loupeHold = !!scrub && withLoupe;
        const endPress = () => {
            clearTimeout(hold);
            hold = undefined;
            setPressing(false);
        };
        const onFingerDown = (e) => {
            if (e.pointerType !== 'touch')
                return;
            fingers++;
            if (fingers > 1) {
                // (two fingers pan and pinch: no hover)
                if (finger)
                    setPointer(null);
                finger = null;
                setHeld(false);
                endPress();
                scrubbing = scrubbed = false;
                return;
            }
            scrubbed = false;
            const p = { x: e.clientX, y: e.clientY };
            finger = onPlotArea(e.target, p) ? { id: e.pointerId, start: p, at: p } : null;
            if (!finger || !(claim || loupeHold))
                return;
            if (claim && claim.current?.id !== e.pointerId)
                claim.current = { id: e.pointerId, by: null };
            const f = finger;
            clearTimeout(hold);
            hold = setTimeout(() => {
                hold = undefined;
                const c = claim?.current;
                // (a pan has it)
                if (finger !== f || (c?.id === f.id && c.by))
                    return;
                if (c?.id === f.id)
                    c.by = 'scrub';
                scrubbing = scrubbed = pressed = true;
                setPressing(true);
                setHeld(true);
                setPointer({ ...local(f.at), silent: false, event: e, touch: true });
            }, LONG_PRESS_MS);
        };
        const onFingerMove = (e) => {
            if (!finger || e.pointerId !== finger.id)
                return;
            const p = { x: e.clientX, y: e.clientY };
            finger.at = p;
            if (claim) {
                // (before the long press: past a tap's reach, it's a pan or a scroll)
                if (!scrubbing) {
                    if (movedBeyondTap(finger.start, p)) {
                        endPress();
                        finger = null;
                    }
                    return;
                }
            }
            else {
                // (past a tap's reach first: a scrub, or a scroll, with no loupe)
                if (hold !== undefined && movedBeyondTap(finger.start, p)) {
                    clearTimeout(hold);
                    hold = undefined;
                }
                // (mostly vertical is the browser's: a scroll, then `pointercancel`; unless `scrub: 'any'`, or a long press)
                if (!scrubbing && scrub === 'sideways' && abs(p.x - finger.start.x) < abs(p.y - finger.start.y))
                    return;
            }
            scrubbing = scrubbed = true;
            setHeld(true);
            setPointer({ ...local(p), silent: false, event: e, touch: true });
        };
        const onFingerUp = (e) => {
            if (e.pointerType !== 'touch')
                return;
            fingers = max(0, fingers - 1);
            if (!finger || e.pointerId !== finger.id)
                return;
            // (a scrub, ended: no click, though the browser may send one after a short one)
            if (scrubbing && (claim || pressed || movedBeyondTap(finger.start, { x: e.clientX, y: e.clientY })))
                noClick = true;
            setHeld(false);
            endPress();
            if (e.type === 'pointercancel' && scrubbing) {
                setPointer(null);
                scrubbed = false;
            }
            finger = null;
            scrubbing = false;
        };
        let pick = null;
        let pickHold;
        // (Shift-click's run starts here: the last band clicked, tapped, or a run began at)
        let anchor = null;
        const runTo = (e) => {
            const pk = pick;
            const b = bandAlong(sceneRef.current.hover, pk.band.trace, pk.band.part, local({ x: e.clientX, y: e.clientY }));
            if (b)
                handlers.current.setPicks(pickWith(pk.base, b, { how: 'run', from: pk.band.index, add: pk.add }));
        };
        const onPickDown = (e) => {
            clearTimeout(pickHold);
            pick = null;
            if (!pickingRef.current || e.button !== 0 || !e.isPrimary)
                return;
            const start = { x: e.clientX, y: e.clientY };
            const band = pickAt(sceneRef.current.hover, local(start));
            if (!band)
                return;
            const mouse = e.pointerType !== 'touch';
            const pk = { id: e.pointerId, mouse, start, band, base: picksRef.current, add: mouse ? e.metaKey || e.ctrlKey : true, dragging: false, held: false };
            pick = pk;
            if (mouse)
                return;
            pickHold = setTimeout(() => {
                if (pick !== pk)
                    return;
                // (a long press: the finger picks, not scrubs, and its lift is no tap or click)
                pk.held = pk.dragging = true;
                pressed = noClick = true;
                finger = null;
                scrubbing = false;
                setHeld(false);
                setPointer(null);
                anchor = band;
                handlers.current.setPicks(pickWith(pk.base, band, { how: 'run', from: band.index, add: true }));
            }, LONG_PRESS_MS);
        };
        const onPickMove = (e) => {
            if (!pick || e.pointerId !== pick.id)
                return;
            const p = { x: e.clientX, y: e.clientY };
            if (pick.mouse) {
                if (!pick.dragging && movedBeyondTap(pick.start, p)) {
                    pick.dragging = true;
                    anchor = pick.band;
                }
                if (pick.dragging)
                    runTo(e);
            }
            else if (pick.held)
                runTo(e);
            // (before the long press: past a tap's reach, it's a scroll, or a scrub)
            else if (movedBeyondTap(pick.start, p)) {
                clearTimeout(pickHold);
                pick = null;
            }
        };
        const onPickUp = (e) => {
            if (!pick || e.pointerId !== pick.id)
                return;
            clearTimeout(pickHold);
            const pk = pick;
            pick = null;
            if (e.type === 'pointercancel' || pk.dragging || movedBeyondTap(pk.start, { x: e.clientX, y: e.clientY }))
                return;
            const { band } = pk;
            let how = { how: 'toggle' };
            if (pk.mouse) {
                how = e.shiftKey && anchor && anchor.trace === band.trace && anchor.part === band.part ? { how: 'run', from: anchor.index }
                    : e.metaKey || e.ctrlKey ? { how: 'toggle' } : { how: 'click' };
                // (a tap on the line is the line's: the hover dock pins its point)
            }
            else if (band.part !== 'row')
                return;
            if (how.how !== 'run')
                anchor = band;
            handlers.current.setPicks(pickWith(picksRef.current, band, how));
        };
        // a long press's scrub (`touch: 'pan'`'s, or the loupe's), or `scrub: 'any'`'s, or a long press's pick: the page
        // doesn't scroll under it (a non-passive `touchmove`, from the first; `touch-action` is `pan-y`, and Chrome ignores
        // it inside an `<svg>`), and no menu opens
        const own = !!claim || scrub === 'any' || picking || loupeHold;
        const onPressMove = (e) => { if ((scrubbing || pick?.held) && e.cancelable)
            e.preventDefault(); };
        const onContextMenu = (e) => { if (finger || pick)
            e.preventDefault(); };
        const style = svg.style;
        const [callout, select] = [style.getPropertyValue('-webkit-touch-callout'), style.getPropertyValue('user-select')];
        if (own) {
            style.setProperty('-webkit-touch-callout', 'none');
            style.setProperty('user-select', 'none');
            svg.addEventListener('touchmove', onPressMove, { passive: false });
            svg.addEventListener('contextmenu', onContextMenu);
        }
        if (scrub || claim) {
            svg.addEventListener('pointerdown', onFingerDown);
            document.addEventListener('pointermove', onFingerMove);
            document.addEventListener('pointerup', onFingerUp);
            document.addEventListener('pointercancel', onFingerUp);
        }
        if (picking) {
            svg.addEventListener('pointerdown', onPickDown);
            document.addEventListener('pointermove', onPickMove);
            document.addEventListener('pointerup', onPickUp);
            document.addEventListener('pointercancel', onPickUp);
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
            svg.removeEventListener('touchmove', onPressMove);
            svg.removeEventListener('contextmenu', onContextMenu);
            svg.removeEventListener('pointerdown', onPickDown);
            document.removeEventListener('pointermove', onPickMove);
            document.removeEventListener('pointerup', onPickUp);
            document.removeEventListener('pointercancel', onPickUp);
            clearTimeout(pickHold);
            if (own) {
                style.setProperty('-webkit-touch-callout', callout);
                style.setProperty('user-select', select);
            }
            endPress();
            stopDismiss?.();
        };
    }, [disableDismiss, scrub, longPress, picking, withLoupe]);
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
                if (pinsCells)
                    setPin(null);
            }
        },
    };
    const parts = [];
    // (`k`: drawn magnified by it, as in the loupe, at the same px)
    const ring = (b, key, state, opacity, k = UNZOOMED) => {
        const box = { x: b.x - 2 / k.x, y: b.y - 2 / k.y, width: b.width + 4 / k.x, height: b.height + 4 / k.y };
        return (_jsxs("g", { className: `pltly-heatmap-cell pltly-heatmap-cell--${state}`, opacity: opacity, children: [_jsx("rect", { ...box, fill: "none", stroke: bg, ...strokeAt(4, k) }), _jsx("rect", { ...box, fill: "none", stroke: scene.font.color, ...strokeAt(2, k) })] }, key));
    };
    // Points' marks: the caller's pinned ones, and (in a figure with cells, as they have rings, or with the caller's pin)
    // the hovered ones (not a tap's: its point is the click's)
    const marked = (refs) => refs.flatMap(ref => {
        const c = pointCenter(model, ref);
        return c ? [{ ...c, key: `${ref.trace}-${ref.index}` }] : [];
    });
    const pinMarks = marked(pinnedPoints ?? []);
    const hoverMarks = (pinnedPoints === undefined && !panel) || pointer?.silent ? [] : marked((result?.points ?? []).flatMap(p => p.index === null || pinnedPoints?.some(r => r.trace === p.trace.index && r.index === p.index) ? [] : [{ trace: p.trace.index, index: p.index }]));
    // (round as drawn: an ellipse where the loupe magnifies each axis its own)
    const disc = (x, y, r, fill, k) => k.x === k.y
        ? _jsx("circle", { cx: x, cy: y, r: r / k.x, fill: fill })
        : _jsx("ellipse", { cx: x, cy: y, rx: r / k.x, ry: r / k.y, fill: fill });
    const dot = (m, state, opacity, k = UNZOOMED) => (_jsxs("g", { className: `pltly-point-mark pltly-point-mark--${state}`, opacity: opacity, children: [disc(m.x, m.y, 4.5, bg, k), disc(m.x, m.y, 3, m.color, k)] }, `${state}${m.key}`));
    const pinBox = pin ? cellBox(model, pin) : null;
    const faint = pinBox || pinMarks.length ? 0.5 : undefined;
    // the picks' cross (by their indices: the caller's may be new arrays each render)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const picked = useMemo(() => pickCross(model, shownPicks), [model, picksKey]);
    const pickedEl = useMemo(() => picked && crossEl(picked, 'picks', bg, scene.font.color), [picked, bg, scene.font.color]);
    // `hovercross`: at a mouse's or the keyboard's hover, or a finger's while it's down (not a tap's), or a row's band of
    // the y axis's labels, else at the pinned cell or point; over the picks, without a veil of its own
    const draw = picked ? { veil: false, cells: true } : {};
    const liveAt = pointer && !pointer.silent && (!pointer.touch || held) ? hoverCrossAt(result) : null;
    const live = liveAt ? hoverCross(model, liveAt, draw) : rowHover ? hoverCross(model, { heatmap: rowHover.trace, row: rowHover.index }, draw) : null;
    const cross = live ?? hoverCross(model, pin ? { cell: pin } : pinnedPoints?.length ? pointCrossAt(model, pinnedPoints[0]) : null, draw);
    // the row or column hovered on its own: a row's band, or the column at a hovered point of a panel under the heatmap
    const lineRegion = liveAt && 'x' in liveAt && pointer ? pickRegionAt(model, pointer) : null;
    const hoverBand = rowHover ?? (lineRegion?.part === 'column' && liveAt && 'x' in liveAt ? bandAlong(model, lineRegion.trace, 'column', { x: lineRegion.box.x + liveAt.x, y: 0 }, false) : null);
    const bandShown = useRef(null);
    const onBandRef = useRef(onBandHover);
    onBandRef.current = onBandHover;
    useEffect(() => {
        if (sameBand(bandShown.current, hoverBand))
            return;
        bandShown.current = hoverBand;
        onBandRef.current?.(hoverBand);
    });
    // (the other traces' points in its column: a dot, as a hovered point's, but those marked already)
    const crossMarks = marked((cross?.points ?? []).filter(r => ![...hoverMarks, ...pinMarks].some(m => m.key === `${r.trace}-${r.index}`)));
    const crossed = cross && crossEl(cross, 'cross', bg, scene.font.color);
    if (pickedEl)
        parts.push(pickedEl);
    if (crossed)
        parts.push(crossed);
    crossMarks.forEach(m => parts.push(dot(m, 'linked')));
    // (not a tap's: its cell is the click's, pinned or unpinned)
    if (!pointer?.silent)
        hovered.forEach(ref => {
            const b = sameCell(ref, pin) ? null : cellBox(model, ref);
            if (b)
                parts.push(ring(b, `c${ref.trace}-${ref.cell.join('-')}`, 'hover', faint));
        });
    if (pinBox)
        parts.push(ring(pinBox, 'pin', 'pinned'));
    hoverMarks.forEach(m => parts.push(dot(m, 'hover', faint)));
    pinMarks.forEach(m => parts.push(dot(m, 'pinned')));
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
    return (_jsxs("g", { ref: gRef, className: "pltly-hover", pointerEvents: "none", children: [picking && rowRegions.map(r => (_jsx("rect", { className: "pltly-pick pltly-pick--row", x: r.box.x, y: r.box.y, width: r.box.width, height: r.box.height, fill: "transparent", pointerEvents: "all", style: { cursor: 'pointer' } }, `pick${r.trace}`))), keys && panel && (_jsx("rect", { ref: focusRef, className: "pltly-cells-focus", ...keys, x: panel.x - 2, y: panel.y - 2, width: panel.width + 4, height: panel.height + 4, rx: 3, fill: "none", stroke: ringed ? scene.font.color : 'none', strokeWidth: 1.5, strokeOpacity: 0.8 })), parts, pressing && loupe && pointer && !pointer.silent && (_jsx(Loupe, { at: pointer, opts: loupe, clipId: loupeClip, scene: scene, bg: bg, children: k => [
                    ...hovered.flatMap(ref => {
                        const b = cellBox(model, ref);
                        return b ? [ring(b, `c${ref.trace}-${ref.cell.join('-')}`, 'hover', undefined, k)] : [];
                    }),
                    ...hoverMarks.map(m => dot(m, 'hover', undefined, k)),
                    ...crossMarks.map(m => dot(m, 'linked', undefined, k)),
                    ...pinMarks.map(m => dot(m, 'pinned', undefined, k)),
                ] }))] }));
}
/** A `hovercross` (the picks', `key` `'picks'`, or a hover's or pin's, `'cross'`): its veil (in the backdrop's color),
 *  cells, rails and bands (in the font's) */
function crossEl(cross, key, bg, color) {
    return (_jsxs("g", { className: key === 'picks' ? 'pltly-heatmap-picks' : 'pltly-heatmap-cross', children: [cross.veil.map((b, i) => _jsx("rect", { className: "pltly-heatmap-cross-veil", x: b.x, y: b.y, width: b.width, height: b.height, fill: bg, fillOpacity: b.opacity }, `v${i}`)), cross.cells.length > 0 && (_jsx("g", { className: "pltly-heatmap-cross-cells", shapeRendering: "crispEdges", children: cross.cells.map((b, i) => _jsx("rect", { className: `pltly-heatmap-cross-${b.part}`, x: b.x, y: b.y, width: b.width, height: b.height, fill: b.color }, i)) })), cross.rails.map((l, i) => _jsx("line", { className: "pltly-heatmap-cross-rail", x1: l.x1, y1: l.y1, x2: l.x2, y2: l.y2, stroke: color, strokeOpacity: CROSS_RAIL, strokeWidth: l.width }, `r${i}`)), cross.bands.map((b, i) => _jsx("rect", { className: "pltly-heatmap-cross-band", x: b.x, y: b.y, width: b.width, height: b.height, fill: color, fillOpacity: CROSS_BAND }, `b${i}`))] }, key));
}
/** The loupe: the marks around `at`, magnified, in a circle above it (beside it, without room above), on the plot's
 *  background; `children` (drawn at its magnification `k`) over them: the hovered cell's ring, and points' marks (a
 *  heatmap's cells as they are, at their own edges and colors: no `hovercross`) */
function Loupe({ at, opts, clipId, scene, bg, children }) {
    const { size = 96, zoom = 2.5, marksId, cells } = opts;
    const k = typeof zoom === 'number' ? { x: zoom, y: zoom } : zoom;
    const r = size / 2;
    const { x, y } = at;
    let [cx, cy] = [min(max(x, r), scene.width - r), y - LOUPE_GAP - r];
    if (cy < r)
        [cx, cy] = [x + (x > scene.width / 2 ? -1 : 1) * (LOUPE_GAP + r), min(max(y, r), scene.height - r)];
    return (_jsxs("g", { className: "pltly-loupe", transform: `translate(${cx},${cy})`, children: [_jsx("clipPath", { id: clipId, children: _jsx("circle", { r: r }) }), _jsxs("g", { clipPath: `url(#${clipId})`, children: [_jsx("circle", { r: r, fill: scene.plotBg }), cells?.(at, k, size), _jsxs("g", { transform: `scale(${k.x === k.y ? k.x : `${k.x},${k.y}`}) translate(${-x},${-y})`, children: [_jsx("use", { href: `#${marksId}` }), children(k)] })] }), _jsx("circle", { r: r, fill: "none", stroke: bg, strokeWidth: 4 }), _jsx("circle", { r: r, fill: "none", stroke: scene.font.color, strokeWidth: 1.5 })] }));
}
