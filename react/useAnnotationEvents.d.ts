import React from 'react';
export interface AnnotationEvent {
    index: number;
    annotation: any;
    fullAnnotation: any;
}
export interface UseAnnotationEventsOptions {
    onClickAnnotation?: (event: AnnotationEvent) => void;
    onHoverAnnotation?: (event: AnnotationEvent) => void;
    onUnhoverAnnotation?: (event: AnnotationEvent) => void;
}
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
 * they're clickable, and attaches pointer (click) and `mouseenter`/`mouseleave`
 * (hover) handlers.
 *
 * A mouse clicks on `pointerdown` instead of `click` because Plotly's drag
 * system creates a `dragcover` overlay on `mousedown` that intercepts
 * subsequent events. A touch clicks when it ends as a tap (not a scroll).
 * Pointer events, unlike `mousedown` + `touchstart`, fire once per tap: the
 * browser's emulated mouse events after a touch have no `pointerdown`.
 */
export declare function useAnnotationEvents(containerRef: React.RefObject<HTMLDivElement>, plotDivRef: React.RefObject<HTMLDivElement>, opts: UseAnnotationEventsOptions): {
    setup: () => void;
    cleanup: () => void;
};
