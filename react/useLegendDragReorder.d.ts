/**
 * Make Plotly legend items drag-reorderable via pointer events.
 * After each Plotly render, call `handlers.onUpdate()` to re-attach listeners.
 *
 * The hook reads trace names from `.legendtext` elements and reports the new
 * order via `onReorder` when a drag completes.
 */
export declare function useLegendDragReorder(plotRef: React.RefObject<HTMLDivElement>, traceNames: string[], onReorder: ((newOrder: string[]) => void) | undefined): {
    handlers: {
        onUpdate: () => void;
    };
    /** True while a drag gesture is in progress (use to suppress hover/click) */
    isDragging: () => boolean;
};
//# sourceMappingURL=useLegendDragReorder.d.ts.map