import { useCallback, useEffect, useRef, useState } from 'react'

/** Mouseout → "no hover" delay (one frame), so moving between adjacent legend items doesn't flash
 *  "no hover": the next item's mouseover cancels it. */
export const HOVER_OUT_DEBOUNCE_MS = 16

/**
 * Transient legend-hover state, renderer-agnostic: `over(name)` on an item's mouseover, `out()` on
 * its mouseout (debounced by `HOVER_OUT_DEBOUNCE_MS`). Names not in `traceNames` are ignored, and a
 * hovered name that disappears from `traceNames` is cleared.
 */
export function useHoverTrace(traceNames: string[]): {
  hoverTrace: string | null
  over: (name: string) => void
  out: () => void
} {
  const [hoverTrace, setHoverTrace] = useState<string | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const namesRef = useRef(traceNames)
  namesRef.current = traceNames

  const over = useCallback((name: string) => {
    if (!namesRef.current.includes(name)) return
    if (debounceRef.current) { clearTimeout(debounceRef.current); debounceRef.current = null }
    setHoverTrace(name)
  }, [])

  const out = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => { debounceRef.current = null; setHoverTrace(null) }, HOVER_OUT_DEBOUNCE_MS)
  }, [])

  useEffect(() => () => { if (debounceRef.current) clearTimeout(debounceRef.current) }, [])

  // Clear stale state when the referenced name disappears from traceNames
  // (e.g. plot structure changed so the hovered trace no longer exists)
  useEffect(() => {
    if (hoverTrace && !traceNames.includes(hoverTrace)) setHoverTrace(null)
  }, [hoverTrace, traceNames])

  return { hoverTrace, over, out }
}
