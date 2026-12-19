/**
 * Attach mouseover/mouseout to Plotly's `.legend .traces` DOM elements.
 * Extracts trace name from `.legendtext`. Hover state (incl. the 16ms
 * mouseout debounce) is the shared `useHoverTrace`.
 */
export declare function useLegendHover(plotRef: React.RefObject<HTMLDivElement>, traceNames: string[]): {
    hoverTrace: string | null;
    handlers: {
        onInitialized: () => void;
        onUpdate: () => void;
    };
};
