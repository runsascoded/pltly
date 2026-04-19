import { useCallback, useRef } from 'react';
/**
 * Wire native DOM events on Plotly annotation elements.
 *
 * Plotly's annotation click/hover events (`plotly_clickannotation` etc.) rely on
 * the drag system's `clickFn`, which may not fire reliably when pltly's mobile
 * fixes set `dragmode: false`. This hook bypasses Plotly's event emitter and
 * attaches native DOM handlers directly to annotation `<g>` elements.
 *
 * Call `setup()` from `afterRender` (after each Plotly.react). It finds all
 * `g.annotation[data-index]` elements, overrides `pointer-events` to ensure
 * they're clickable, and attaches `mousedown`/`touchstart` (click) and
 * `mouseenter`/`mouseleave` (hover) handlers.
 *
 * Uses `mousedown` instead of `click` because Plotly's drag system creates a
 * `dragcover` overlay on `mousedown` that intercepts subsequent events.
 */
export function useAnnotationEvents(containerRef, plotDivRef, opts) {
    const cleanupRef = useRef(null);
    // Keep latest callbacks in refs to avoid re-binding on every callback change
    const onClickRef = useRef(opts.onClickAnnotation);
    onClickRef.current = opts.onClickAnnotation;
    const onHoverRef = useRef(opts.onHoverAnnotation);
    onHoverRef.current = opts.onHoverAnnotation;
    const onUnhoverRef = useRef(opts.onUnhoverAnnotation);
    onUnhoverRef.current = opts.onUnhoverAnnotation;
    const setup = useCallback(() => {
        cleanupRef.current?.();
        cleanupRef.current = null;
        if (!onClickRef.current && !onHoverRef.current && !onUnhoverRef.current)
            return;
        const plotDiv = plotDivRef.current;
        if (!plotDiv)
            return;
        // Get layout annotations from Plotly's internal state
        const fullLayout = plotDiv._fullLayout;
        const layoutAnnotations = plotDiv.layout?.annotations;
        const fullAnnotations = fullLayout?.annotations;
        // Find all annotation groups with data-index
        const annGroups = plotDiv.querySelectorAll('g.annotation[data-index], g[class^="annotation-"][data-index]');
        if (annGroups.length === 0)
            return;
        const cleanups = [];
        annGroups.forEach(group => {
            const indexStr = group.getAttribute('data-index');
            if (indexStr === null)
                return;
            const index = parseInt(indexStr, 10);
            if (isNaN(index))
                return;
            // Check if this annotation has captureevents enabled
            const fullAnn = fullAnnotations?.[index];
            if (!fullAnn?.captureevents)
                return;
            // Find the inner text group (the clickable part)
            const textGroup = group.querySelector('.annotation-text-g');
            const target = textGroup ?? group;
            target.style.pointerEvents = 'all';
            const makeEvent = () => ({
                index,
                annotation: layoutAnnotations?.[index] ?? {},
                fullAnnotation: fullAnn ?? {},
            });
            // Click: use mousedown (fires before Plotly's dragcover is created)
            if (onClickRef.current) {
                const onMousedown = (e) => {
                    // Only primary button
                    if (e instanceof MouseEvent && e.button !== 0)
                        return;
                    onClickRef.current?.(makeEvent());
                };
                target.addEventListener('mousedown', onMousedown);
                target.addEventListener('touchstart', onMousedown, { passive: true });
                cleanups.push(() => {
                    target.removeEventListener('mousedown', onMousedown);
                    target.removeEventListener('touchstart', onMousedown);
                });
            }
            // Hover
            if (onHoverRef.current || onUnhoverRef.current) {
                const onEnter = () => onHoverRef.current?.(makeEvent());
                const onLeave = () => onUnhoverRef.current?.(makeEvent());
                target.addEventListener('mouseenter', onEnter);
                target.addEventListener('mouseleave', onLeave);
                cleanups.push(() => {
                    target.removeEventListener('mouseenter', onEnter);
                    target.removeEventListener('mouseleave', onLeave);
                });
            }
        });
        cleanupRef.current = () => {
            for (const fn of cleanups)
                fn();
        };
    }, [plotDivRef]);
    const cleanup = useCallback(() => {
        cleanupRef.current?.();
        cleanupRef.current = null;
    }, []);
    return { setup, cleanup };
}
//# sourceMappingURL=useAnnotationEvents.js.map