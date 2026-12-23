import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { fadeColor } from '../plotly/fade'

/** What `fadeTraces` reads of a trace. */
interface FadedTrace {
  name?: string
  opacity?: number
  line?: { color?: string }
}

export interface TraceHighlightHandlers {
  onPointerEnter: (e: React.PointerEvent) => void
  onPointerLeave: (e: React.PointerEvent) => void
  onClick: () => void
}

export interface UseTraceHighlightReturn {
  /** Currently highlighted trace (pin > hover > solo) */
  activeTrace: string | null
  /** Currently soloed trace (null = all visible) */
  soloTrace: string | null
  /** Call on legend item mouseenter / touchstart */
  setHoverTrace: (name: string | null) => void
  /** Call on legend item click/tap to toggle solo */
  toggleSolo: (name: string) => void
  /** Reset solo state */
  resetSolo: () => void
  /** Apply fade to non-active traces. Pass your plot's `data` (either backend's), get back styled copy. */
  fadeTraces: <T extends object>(data: readonly T[]) => T[]
  /** Currently pinned trace (null = no pin) */
  pinnedTrace: string | null
  /** Whether any trace is pinned */
  isPinned: boolean
  /** Toggle pin on a trace. Click pinned → unpin. Click other → switch pin. */
  togglePin: (name: string) => void
  /** Clear pin (for "click empty space to unpin") */
  clearPin: () => void
  /** Touch-aware event handlers for a custom legend item.
   *  Desktop: hover sets highlight, click pins. Touch: click pins/unpins directly. */
  handlers: (label: string) => TraceHighlightHandlers
}

/**
 * Decoupled trace highlight/solo hook. Owns the state machine + fading logic,
 * with imperative setters the app calls from its own legend UI.
 *
 * For apps using Plotly's built-in legend, use `<Plot>` directly (which wires
 * `useLegendHover` + `useSoloTrace` internally). This hook is for custom legends.
 */
export interface UseTraceHighlightOptions {
  /** Debounce delay (ms) for mouseout (null → clear). Default: 0 (immediate).
   *  Useful for custom legends with gaps between items (e.g. y-aligned logos). */
  debounceMs?: number
}

export function useTraceHighlight(
  traceNames: string[],
  opts?: UseTraceHighlightOptions,
): UseTraceHighlightReturn {
  const debounceMs = opts?.debounceMs ?? 0
  const [hoverTrace, setHoverTraceRaw] = useState<string | null>(null)
  const [soloTrace, setSoloTrace] = useState<string | null>(null)
  const [unsoloedTrace, setUnsoloedTrace] = useState<string | null>(null)
  const [pinnedTrace, setPinnedTrace] = useState<string | null>(null)
  const soloTraceRef = useRef(soloTrace)
  soloTraceRef.current = soloTrace
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [])

  const setHoverTrace = useCallback((name: string | null) => {
    if (debounceRef.current) { clearTimeout(debounceRef.current); debounceRef.current = null }
    if (name === null && debounceMs > 0) {
      debounceRef.current = setTimeout(() => { debounceRef.current = null; setHoverTraceRaw(null) }, debounceMs)
    } else {
      setHoverTraceRaw(name)
    }
  }, [debounceMs])

  // Clear unsolo suppression when hover moves to a different trace
  useEffect(() => {
    if (unsoloedTrace && hoverTrace !== unsoloedTrace) {
      setUnsoloedTrace(null)
    }
  }, [hoverTrace, unsoloedTrace])

  // Clear stale state when referenced names disappear from traceNames
  // (e.g. plot structure changed so the hovered/pinned/soloed trace no longer exists)
  useEffect(() => {
    if (hoverTrace && !traceNames.includes(hoverTrace)) setHoverTraceRaw(null)
    if (soloTrace && !traceNames.includes(soloTrace)) setSoloTrace(null)
    if (pinnedTrace && !traceNames.includes(pinnedTrace)) setPinnedTrace(null)
    if (unsoloedTrace && !traceNames.includes(unsoloedTrace)) setUnsoloedTrace(null)
  }, [traceNames, hoverTrace, soloTrace, pinnedTrace, unsoloedTrace])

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

  const togglePin = useCallback((name: string) => {
    if (!traceNames.includes(name)) return
    setPinnedTrace(prev => prev === name ? null : name)
  }, [traceNames])

  const clearPin = useCallback(() => {
    setPinnedTrace(null)
  }, [])

  const effectiveHover = (hoverTrace && hoverTrace === unsoloedTrace) ? null : (hoverTrace ?? null)
  // Pin takes priority: when pinned, hover doesn't change the active trace
  const activeTrace = pinnedTrace ?? effectiveHover ?? soloTrace ?? null

  const fadeTraces = useCallback(<T extends object>(data: readonly T[]): T[] => {
    if (!activeTrace) {
      // Plotly.react doesn't revert attrs that become undefined in new data,
      // so opacity set during fade stays stuck on reset. Force-emit user value
      // (or 1) to clear any stale _fullData.opacity.
      return data.map(trace => ({
        ...trace,
        opacity: (trace as FadedTrace).opacity ?? 1,
      }))
    }
    return data.map(trace => {
      const { name, line } = trace as FadedTrace
      if (name === activeTrace) return trace
      // When pinned and hovering a different trace, show it at 0.7 opacity
      if (pinnedTrace && name === effectiveHover) {
        return { ...trace, opacity: 0.7 }
      }
      const color = typeof line === 'object' && line ? line.color : undefined
      if (!color || !color.startsWith('#')) return { ...trace, opacity: 0.3 }
      return { ...trace, line: { ...line, color: fadeColor(color) } }
    })
  }, [activeTrace, pinnedTrace, effectiveHover])

  const handlers = useCallback((label: string): TraceHighlightHandlers => ({
    onPointerEnter: (e: React.PointerEvent) => {
      if (e.pointerType !== 'touch') setHoverTrace(label)
    },
    onPointerLeave: (e: React.PointerEvent) => {
      if (e.pointerType !== 'touch') setHoverTrace(null)
    },
    onClick: () => {
      if (pinnedTrace === label) setHoverTraceRaw(null)
      setPinnedTrace(prev => prev === label ? null : label)
    },
  }), [setHoverTrace, pinnedTrace])

  return useMemo(() => ({
    activeTrace,
    soloTrace,
    setHoverTrace,
    toggleSolo,
    resetSolo,
    fadeTraces,
    pinnedTrace,
    isPinned: pinnedTrace !== null,
    togglePin,
    clearPin,
    handlers,
  }), [activeTrace, soloTrace, setHoverTrace, toggleSolo, resetSolo, fadeTraces, pinnedTrace, togglePin, clearPin, handlers])
}
