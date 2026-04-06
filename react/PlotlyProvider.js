import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useContext, useMemo } from 'react';
const PlotlyContext = createContext(null);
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
export function PlotlyProvider({ loader, deferAutoMargin, boldWeight, legendLetterSpacing, children }) {
    const value = useMemo(() => ({ loader, deferAutoMargin, boldWeight, legendLetterSpacing }), [loader, deferAutoMargin, boldWeight, legendLetterSpacing]);
    return _jsx(PlotlyContext.Provider, { value: value, children: children });
}
/** @internal Used by `<Plot>` to read the provider loader */
export function usePlotlyLoader() {
    return useContext(PlotlyContext)?.loader ?? null;
}
/** @internal Used by `<Plot>` to read provider config defaults */
export function usePlotlyConfig() {
    const ctx = useContext(PlotlyContext);
    return useMemo(() => ({
        deferAutoMargin: ctx?.deferAutoMargin,
        boldWeight: ctx?.boldWeight,
        legendLetterSpacing: ctx?.legendLetterSpacing,
    }), [ctx?.deferAutoMargin, ctx?.boldWeight, ctx?.legendLetterSpacing]);
}
//# sourceMappingURL=PlotlyProvider.js.map