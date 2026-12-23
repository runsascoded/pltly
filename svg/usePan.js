/**
 * `<SvgPlot>`'s drags on the plot area (`dragAxes` names the axes they move): `dragmode: 'pan'` pans, previewing each
 * move; `'zoom'` (plotly's default) draws plotly's zoom box and zooms to it (`zoomBox`). `onRelayout` gets plotly's
 * update at the end. As with a truthy plotly `uirevision`, an axis's panned or zoomed range stays until its
 * `uirevision` (default `layout.uirevision`), `range` or `autorange` changes (`panKeys`). A double-click is plotly's
 * default `'reset+autosize'`: after a pan or zoom, back to the layout's ranges (`'xaxis.range': [a, b]`, or
 * `'xaxis.autorange': true` for an axis the layout doesn't give one); else autorange (`'xaxis.autorange': true`).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { AXIS_KEYS, dragAxes, dragMode, keptRanges, panKeys, panRange, relayoutUpdate, zoomBox, zoomRanges } from './pan.js';
import { layoutRange } from './scene.js';
/** plotly pans and zooms from the first px of movement (`dragbox`'s `minDrag: 1`; `zoomBox` has the zoom's
 *  thresholds). */
const MIN_DRAG = 1;
function withRanges(layout, ranges) {
    const out = { ...layout };
    for (const [id, range] of Object.entries(ranges)) {
        const k = AXIS_KEYS[id];
        out[k] = range === 'auto' ? { ...layout[k], range: undefined, autorange: true } : { ...layout[k], range, autorange: false };
    }
    return out;
}
/** The layout to draw (`layout`, with any pan's or zoom's ranges), whether a drag is under way, and a zoom drag's
 *  box. `sceneRef` holds the last scene drawn: drags start from its ranges and plot area. Touch drags pan or zoom
 *  only with `touchDrag`; otherwise a swipe over the plot scrolls the page. */
export function usePan(ref, layout, sceneRef, onRelayout, doubleClick = 'reset+autosize', touchDrag = false) {
    const axes = dragAxes(layout).join();
    const mode = dragMode(layout);
    const keys = panKeys(layout);
    const keysStr = JSON.stringify(keys);
    const [kept, setKept] = useState(null);
    const [dragged, setDragged] = useState(null);
    const [zoom, setZoom] = useState(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const stillKept = useMemo(() => keptRanges(kept, keys), [kept, keysStr]);
    const ranges = dragged ?? stillKept;
    const view = useMemo(() => ranges ? withRanges(layout, ranges) : layout, [layout, ranges]);
    const live = useRef({ keys, stillKept, layout, onRelayout });
    live.current = { keys, stillKept, layout, onRelayout };
    useEffect(() => {
        const el = ref.current;
        if (!el || !axes)
            return;
        const ids = axes.split(',');
        const x = ids.includes('x');
        const y = ids.some(id => id !== 'x');
        const cursor = mode === 'zoom' ? 'crosshair' : x && y ? 'move' : x ? 'ew-resize' : 'ns-resize';
        /** The scene, if `e` is over its plot area (not the legend or an annotation). */
        const inPlot = (e) => {
            const scene = sceneRef.current;
            const svg = el.querySelector('svg');
            const t = e.target;
            if (!scene || !svg || !t || !svg.contains(t) || t.closest('.pltly-legend, .pltly-annotation'))
                return null;
            const r = svg.getBoundingClientRect();
            const [px, py] = [e.clientX - r.left, e.clientY - r.top];
            const { plot } = scene;
            return px >= plot.x && px <= plot.x + plot.width && py >= plot.y && py <= plot.y + plot.height ? scene : null;
        };
        const onHover = (e) => { el.style.cursor = inPlot(e) ? cursor : ''; };
        const onLeave = () => { el.style.cursor = ''; };
        // no text selection (not on `pointerdown`: that would suppress the `mousedown` / `click` hover listens to)
        const onMouseDown = (e) => { if (e.button === 0 && inPlot(e))
            e.preventDefault(); };
        const onPointerDown = (down) => {
            const scene = down.button === 0 && (touchDrag || down.pointerType !== 'touch') ? inPlot(down) : null;
            if (!scene)
                return;
            const base = { x: scene.xaxis.range, y: scene.yaxis.range, ...scene.yaxis2 && { y2: scene.yaxis2.range } };
            const at = (e) => {
                const out = {};
                for (const id of ids) {
                    const b = base[id];
                    if (b)
                        out[id] = id === 'x' ? panRange(b, id, e.clientX - down.clientX, scene.plot.width) : panRange(b, id, e.clientY - down.clientY, scene.plot.height);
                }
                return out;
            };
            const types = { x: scene.xaxis.type, y: scene.yaxis.type, y2: scene.yaxis2?.type ?? 'linear' };
            const asLayout = (r) => Object.fromEntries(Object.entries(r).map(([id, range]) => [id, layoutRange({ range, type: types[id] })]));
            /** Keeps `ranges` (over what's kept already: a zoom along x keeps an earlier zoom's y), and tells the app. */
            const keep = (ranges) => {
                if (!Object.keys(ranges).length)
                    return;
                const { keys, stillKept, onRelayout } = live.current;
                setKept({ keys, ranges: { ...stillKept, ...asLayout(ranges) } });
                onRelayout?.(relayoutUpdate(ranges, types));
            };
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
                const { plot } = scene;
                const local = (e) => [e.clientX - r.left - plot.x, e.clientY - r.top - plot.y];
                const start = local(down);
                const size = [plot.width, plot.height];
                let box = null;
                listen(e => {
                    if (!box && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < MIN_DRAG)
                        return;
                    box = zoomBox(start, local(e), size, x, y);
                    setZoom({ box, start });
                }, e => {
                    if (!box)
                        return;
                    setZoom(null);
                    if (e.type === 'pointerup')
                        keep(zoomRanges(zoomBox(start, local(e), size, x, y), base, ids, size));
                });
                return;
            }
            let moved = false;
            const onMove = (e) => {
                if (!moved && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < MIN_DRAG)
                    return;
                moved = true;
                setDragged(asLayout(at(e)));
            };
            const onEnd = (e) => {
                if (!moved)
                    return;
                setDragged(null);
                if (e.type === 'pointerup')
                    keep(at(e));
            };
            listen(onMove, onEnd);
        };
        // plotly's `doubleClick` (default `'reset+autosize'`: after a pan or zoom, back to the layout's ranges; else autorange)
        const onDoubleClick = (e) => {
            if (!inPlot(e))
                return;
            const { keys, stillKept, layout, onRelayout } = live.current;
            // plotly relayouts with nothing (`plotly_relayout` gets `{}`)
            if (!doubleClick)
                return onRelayout?.({});
            const panned = ids.some(id => stillKept?.[id] !== undefined && stillKept[id] !== 'auto');
            const reset = doubleClick === 'reset' || (doubleClick === 'reset+autosize' && panned);
            const update = {};
            const autoranged = {};
            for (const id of ids) {
                const k = AXIS_KEYS[id];
                const range = layout[k]?.range;
                if (reset && range)
                    update[`${k}.range`] = [range[0], range[1]];
                else {
                    update[`${k}.autorange`] = true;
                    if (range)
                        autoranged[id] = 'auto';
                }
            }
            setKept(reset || !Object.keys(autoranged).length ? null : { keys, ranges: autoranged });
            onRelayout?.(update);
        };
        // with `touchDrag`, touch drags pan / zoom instead of scrolling the page (as plotly's do)
        const touchAction = el.style.touchAction;
        if (touchDrag)
            el.style.touchAction = 'none';
        el.addEventListener('mousemove', onHover);
        el.addEventListener('mouseleave', onLeave);
        el.addEventListener('mousedown', onMouseDown);
        el.addEventListener('pointerdown', onPointerDown);
        el.addEventListener('dblclick', onDoubleClick);
        return () => {
            el.style.touchAction = touchAction;
            el.style.cursor = '';
            el.removeEventListener('mousemove', onHover);
            el.removeEventListener('mouseleave', onLeave);
            el.removeEventListener('mousedown', onMouseDown);
            el.removeEventListener('pointerdown', onPointerDown);
            el.removeEventListener('dblclick', onDoubleClick);
        };
    }, [ref, sceneRef, axes, mode, doubleClick, touchDrag]);
    return { layout: view, dragging: dragged !== null || zoom !== null, zoom };
}
