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
export function PlotlyProvider({ loader, deferAutoMargin, children }) {
    const value = useMemo(() => ({ loader, deferAutoMargin }), [loader, deferAutoMargin]);
    return _jsx(PlotlyContext.Provider, { value: value, children: children });
}
/** @internal Used by `<Plot>` to read the provider loader */
export function usePlotlyLoader() {
    return useContext(PlotlyContext)?.loader ?? null;
}
/** @internal Used by `<Plot>` to read provider config defaults */
export function usePlotlyConfig() {
    const ctx = useContext(PlotlyContext);
    return useMemo(() => ({ deferAutoMargin: ctx?.deferAutoMargin }), [ctx?.deferAutoMargin]);
}
//# sourceMappingURL=PlotlyProvider.js.map