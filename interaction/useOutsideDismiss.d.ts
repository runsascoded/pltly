import { type Point } from './tap.js';
/** Elements whose clicks never dismiss: either backend's legend items and annotations, and consumer opt-outs. Apps
 *  with a document click handler of their own (e.g. "unpin all") can skip the same targets with it. */
export declare const KEEP_PIN_SELECTOR = ".legend .traces, .pltly-legend-item, .js-plotly-plot .annotation, .pltly-annotation, [data-pltly-keep-pin]";
/**
 * Whether a tap at `p` on `target` is one a chart in `root` handles itself: on a plot area (by the point, so a mark,
 * a label or a canvas over one counts; plotly's drag cover, which a click on its plot area ends on, too), a colorbar,
 * a heatmap's row's band, or a control. A pin of the chart's (a heatmap's cell, the hover dock's) stays through such a tap, and goes with one
 * elsewhere in it: a margin, tick labels, the title, the legend's background, the container's padding.
 */
export declare function tapsChart(root: Element | null, target: Element, p: Point | null): boolean;
/**
 * Outside-click/tap dismiss, renderer-agnostic: a document-level click whose target isn't a legend
 * item, an annotation, a `[data-pltly-keep-pin]` region (or descendant), or anything `keep(target, point)` claims (the
 * point where it began) calls `onDismiss`. Only genuine taps/clicks count: the `touchend` ending a page scroll (or the
 * `mouseup` ending a drag) moved beyond the tap threshold (`./tap`) and is ignored. Escape dismisses too, unless
 * something handled it first (`defaultPrevented`: an app's modal or menu closing, say).
 *
 * `keep` / `onDismiss` are read through refs, so only `enabled` (re)registers the listeners.
 */
export declare function useOutsideDismiss(enabled: boolean, onDismiss: () => void, keep?: (target: Element, point: Point | null) => boolean): void;
