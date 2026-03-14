import { useCallback, useRef, useEffect } from 'react';
/**
 * Make Plotly legend items drag-reorderable via pointer events.
 * After each Plotly render, call `handlers.onUpdate()` to re-attach listeners.
 *
 * The hook reads trace names from `.legendtext` elements and reports the new
 * order via `onReorder` when a drag completes.
 */
export function useLegendDragReorder(plotRef, traceNames, onReorder) {
    const listenersRef = useRef([]);
    const isDraggingRef = useRef(false);
    const styleEl = useRef(null);
    const cleanup = useCallback(() => {
        for (const { el, handler } of listenersRef.current) {
            el.removeEventListener('pointerdown', handler);
        }
        listenersRef.current = [];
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
        const legendTraces = Array.from(container.querySelectorAll('.legend .traces'));
        if (legendTraces.length === 0)
            return;
        // Detect orientation: horizontal if all items share the same Y
        const rects = legendTraces.map(el => el.getBoundingClientRect());
        const isHorizontal = rects.length > 1 && rects.every(r => Math.abs(r.top - rects[0].top) < 5);
        // Inject grab cursor style (once)
        if (!styleEl.current) {
            styleEl.current = document.createElement('style');
            styleEl.current.textContent = '.legend .traces { cursor: grab; }';
            document.head.appendChild(styleEl.current);
        }
        // Build name→index map from current legend DOM order
        const legendNames = [];
        for (const traceEl of legendTraces) {
            const textEl = traceEl.querySelector('.legendtext');
            const name = textEl?.textContent?.trim() ?? '';
            legendNames.push(name);
        }
        for (let i = 0; i < legendTraces.length; i++) {
            const traceEl = legendTraces[i];
            const onPointerDown = (startEvent) => {
                startEvent.preventDefault();
                const startPos = isHorizontal ? startEvent.clientX : startEvent.clientY;
                let hasMoved = false;
                let currentOrder = [...legendNames];
                const dragIdx = i;
                // Ghost: SVG clone in an absolutely positioned container
                const ghost = document.createElement('div');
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
                traceEl.style.opacity = '0.3';
                // Drop indicator
                const indicator = document.createElement('div');
                const indicatorSize = isHorizontal ? '2px' : '2px';
                if (isHorizontal) {
                    indicator.style.cssText = `position:fixed;width:${indicatorSize};height:${rects[0].height}px;background:#888;pointer-events:none;z-index:10000;`;
                }
                else {
                    indicator.style.cssText = `position:fixed;width:${rects[0].width}px;height:${indicatorSize};background:#888;pointer-events:none;z-index:10000;`;
                }
                document.body.appendChild(indicator);
                const onPointerMove = (e) => {
                    const pos = isHorizontal ? e.clientX : e.clientY;
                    if (!hasMoved && Math.abs(pos - startPos) > 5) {
                        hasMoved = true;
                        isDraggingRef.current = true;
                        document.body.style.cursor = 'grabbing';
                    }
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
                    indicator.style.display = 'block';
                    // Compute new order
                    const newOrder = [...legendNames];
                    const [moved] = newOrder.splice(dragIdx, 1);
                    const target = insertIdx > dragIdx ? insertIdx - 1 : insertIdx;
                    newOrder.splice(target, 0, moved);
                    currentOrder = newOrder;
                };
                const onPointerUp = () => {
                    document.removeEventListener('pointermove', onPointerMove);
                    document.removeEventListener('pointerup', onPointerUp);
                    ghost.remove();
                    indicator.remove();
                    traceEl.style.opacity = '';
                    document.body.style.cursor = '';
                    if (hasMoved) {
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
                document.addEventListener('pointerup', onPointerUp);
            };
            traceEl.addEventListener('pointerdown', onPointerDown);
            listenersRef.current.push({ el: traceEl, handler: onPointerDown });
        }
    }, [plotRef, traceNames, onReorder, cleanup]);
    return {
        handlers: { onUpdate: attach },
        isDragging: () => isDraggingRef.current,
    };
}
//# sourceMappingURL=useLegendDragReorder.js.map