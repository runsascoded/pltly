import { useCallback, useRef, useEffect } from 'react';
export const PLOTLY_LEGEND = { item: '.legend .traces', text: '.legendtext' };
export const SVG_LEGEND = { item: '.pltly-legend-item', text: 'text' };
/**
 * Make legend items drag-reorderable via pointer events.
 * After each render, call `handlers.onUpdate()` to re-attach listeners.
 *
 * The hook reads trace names from the items' text (`selectors`, plotly's legend by default) and
 * reports the new order via `onReorder` when a drag completes.
 */
export function useLegendDragReorder(plotRef, traceNames, onReorder, selectors = PLOTLY_LEGEND) {
    const listenersRef = useRef(null);
    const isDraggingRef = useRef(false);
    const styleEl = useRef(null);
    const cleanup = useCallback(() => {
        listenersRef.current?.abort();
        listenersRef.current = null;
    }, []);
    useEffect(() => {
        return () => {
            cleanup();
            if (styleEl.current) {
                styleEl.current.remove();
                styleEl.current = null;
            }
        };
    }, [cleanup]);
    const attach = useCallback(() => {
        cleanup();
        const container = plotRef.current;
        if (!container || !onReorder)
            return;
        const legendTraces = Array.from(container.querySelectorAll(selectors.item));
        if (legendTraces.length === 0)
            return;
        // Detect orientation: horizontal if all items share the same Y
        const rects = legendTraces.map(el => el.getBoundingClientRect());
        const isHorizontal = rects.length > 1 && rects.every(r => Math.abs(r.top - rects[0].top) < 5);
        // Inject grab cursor style (once)
        if (!styleEl.current) {
            styleEl.current = document.createElement('style');
            styleEl.current.textContent = `${selectors.item} { cursor: grab; }`;
            document.head.appendChild(styleEl.current);
        }
        // Build name→index map from current legend DOM order
        const legendNames = [];
        for (const traceEl of legendTraces) {
            const textEl = traceEl.querySelector(selectors.text);
            const name = textEl?.textContent?.trim() ?? '';
            legendNames.push(name);
        }
        const listeners = new AbortController();
        listenersRef.current = listeners;
        const { signal } = listeners;
        for (let i = 0; i < legendTraces.length; i++) {
            const traceEl = legendTraces[i];
            // Must not `preventDefault()`: canceling `pointerdown` suppresses the
            // `mousedown`/`mouseup` that Plotly's legend toggles listen for, so
            // clicks would do nothing.
            const onPointerDown = (startEvent) => {
                if (startEvent.button !== 0)
                    return;
                let hasMoved = false;
                let currentOrder = [...legendNames];
                const dragIdx = i;
                // Ghost: SVG clone in an absolutely positioned container
                const ghost = document.createElement('div');
                // Drop indicator
                const indicator = document.createElement('div');
                const prevOpacity = traceEl.style.opacity;
                // Deferred until the pointer moves, so a plain click has no visual side effects
                const startDrag = () => {
                    hasMoved = true;
                    isDraggingRef.current = true;
                    document.body.style.cursor = 'grabbing';
                    ghost.style.cssText = 'position:fixed;pointer-events:none;opacity:0.7;z-index:10000;';
                    const svgNs = 'http://www.w3.org/2000/svg';
                    const svg = document.createElementNS(svgNs, 'svg');
                    svg.setAttribute('width', String(rects[i].width));
                    svg.setAttribute('height', String(rects[i].height));
                    const clone = traceEl.cloneNode(true);
                    // Reset transform so the clone renders at (0,0) in its own SVG
                    const bbox = traceEl.getBBox?.();
                    if (bbox) {
                        clone.setAttribute('transform', `translate(${-bbox.x},${-bbox.y})`);
                    }
                    svg.appendChild(clone);
                    ghost.appendChild(svg);
                    document.body.appendChild(ghost);
                    // Dim original
                    traceEl.style.opacity = '0.3';
                    const [width, height] = isHorizontal ? ['2px', `${rects[0].height}px`] : [`${rects[0].width}px`, '2px'];
                    indicator.style.cssText = `position:fixed;width:${width};height:${height};background:#888;pointer-events:none;z-index:10000;`;
                    document.body.appendChild(indicator);
                };
                const onPointerMove = (e) => {
                    const pos = isHorizontal ? e.clientX : e.clientY;
                    if (!hasMoved && Math.hypot(e.clientX - startEvent.clientX, e.clientY - startEvent.clientY) > 5)
                        startDrag();
                    if (!hasMoved)
                        return;
                    // Position ghost
                    ghost.style.left = `${e.clientX - rects[i].width / 2}px`;
                    ghost.style.top = `${e.clientY - rects[i].height / 2}px`;
                    // Find insertion index from midpoints
                    let insertIdx = legendTraces.length;
                    for (let j = 0; j < legendTraces.length; j++) {
                        const r = legendTraces[j].getBoundingClientRect();
                        const mid = isHorizontal ? r.left + r.width / 2 : r.top + r.height / 2;
                        if (pos < mid) {
                            insertIdx = j;
                            break;
                        }
                    }
                    // Position indicator
                    if (insertIdx < legendTraces.length) {
                        const r = legendTraces[insertIdx].getBoundingClientRect();
                        if (isHorizontal) {
                            indicator.style.left = `${r.left - 1}px`;
                            indicator.style.top = `${r.top}px`;
                        }
                        else {
                            indicator.style.left = `${r.left}px`;
                            indicator.style.top = `${r.top - 1}px`;
                        }
                    }
                    else {
                        const r = legendTraces[legendTraces.length - 1].getBoundingClientRect();
                        if (isHorizontal) {
                            indicator.style.left = `${r.right - 1}px`;
                            indicator.style.top = `${r.top}px`;
                        }
                        else {
                            indicator.style.left = `${r.left}px`;
                            indicator.style.top = `${r.bottom - 1}px`;
                        }
                    }
                    // Compute new order
                    const newOrder = [...legendNames];
                    const [moved] = newOrder.splice(dragIdx, 1);
                    const target = insertIdx > dragIdx ? insertIdx - 1 : insertIdx;
                    newOrder.splice(target, 0, moved);
                    currentOrder = newOrder;
                };
                // `pointercancel` (the browser took the touch over, e.g. to scroll)
                // ends the gesture without reordering; no `pointerup` follows it.
                const onPointerEnd = (e) => {
                    document.removeEventListener('pointermove', onPointerMove);
                    document.removeEventListener('pointerup', onPointerEnd);
                    document.removeEventListener('pointercancel', onPointerEnd);
                    if (!hasMoved)
                        return;
                    ghost.remove();
                    indicator.remove();
                    traceEl.style.opacity = prevOpacity;
                    document.body.style.cursor = '';
                    if (e.type === 'pointerup') {
                        // Check if order actually changed
                        const changed = currentOrder.some((name, idx) => name !== legendNames[idx]);
                        if (changed) {
                            // Map legend names back to traceNames order
                            // (legend may show a subset or different names)
                            const validNames = currentOrder.filter(n => traceNames.includes(n));
                            if (validNames.length > 0)
                                onReorder(validNames);
                        }
                    }
                    // Delay clearing isDragging so click handlers can check it
                    setTimeout(() => { isDraggingRef.current = false; }, 0);
                };
                document.addEventListener('pointermove', onPointerMove);
                document.addEventListener('pointerup', onPointerEnd);
                document.addEventListener('pointercancel', onPointerEnd);
            };
            traceEl.addEventListener('pointerdown', onPointerDown, { signal });
            // Touch: a swipe along the legend reorders, one across it scrolls the
            // page. The first `touchmove` decides; leaving it uncanceled lets the
            // browser scroll (and send `pointercancel`). `touch-action` can't do
            // this: Chrome ignores it on elements inside an `<svg>`.
            let touchStart = null;
            let claimed = null;
            traceEl.addEventListener('touchstart', e => {
                touchStart = e.touches.length === 1 ? e.touches[0] : null;
                claimed = null;
            }, { signal, passive: true });
            traceEl.addEventListener('touchmove', e => {
                if (!touchStart)
                    return;
                if (claimed === null) {
                    const dx = Math.abs(e.touches[0].clientX - touchStart.clientX);
                    const dy = Math.abs(e.touches[0].clientY - touchStart.clientY);
                    claimed = isHorizontal ? dx > dy : dy > dx;
                }
                if (claimed && e.cancelable)
                    e.preventDefault();
            }, { signal, passive: false });
        }
    }, [plotRef, traceNames, onReorder, cleanup, selectors]);
    return {
        handlers: { onUpdate: attach },
        isDragging: () => isDraggingRef.current,
    };
}
