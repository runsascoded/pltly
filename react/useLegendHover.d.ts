/**
 * Attach mouseover/mouseout to Plotly's `.legend .traces` DOM elements.
 * Extracts trace name from `.legendtext`. 100ms debounced mouseout.
 */
export declare function useLegendHover(plotRef: React.RefObject<HTMLDivElement>, traceNames: string[]): {
    hoverTrace: string | null;
    handlers: {
        onInitialized: () => void;
        onUpdate: () => void;
    };
};
//# sourceMappingURL=useLegendHover.d.ts.map