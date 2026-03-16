import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useContext } from 'react';
const PlotlyContext = createContext(null);
/**
 * Provide a Plotly bundle to all `<Plot>` descendants.
 *
 * ```tsx
 * <PlotlyProvider loader={() => import('plotly.js/dist/plotly-basic.min.js')}>
 *   <App />
 * </PlotlyProvider>
 * ```
 */
export function PlotlyProvider({ loader, children }) {
    return _jsx(PlotlyContext.Provider, { value: loader, children: children });
}
/** @internal Used by `<Plot>` to read the provider loader */
export function usePlotlyLoader() {
    return useContext(PlotlyContext);
}
//# sourceMappingURL=PlotlyProvider.js.map