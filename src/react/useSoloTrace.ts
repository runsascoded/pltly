import { useState, useCallback, useRef, useEffect } from 'react'

export interface LegendClickEvent {
  data: { name: string }[]
  curveNumber: number
}

/**
 * Click to solo a trace (hide all others), click again or double-click to reset.
 * Integrates with `useLegendHover` — `activeTrace = hoverTrace ?? soloTrace`.
 *
 * When un-soloing (clicking the active solo trace), hover is temporarily suppressed
 * so the visual change is immediate even though the cursor is still on the legend item.
 */
export function useSoloTrace(
  traceNames: string[],
  hoverTrace?: string | null,
): {
  soloTrace: string | null
  activeTrace: string | null
  onLegendClick: (data: LegendClickEvent) => boolean
  onLegendDoubleClick: () => boolean
  resetSolo: () => void
} {
  const [soloTrace, setSoloTrace] = useState<string | null>(null)
  // Track which trace was just un-soloed, to suppress its hover until mouse moves away
  const [unsoloedTrace, setUnsoloedTrace] = useState<string | null>(null)
  const soloTraceRef = useRef(soloTrace)
  soloTraceRef.current = soloTrace

  // Clear suppression when hover moves to a different trace (or clears)
  useEffect(() => {
    if (unsoloedTrace && hoverTrace !== unsoloedTrace) {
      setUnsoloedTrace(null)
    }
  }, [hoverTrace, unsoloedTrace])

  const onLegendClick = useCallback((event: LegendClickEvent) => {
    const clickedName = event.data[event.curveNumber]?.name
    if (!clickedName || !traceNames.includes(clickedName)) return false
    const isUnsolo = soloTraceRef.current === clickedName
    setSoloTrace(isUnsolo ? null : clickedName)
    setUnsoloedTrace(isUnsolo ? clickedName : null)
    return false // prevent default Plotly legend click behavior
  }, [traceNames])

  const resetSolo = useCallback(() => {
    setUnsoloedTrace(soloTraceRef.current)
    setSoloTrace(null)
  }, [])

  const onLegendDoubleClick = useCallback(() => {
    resetSolo()
    return false // prevent default Plotly legend double-click behavior
  }, [resetSolo])

  const effectiveHover = (hoverTrace && hoverTrace === unsoloedTrace) ? null : (hoverTrace ?? null)

  return {
    soloTrace,
    activeTrace: effectiveHover ?? soloTrace ?? null,
    onLegendClick,
    onLegendDoubleClick,
    resetSolo,
  }
}
