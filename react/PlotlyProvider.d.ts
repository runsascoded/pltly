import React from 'react';
type PlotlyLoader = () => Promise<typeof import('plotly.js')>;
export interface PlotlyProviderProps {
    /** Async loader function returning the Plotly module */
    loader: PlotlyLoader;
    children: React.ReactNode;
}
/**
 * Provide a Plotly bundle to all `<Plot>` descendants.
 *
 * ```tsx
 * <PlotlyProvider loader={() => import('plotly.js/dist/plotly-basic.min.js')}>
 *   <App />
 * </PlotlyProvider>
 * ```
 */
export declare function PlotlyProvider({ loader, children }: PlotlyProviderProps): import("react/jsx-runtime").JSX.Element;
/** @internal Used by `<Plot>` to read the provider loader */
export declare function usePlotlyLoader(): PlotlyLoader | null;
export {};
//# sourceMappingURL=PlotlyProvider.d.ts.map