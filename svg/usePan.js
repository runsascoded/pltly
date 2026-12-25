/**
 * `<SvgPlot>`'s drags on the plot area (`dragAxes` names the axes they move): `dragmode: 'pan'` pans, previewing each
 * move; `'zoom'` (plotly's default) draws plotly's zoom box and zooms to it (`zoomBox`). `onRelayout` gets plotly's
 * update at the end. As with a truthy plotly `uirevision`, an axis's panned or zoomed range stays until its
 * `uirevision` (default `layout.uirevision`), `range` or `autorange` changes (`panKeys`). A double-click is plotly's
 * default `'reset+autosize'`: after a pan or zoom, back to the layout's ranges (`'xaxis.range': [a, b]`, or
 * `'xaxis.autorange': true` for an axis the layout doesn't give one); else autorange (`'xaxis.autorange': true`).
 * With a controlled x range (`x`), x isn't kept: the drag asks for its range (`x.onChange`) and the axis shows
 * `x.range`, which has no range of its own to reset to (a double-click asks for `null`).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { AXIS_KEYS, dragAxes, dragMode, keptRanges, panKeys, panRange, pinchRange, relayoutUpdate, wheelZoom, zoomAbout, zoomAxes, zoomBox, zoomRanges } from './pan.js';
import { movedBeyondTap } from '../interaction/tap.js';
import { isValidRange, layoutRange, subplotAt } from './scene.js';
import { sameXRange, xRangeOf } from '../core/x-range.js';
/** plotly pans and zooms from the first px of movement (`dragbox`'s `minDrag: 1`; `zoomBox` has the zoom's
 *  thresholds). */
const MIN_DRAG = 1;
/** plotly `cartesian/constants.REDRAWDELAY`: a wheel zoom is done (and `onRelayout` told) this long (ms) after its
 *  last wheel event. */
const REDRAW_DELAY = 50;
/** Two taps this close in time (ms), each within the tap threshold of the other, are a double tap. */
const DOUBLE_TAP_MS = 300;
function withRanges(layout, ranges) {
    const out = { ...layout };
    // (each axis keeps its own attributes, so its own type)
    const axes = out;
    for (const [id, range] of Object.entries(ranges)) {
        const k = AXIS_KEYS[id];
        axes[k] = range === 'auto' ? { ...layout[k], range: undefined, autorange: true } : { ...layout[k], range, autorange: false };
    }
    return out;
}
/** The layout to draw (`layout`, with any pan's, zoom's, wheel zoom's or pinch's ranges), whether a drag (or wheel
 *  zoom, or pinch) is under way, and a zoom drag's box. `sceneRef` holds the last scene drawn: drags start from its
 *  ranges and plot area. Touch follows `touch`: one finger pans or zooms only with `'drag'`; with `'scrub'`, two
 *  fingers pan and pinch x, and a double tap is a double-click. */
export function usePan(ref, layout, sceneRef, { onRelayout, doubleClick = 'reset+autosize', touch = 'scroll', scrollZoom = false, x } = {}) {
    const axes = dragAxes(layout).join();
    const wheelAxes = scrollZoom ? zoomAxes(layout).join() : '';
    // (two fingers move x, whatever the `dragmode`)
    const pinchX = touch === 'scrub' && !layout.xaxis?.fixedrange;
    // a double-click resets what a drag, the wheel or a pinch can move
    const resetAxes = [...new Set([...dragAxes(layout), ...scrollZoom ? zoomAxes(layout) : [], ...pinchX ? ['x'] : []])].join();
    const mode = dragMode(layout);
    const keys = panKeys(layout);
    const keysStr = JSON.stringify(keys);
    const [kept, setKept] = useState(null);
    const [dragged, setDragged] = useState(null);
    const [zoom, setZoom] = useState(null);
    const controlled = !!x;
    const stillKept = useMemo(() => {
        const k = keptRanges(kept, keys);
        if (!controlled || !k?.x)
            return k;
        // (a controlled x shows `x.range`)
        const { x: _, ...rest } = k;
        return Object.keys(rest).length ? rest : null;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [kept, keysStr, controlled]);
    const ranges = dragged ?? stillKept;
    const view = useMemo(() => ranges ? withRanges(layout, ranges) : layout, [layout, ranges]);
    const live = useRef({ keys, stillKept, layout, onRelayout, x });
    live.current = { keys, stillKept, layout, onRelayout, x };
    useEffect(() => {
        const el = ref.current;
        if (!el || !resetAxes)
            return;
        const ids = axes ? axes.split(',') : [];
        const wheelIds = wheelAxes ? wheelAxes.split(',') : [];
        const resetIds = resetAxes.split(',');
        /** Asks for a controlled x range (`null`: autorange), unless it's the one shown. */
        const askX = (range) => {
            const { x } = live.current;
            if (x && range !== undefined && !sameXRange(x.range, range))
                x.onChange?.(range);
        };
        /** The scene, the plot area (panel) `e` is over (not the legend or an annotation), and the axes a drag there
         *  moves: x and the panel's y axes (plotly: each subplot's drag cover). */
        const inPlot = (e, axisIds = ids) => {
            const scene = sceneRef.current;
            const svg = el.querySelector('svg');
            const t = e.target;
            if (!scene || !svg || !t || !svg.contains(t) || t.closest('.pltly-legend, .pltly-annotation'))
                return null;
            const r = svg.getBoundingClientRect();
            const panel = subplotAt(scene, e.clientX - r.left, e.clientY - r.top);
            const pids = panel ? axisIds.filter(id => id === 'x' || panel.yaxes.includes(id)) : [];
            return panel && pids.length ? { scene, panel, pids, x: pids.includes('x'), y: pids.some(id => id !== 'x') } : null;
        };
        const onHover = (e) => {
            const hit = inPlot(e);
            el.style.cursor = !hit ? '' : mode === 'zoom' ? 'crosshair' : hit.x && hit.y ? 'move' : hit.x ? 'ew-resize' : 'ns-resize';
        };
        const onLeave = () => { el.style.cursor = ''; };
        // no text selection (not on `pointerdown`: that would suppress the `mousedown` / `click` hover listens to)
        const onMouseDown = (e) => { if (e.button === 0 && inPlot(e))
            e.preventDefault(); };
        /** The scene's axes' ranges, and their types. */
        const rangesOf = (scene) => ({ x: scene.xaxis.range, y: scene.yaxis.range, ...scene.yaxis2 && { y2: scene.yaxis2.range } });
        const typesOf = (scene) => ({ x: scene.xaxis.type, y: scene.yaxis.type, y2: scene.yaxis2?.type ?? 'linear' });
        const asLayout = (r, types) => Object.fromEntries(Object.entries(r).map(([id, range]) => [id, layoutRange({ range, type: types[id] })]));
        /** Keeps `ranges` (over what's kept already: a zoom along x keeps an earlier zoom's y), and tells the app. A
         *  controlled x isn't kept: the app gets the range it asks for. */
        const keep = (ranges, types) => {
            if (!Object.keys(ranges).length)
                return;
            const { keys, stillKept, onRelayout, x } = live.current;
            const { x: xr, ...rest } = ranges;
            setKept({ keys, ranges: { ...stillKept, ...asLayout(x ? rest : ranges, types) } });
            const update = relayoutUpdate(ranges, types);
            onRelayout?.(update);
            if (xr)
                askX(xRangeOf(update));
        };
        const onPointerDown = (down) => {
            const hit = ids.length && down.button === 0 && (touch === 'drag' || down.pointerType !== 'touch') ? inPlot(down) : null;
            if (!hit)
                return;
            const { scene, panel, pids, x, y } = hit;
            const base = rangesOf(scene);
            const at = (e) => {
                const out = {};
                for (const id of pids) {
                    const b = base[id];
                    if (b)
                        out[id] = id === 'x' ? panRange(b, id, e.clientX - down.clientX, panel.width) : panRange(b, id, e.clientY - down.clientY, panel.height);
                }
                return out;
            };
            const types = typesOf(scene);
            const listen = (onMove, onEnd) => {
                const end = (e) => {
                    document.removeEventListener('pointermove', onMove);
                    document.removeEventListener('pointerup', end);
                    document.removeEventListener('pointercancel', end);
                    onEnd(e);
                };
                document.addEventListener('pointermove', onMove);
                document.addEventListener('pointerup', end);
                document.addEventListener('pointercancel', end);
            };
            if (mode === 'zoom') {
                const r = el.querySelector('svg').getBoundingClientRect();
                const area = { x: panel.x, y: panel.y, width: panel.width, height: panel.height };
                const local = (e) => [e.clientX - r.left - area.x, e.clientY - r.top - area.y];
                const start = local(down);
                const size = [area.width, area.height];
                let box = null;
                listen(e => {
                    if (!box && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < MIN_DRAG)
                        return;
                    box = zoomBox(start, local(e), size, x, y);
                    setZoom({ box, start, area });
                }, e => {
                    if (!box)
                        return;
                    setZoom(null);
                    if (e.type === 'pointerup')
                        keep(zoomRanges(zoomBox(start, local(e), size, x, y), base, pids, size), types);
                });
                return;
            }
            let moved = false;
            const onMove = (e) => {
                if (!moved && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < MIN_DRAG)
                    return;
                moved = true;
                setDragged(asLayout(at(e), types));
            };
            const onEnd = (e) => {
                if (!moved)
                    return;
                setDragged(null);
                if (e.type === 'pointerup')
                    keep(at(e), types);
            };
            listen(onMove, onEnd);
        };
        // plotly `dragbox#zoomWheel`: each wheel event zooms the hovered panel's axes about the pointer, previewed; the zoom
        // is kept (and the app told) `REDRAW_DELAY` ms after the last one
        let wheel = null;
        const onWheel = (e) => {
            const hit = inPlot(e, wheelIds);
            if (!hit)
                return;
            e.preventDefault();
            const { scene, panel, pids } = hit;
            const r = el.querySelector('svg').getBoundingClientRect();
            const fx = (e.clientX - r.left - panel.x) / panel.width;
            const fy = (panel.y + panel.height - (e.clientY - r.top)) / panel.height;
            const zoom = wheelZoom(e.deltaY);
            // (zooms during one wheel gesture build on each other, before the scene redraws)
            const base = rangesOf(scene);
            const ranges = { ...wheel?.ranges };
            for (const id of pids) {
                const b = ranges[id] ?? base[id];
                if (b)
                    ranges[id] = zoomAbout(b, id === 'x' ? fx : fy, zoom);
            }
            const types = typesOf(scene);
            if (wheel)
                clearTimeout(wheel.timer);
            setDragged(asLayout(ranges, types));
            wheel = {
                ranges,
                timer: setTimeout(() => {
                    wheel = null;
                    setDragged(null);
                    keep(ranges, types);
                }, REDRAW_DELAY),
            };
        };
        // plotly's `doubleClick` (default `'reset+autosize'`: after a pan or zoom, back to the layout's ranges; else autorange)
        const resetAt = (e) => {
            const hit = inPlot(e, resetIds);
            if (!hit)
                return;
            const { pids } = hit;
            const { keys, stillKept, layout, onRelayout, x } = live.current;
            // plotly relayouts with nothing (`plotly_relayout` gets `{}`)
            if (!doubleClick)
                return onRelayout?.({});
            // (the panel's axes: plotly's `axList`.) A controlled x has no range to go back to, so it's moved unless it
            // autoranges (on the plotly backend, pltly clears its initial range, which plotly reads the same way).
            const moved = (id) => id === 'x' && x ? x.range !== null : stillKept?.[id] !== undefined && stillKept[id] !== 'auto';
            const panned = pids.some(moved);
            const reset = doubleClick === 'reset' || (doubleClick === 'reset+autosize' && panned);
            const update = {};
            const autoranged = {};
            for (const id of pids) {
                const k = AXIS_KEYS[id];
                const range = !(id === 'x' && x) && isValidRange(layout[k]?.range) ? layout[k].range : undefined;
                if (reset && range)
                    update[`${k}.range`] = [range[0], range[1]];
                else {
                    update[`${k}.autorange`] = true;
                    if (range)
                        autoranged[id] = 'auto';
                }
            }
            // other panels' axes keep their pans and zooms
            const others = Object.fromEntries(Object.entries(stillKept ?? {}).filter(([id]) => !pids.includes(id)));
            const next = reset ? others : { ...others, ...autoranged };
            setKept(Object.keys(next).length ? { keys, ranges: next } : null);
            onRelayout?.(update);
            if (pids.includes('x'))
                askX(null);
        };
        let ignoreDblclickUntil = 0;
        const onDoubleClick = (e) => {
            // (after a double tap pltly saw itself: the browser's `dblclick` for it, if any)
            if (performance.now() >= ignoreDblclickUntil)
                resetAt(e);
        };
        // `touch: 'scrub'`: two fingers pan and pinch x (`pinchRange`), previewed, kept when either lifts; a finger left
        // down does nothing more. Two taps on the plot area are a double-click.
        const touches = new Map();
        let pinch = null;
        let multi = false;
        let lastTap = null;
        const endTouch = (e) => {
            const t = touches.get(e.pointerId);
            if (!t)
                return;
            touches.delete(e.pointerId);
            if (pinch?.ids.includes(e.pointerId)) {
                const { range, types } = pinch;
                pinch = null;
                setDragged(null);
                if (range && e.type === 'pointerup')
                    keep({ x: range }, types);
            }
            if (!touches.size) {
                const tap = !multi && e.type === 'pointerup' && !movedBeyondTap(t.start, { x: e.clientX, y: e.clientY });
                multi = false;
                if (!tap)
                    return void (lastTap = null);
                const now = performance.now();
                if (lastTap && now - lastTap.t < DOUBLE_TAP_MS && !movedBeyondTap(lastTap.p, t.start)) {
                    lastTap = null;
                    ignoreDblclickUntil = now + 500;
                    resetAt(e);
                }
                else
                    lastTap = { t: now, p: t.start };
            }
        };
        const onTouchMove = (e) => {
            const t = touches.get(e.pointerId);
            if (!t)
                return;
            t.x = e.clientX;
            if (!pinch || !pinch.ids.includes(e.pointerId))
                return;
            const [a, b] = pinch.ids.map(id => touches.get(id).x - pinch.left);
            pinch.range = pinchRange(pinch.base, pinch.start, [a, b], pinch.panel.width);
            setDragged(asLayout({ x: pinch.range }, pinch.types));
        };
        const onTouchDown = (e) => {
            if (e.pointerType !== 'touch')
                return;
            const hit = inPlot(e, resetIds);
            if (!hit)
                return;
            touches.set(e.pointerId, { start: { x: e.clientX, y: e.clientY }, x: e.clientX });
            if (touches.size < 2)
                return;
            multi = true;
            lastTap = null;
            if (pinch || touches.size !== 2 || !pinchX)
                return;
            const { scene, panel } = hit;
            const ids = [...touches.keys()];
            const left = el.querySelector('svg').getBoundingClientRect().left + panel.x;
            pinch = { ids, start: [touches.get(ids[0]).x - left, touches.get(ids[1]).x - left], base: scene.xaxis.range, panel, left, types: typesOf(scene) };
        };
        // `'drag'`: touch drags pan / zoom instead of scrolling the page (as plotly's do). `'scrub'`: the browser keeps
        // vertical swipes (the page scrolls), and leaves pltly horizontal ones and two fingers
        const touchAction = el.style.touchAction;
        if (touch === 'drag')
            el.style.touchAction = 'none';
        else if (touch === 'scrub')
            el.style.touchAction = 'pan-y';
        if (ids.length) {
            el.addEventListener('mousemove', onHover);
            el.addEventListener('mouseleave', onLeave);
            el.addEventListener('mousedown', onMouseDown);
            el.addEventListener('pointerdown', onPointerDown);
        }
        el.addEventListener('dblclick', onDoubleClick);
        if (wheelIds.length)
            el.addEventListener('wheel', onWheel, { passive: false });
        if (touch === 'scrub') {
            el.addEventListener('pointerdown', onTouchDown);
            document.addEventListener('pointermove', onTouchMove);
            document.addEventListener('pointerup', endTouch);
            document.addEventListener('pointercancel', endTouch);
        }
        return () => {
            el.style.touchAction = touchAction;
            el.style.cursor = '';
            el.removeEventListener('mousemove', onHover);
            el.removeEventListener('mouseleave', onLeave);
            el.removeEventListener('mousedown', onMouseDown);
            el.removeEventListener('pointerdown', onPointerDown);
            el.removeEventListener('dblclick', onDoubleClick);
            el.removeEventListener('wheel', onWheel);
            if (wheel)
                clearTimeout(wheel.timer);
            el.removeEventListener('pointerdown', onTouchDown);
            document.removeEventListener('pointermove', onTouchMove);
            document.removeEventListener('pointerup', endTouch);
            document.removeEventListener('pointercancel', endTouch);
        };
    }, [ref, sceneRef, axes, wheelAxes, pinchX, resetAxes, mode, doubleClick, touch]);
    return { layout: view, dragging: dragged !== null || zoom !== null, zoom };
}
