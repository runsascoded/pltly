/** Where a backend's legend items are in its DOM, and how each names its trace: an attribute (`name`), else its text. */
export interface LegendSelectors {
    item: string;
    text: string;
    name?: string;
}
export declare const PLOTLY_LEGEND: LegendSelectors;
export declare const SVG_LEGEND: LegendSelectors;
/** How long a touch must hold still on a legend item before it drags (ms); moving sooner scrolls the page. */
export declare const LEGEND_LONG_PRESS_MS = 400;
/**
 * Make legend items drag-reorderable via pointer events.
 * After each render, call `handlers.onUpdate()` to re-attach listeners.
 *
 * The mouse (or pen) drags as soon as it moves. A touch drags only after holding still for
 * `LEGEND_LONG_PRESS_MS`: a swipe that starts on the legend scrolls the page, in any direction and
 * whatever the legend's shape.
 *
 * The hook reads trace names from the items' text (`selectors`, plotly's legend by default) and
 * reports the new order via `onReorder` when a drag completes.
 */
export declare function useLegendDragReorder(plotRef: React.RefObject<HTMLDivElement>, traceNames: string[], onReorder: ((newOrder: string[]) => void) | undefined, selectors?: LegendSelectors): {
    handlers: {
        onUpdate: () => void;
    };
    /** True while a drag gesture is in progress (use to suppress hover/click) */
    isDragging: () => boolean;
};
