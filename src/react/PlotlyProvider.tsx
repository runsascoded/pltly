import React, { createContext, useContext, useMemo } from 'react'

type PlotlyLoader = () => Promise<typeof import('plotly.js')>

interface PlotlyContextValue {
  loader: PlotlyLoader
  /** App-wide default for deferAutoMargin (fork-only config, ignored by upstream) */
  deferAutoMargin?: boolean
}

const PlotlyContext = createContext<PlotlyContextValue | null>(null)

export interface PlotlyProviderProps {
  /** Async loader function returning the Plotly module */
  loader: PlotlyLoader
  /** Defer margin calculation to a rAF after initial render (fork-only, 15-29% faster first paint).
   *  Upstream plotly.js silently ignores this. Default: false */
  deferAutoMargin?: boolean
  children: React.ReactNode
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
export function PlotlyProvider({ loader, deferAutoMargin, children }: PlotlyProviderProps) {
  const value = useMemo(() => ({ loader, deferAutoMargin }), [loader, deferAutoMargin])
  return <PlotlyContext.Provider value={value}>{children}</PlotlyContext.Provider>
}

/** @internal Used by `<Plot>` to read the provider loader */
export function usePlotlyLoader(): PlotlyLoader | null {
  return useContext(PlotlyContext)?.loader ?? null
}

/** @internal Used by `<Plot>` to read provider config defaults */
export function usePlotlyConfig(): { deferAutoMargin?: boolean } {
  const ctx = useContext(PlotlyContext)
  return useMemo(() => ({ deferAutoMargin: ctx?.deferAutoMargin }), [ctx?.deferAutoMargin])
}
