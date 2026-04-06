import React from 'react';
type PlotlyLoader = () => Promise<typeof import('plotly.js')>;
export interface PlotlyProviderProps {
    /** Async loader function returning the Plotly module */
    loader: PlotlyLoader;
    /** Defer margin calculation to a rAF after initial render (fork-only, 15-29% faster first paint).
     *  Upstream plotly.js silently ignores this. Default: false */
    deferAutoMargin?: boolean;
    /** Font-weight for active legend items. Default: 600 (semi-bold) */
    boldWeight?: number | 'bold' | 'normal';
    /** Letter-spacing (px) for non-bold legend items to reserve width. 'auto' derives from boldWeight. Default: 'auto' */
    legendLetterSpacing?: number | 'auto';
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
export declare function PlotlyProvider({ loader, deferAutoMargin, boldWeight, legendLetterSpacing, children }: PlotlyProviderProps): import("react/jsx-runtime").JSX.Element;
/** @internal Used by `<Plot>` to read the provider loader */
export declare function usePlotlyLoader(): PlotlyLoader | null;
/** @internal Used by `<Plot>` to read provider config defaults */
export declare function usePlotlyConfig(): {
    deferAutoMargin?: boolean;
    boldWeight?: number | 'bold' | 'normal';
    legendLetterSpacing?: number | 'auto';
};
export {};
//# sourceMappingURL=PlotlyProvider.d.ts.map