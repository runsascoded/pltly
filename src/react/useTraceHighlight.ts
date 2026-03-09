import { useState, useCallback, useRef, useEffect, useMemo } from 'react'
import type { PlotData } from 'plotly.js'
import { fadeColor } from '../plotly/fade'

export interface UseTraceHighlightReturn {
  /** Currently highlighted trace (hover takes priority over solo) */
  activeTrace: string | null
  /** Currently soloed trace (null = all visible) */
  soloTrace: string | null
  /** Call on legend item mouseenter / touchstart */
  setHoverTrace: (name: string | null) => void
  /** Call on legend item click/tap to toggle solo */
  toggleSolo: (name: string) => void
  /** Reset solo state */
  resetSolo: () => void
  /** Apply fade to non-active traces. Pass your Plotly `data` array, get back styled copy. */
  fadeTraces: (data: Array<Partial<PlotData>>) => Array<Partial<PlotData>>
}

/**
 * Decoupled trace highlight/solo hook. Owns the state machine + fading logic,
 * with imperative setters the app calls from its own legend UI.
 *
 * For apps using Plotly's built-in legend, use `<Plot>` directly (which wires
 * `useLegendHover` + `useSoloTrace` internally). This hook is for custom legends.
 */
export function useTraceHighlight(traceNames: string[]): UseTraceHighlightReturn {
  const [hoverTrace, setHoverTraceRaw] = useState<string | null>(null)
  const [soloTrace, setSoloTrace] = useState<string | null>(null)
  const [unsoloedTrace, setUnsoloedTrace] = useState<string | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const soloTraceRef = useRef(soloTrace)
  soloTraceRef.current = soloTrace

  // 100ms debounced clear on mouseout, matching useLegendHover behavior
  const setHoverTrace = useCallback((name: string | null) => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (name === null) {
      debounceRef.current = setTimeout(() => setHoverTraceRaw(null), 100)
    } else {
      setHoverTraceRaw(name)
    }
  }, [])

  // Clear debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [])

  // Clear unsolo suppression when hover moves to a different trace
  useEffect(() => {
    if (unsoloedTrace && hoverTrace !== unsoloedTrace) {
      setUnsoloedTrace(null)
    }
  }, [hoverTrace, unsoloedTrace])

  const toggleSolo = useCallback((name: string) => {
    if (!traceNames.includes(name)) return
    const isUnsolo = soloTraceRef.current === name
    setSoloTrace(isUnsolo ? null : name)
    setUnsoloedTrace(isUnsolo ? name : null)
  }, [traceNames])

  const resetSolo = useCallback(() => {
    setUnsoloedTrace(soloTraceRef.current)
    setSoloTrace(null)
  }, [])

  const effectiveHover = (hoverTrace && hoverTrace === unsoloedTrace) ? null : (hoverTrace ?? null)
  const activeTrace = effectiveHover ?? soloTrace ?? null

  const fadeTraces = useCallback((data: Array<Partial<PlotData>>): Array<Partial<PlotData>> => {
    if (!activeTrace) return data
    return data.map(trace => {
      if (trace.name === activeTrace) return trace
      const color = typeof trace.line === 'object' && trace.line && 'color' in trace.line
        ? trace.line.color as string | undefined
        : undefined
      if (!color || !color.startsWith('#')) return { ...trace, opacity: 0.3 }
      return { ...trace, line: { ...trace.line, color: fadeColor(color) } }
    })
  }, [activeTrace])

  return useMemo(() => ({
    activeTrace,
    soloTrace,
    setHoverTrace,
    toggleSolo,
    resetSolo,
    fadeTraces,
  }), [activeTrace, soloTrace, setHoverTrace, toggleSolo, resetSolo, fadeTraces])
}
