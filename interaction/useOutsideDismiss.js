import { useEffect, useRef } from 'react';
import { pointOf, movedBeyondTap } from './tap.js';
/** Elements whose clicks never dismiss: either backend's legend items and annotations, and consumer opt-outs. Apps
 *  with a document click handler of their own (e.g. "unpin all") can skip the same targets with it. */
export const KEEP_PIN_SELECTOR = '.legend .traces, .pltly-legend-item, .js-plotly-plot .annotation, .pltly-annotation, [data-pltly-keep-pin]';
/** Either backend's plot areas: the SVG backend's backgrounds, plotly's drag rects over them */
const PLOT_AREAS = '.pltly-plot-bg, .draglayer .nsewdrag';
/** A chart's other parts that take taps: colorbars (the SVG backend's highlight), a heatmap's rows' bands (where a
 *  press picks one), and HTML controls */
const CHART_CONTROLS = '.pltly-colorbar, .colorbar, .pltly-pick, button, a[href], input, select, textarea, [role="button"]';
/**
 * Whether a tap at `p` on `target` is one a chart in `root` handles itself: on a plot area (by the point, so a mark,
 * a label or a canvas over one counts; plotly's drag cover, which a click on its plot area ends on, too), a colorbar,
 * a heatmap's row's band, or a control. A pin of the chart's (a heatmap's cell, the hover dock's) stays through such a tap, and goes with one
 * elsewhere in it: a margin, tick labels, the title, the legend's background, the container's padding.
 */
export function tapsChart(root, target, p) {
    if (!root)
        return false;
    const inside = root.contains(target);
    if (!inside && !target.closest('.dragcover'))
        return false;
    if (inside && target.closest(CHART_CONTROLS))
        return true;
    return !!p && Array.from(root.querySelectorAll(PLOT_AREAS)).some(el => {
        const r = el.getBoundingClientRect();
        return p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
    });
}
/**
 * Outside-click/tap dismiss, renderer-agnostic: a document-level click whose target isn't a legend
 * item, an annotation, a `[data-pltly-keep-pin]` region (or descendant), or anything `keep(target, point)` claims (the
 * point where it began) calls `onDismiss`. Only genuine taps/clicks count: the `touchend` ending a page scroll (or the
 * `mouseup` ending a drag) moved beyond the tap threshold (`./tap`) and is ignored. Escape dismisses too, unless
 * something handled it first (`defaultPrevented`: an app's modal or menu closing, say).
 *
 * `keep` / `onDismiss` are read through refs, so only `enabled` (re)registers the listeners.
 */
export function useOutsideDismiss(enabled, onDismiss, keep) {
    const onDismissRef = useRef(onDismiss);
    onDismissRef.current = onDismiss;
    const keepRef = useRef(keep);
    keepRef.current = keep;
    useEffect(() => {
        if (!enabled)
            return;
        // Captured so a `stopPropagation` in plotly's drag cover can't leave a
        // stale start point from an earlier gesture.
        let down = null;
        const onDown = (e) => { down = pointOf(e); };
        const handler = (e) => {
            const start = down;
            down = null;
            if (movedBeyondTap(start, pointOf(e)))
                return;
            const target = e.target;
            if (!target || typeof target.closest !== 'function')
                return;
            if (target.closest(KEEP_PIN_SELECTOR))
                return;
            if (keepRef.current?.(target, start ?? pointOf(e)))
                return;
            onDismissRef.current();
        };
        const onKey = (e) => { if (e.key === 'Escape' && !e.defaultPrevented)
            onDismissRef.current(); };
        document.addEventListener('mousedown', onDown, { capture: true });
        document.addEventListener('touchstart', onDown, { capture: true, passive: true });
        document.addEventListener('mouseup', handler);
        document.addEventListener('touchend', handler);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown, { capture: true });
            document.removeEventListener('touchstart', onDown, { capture: true });
            document.removeEventListener('mouseup', handler);
            document.removeEventListener('touchend', handler);
            document.removeEventListener('keydown', onKey);
        };
    }, [enabled]);
}
