import React, { createContext, useContext, useMemo } from 'react'

type PlotlyLoader = () => Promise<typeof import('plotly.js')>

interface PlotlyContextValue {
  loader: PlotlyLoader
  /** App-wide default for deferAutoMargin (fork-only config, ignored by upstream) */
  deferAutoMargin?: boolean
  /** Font-weight for active legend items. Default: 600 (semi-bold) */
  boldWeight?: number | 'bold' | 'normal'
  /** Letter-spacing (px) for non-bold legend items to reserve width. 'auto' derives from boldWeight. Default: 'auto' */
  legendLetterSpacing?: number | 'auto'
}

const PlotlyContext = createContext<PlotlyContextValue | null>(null)

export interface PlotlyProviderProps {
  /** Async loader function returning the Plotly module */
  loader: PlotlyLoader
  /** Defer margin calculation to a rAF after initial render (fork-only, 15-29% faster first paint).
   *  Upstream plotly.js silently ignores this. Default: false */
  deferAutoMargin?: boolean
  /** Font-weight for active legend items. Default: 600 (semi-bold) */
  boldWeight?: number | 'bold' | 'normal'
  /** Letter-spacing (px) for non-bold legend items to reserve width. 'auto' derives from boldWeight. Default: 'auto' */
  legendLetterSpacing?: number | 'auto'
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
export function PlotlyProvider({ loader, deferAutoMargin, boldWeight, legendLetterSpacing, children }: PlotlyProviderProps) {
  const value = useMemo(() => ({ loader, deferAutoMargin, boldWeight, legendLetterSpacing }), [loader, deferAutoMargin, boldWeight, legendLetterSpacing])
  return <PlotlyContext.Provider value={value}>{children}</PlotlyContext.Provider>
}

/** @internal Used by `<Plot>` to read the provider loader */
export function usePlotlyLoader(): PlotlyLoader | null {
  return useContext(PlotlyContext)?.loader ?? null
}

/** @internal Used by `<Plot>` to read provider config defaults */
export function usePlotlyConfig(): { deferAutoMargin?: boolean; boldWeight?: number | 'bold' | 'normal'; legendLetterSpacing?: number | 'auto' } {
  const ctx = useContext(PlotlyContext)
  return useMemo(() => ({
    deferAutoMargin: ctx?.deferAutoMargin,
    boldWeight: ctx?.boldWeight,
    legendLetterSpacing: ctx?.legendLetterSpacing,
  }), [ctx?.deferAutoMargin, ctx?.boldWeight, ctx?.legendLetterSpacing])
}
