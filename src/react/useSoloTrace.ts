import { useState, useCallback } from 'react'

export interface LegendClickEvent {
  data: { name: string }[]
  curveNumber: number
}

/**
 * Click to solo a trace (hide all others), double-click to reset.
 * Integrates with `useLegendHover` — `activeTrace = hoverTrace ?? soloTrace`.
 */
export function useSoloTrace(
  traceNames: string[],
  hoverTrace?: string | null,
): {
  soloTrace: string | null
  activeTrace: string | null
  onLegendClick: (data: LegendClickEvent) => boolean
  onLegendDoubleClick: () => boolean
} {
  const [soloTrace, setSoloTrace] = useState<string | null>(null)

  const onLegendClick = useCallback((event: LegendClickEvent) => {
    const clickedName = event.data[event.curveNumber]?.name
    if (!clickedName || !traceNames.includes(clickedName)) return false
    setSoloTrace(prev => prev === clickedName ? null : clickedName)
    return false // prevent default Plotly legend click behavior
  }, [traceNames])

  const onLegendDoubleClick = useCallback(() => {
    setSoloTrace(null)
    return false // prevent default Plotly legend double-click behavior
  }, [])

  return {
    soloTrace,
    activeTrace: hoverTrace ?? soloTrace ?? null,
    onLegendClick,
    onLegendDoubleClick,
  }
}
