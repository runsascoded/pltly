import React, { createContext, useContext } from 'react'

type PlotlyLoader = () => Promise<typeof import('plotly.js')>

const PlotlyContext = createContext<PlotlyLoader | null>(null)

export interface PlotlyProviderProps {
  /** Async loader function returning the Plotly module */
  loader: PlotlyLoader
  children: React.ReactNode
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
export function PlotlyProvider({ loader, children }: PlotlyProviderProps) {
  return <PlotlyContext.Provider value={loader}>{children}</PlotlyContext.Provider>
}

/** @internal Used by `<Plot>` to read the provider loader */
export function usePlotlyLoader(): PlotlyLoader | null {
  return useContext(PlotlyContext)
}
