import React from 'react';
type PlotlyLoader = () => Promise<typeof import('plotly.js')>;
export interface PlotlyProviderProps {
    /** Async loader function returning the Plotly module */
    loader: PlotlyLoader;
    /** Defer margin calculation to a rAF after initial render (fork-only, 15-29% faster first paint).
     *  Upstream plotly.js silently ignores this. Default: false */
    deferAutoMargin?: boolean;
    children: React.ReactNode;
}
/**
 * Provide a Plotly bundle and config defaults to all `<Plot>` descendants.
 *
 * ```tsx
 * <PlotlyProvider
 *   loader={() => import('plotly.js/dist/plotly-basic.min.js')}
 *   deferAutoMargin
 * >
 *   <App />
 * </PlotlyProvider>
 * ```
 */
export declare function PlotlyProvider({ loader, deferAutoMargin, children }: PlotlyProviderProps): import("react/jsx-runtime").JSX.Element;
/** @internal Used by `<Plot>` to read the provider loader */
export declare function usePlotlyLoader(): PlotlyLoader | null;
/** @internal Used by `<Plot>` to read provider config defaults */
export declare function usePlotlyConfig(): {
    deferAutoMargin?: boolean;
};
export {};
//# sourceMappingURL=PlotlyProvider.d.ts.map