import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useTraceLegend } from './useTraceLegend'

export type PinnedLegendOpts = {
  /** All possible legend items (data keys, not display names).
   *  IMPORTANT: Must be a stable reference (not a new array each render). */
  allItems: readonly string[]
  /** Currently selected items */
  selectedItems: string[]
  /** Setter for selected items (hook calls this on hover/pin/unpin) */
  setSelectedItems: (items: string[]) => void
  /** Map from item keys to display names (trace names in Plotly legend) */
  nameMap?: Record<string, string>
  /** Whether this legend dimension is currently active.
   *  For multi-group cases (e.g. station vs dayType toggle), set false
   *  for the inactive group. Default: true */
  active?: boolean
  /** Optional shared containerRef (when multiple hook instances share one plot) */
  containerRef?: React.RefObject<HTMLDivElement>
  /** CSS selectors for elements that should NOT trigger "click to unpin".
   *  Merged with defaults (.legend .traces, etc.) */
  unpinExcludeSelectors?: string[]
}

export type PinnedLegendReturn = {
  /** Ref to attach to the plot container div */
  containerRef: React.RefObject<HTMLDivElement>
  /** Trace names (display names, for Plotly) */
  traceNames: string[]
  /** Raw hover state (trace display name) */
  hoverTrace: string | null
  /** Raw hover state (item key) */
  hoveredItem: string | null
  /** Pin-aware active item (display name, null when all visible) */
  activeItem: string | null
  /** Whether all items are selected (no filtering active) */
  isAllSelected: boolean
  /** Returns true if the given trace name should be visually faded */
  isFaded: (traceName: string) => boolean
  /** Hover-inclusive effective selection (for downstream filtering) */
  effectiveItems: string[]
  /** Legend click handler — pass to `<Plot onLegendClick>` */
  onLegendClick: (event: unknown) => boolean
  /** Legend double-click handler — pass to `<Plot onLegendDoubleClick>` */
  onLegendDoubleClick: () => boolean
  /** Call from `<Plot onAfterPlot>` to reattach handlers and apply styling */
  onAfterPlot: () => void
  /** Container click handler — attach to plot wrapper div to unpin on empty-space click */
  onContainerClick: (e: React.MouseEvent) => void
  /** Picker integration: resets pin, updates restore-snapshot */
  onPickerChange: (items: string[]) => void
  /** Programmatic unpin */
  clearPin: () => void
  /** Whether a trace is currently pinned */
  isPinned: boolean
}

const DEFAULT_UNPIN_EXCLUDE = '.legend .traces, .plot-toggles, .filter-badge, .baseline-controls'

/**
 * High-level legend interaction hook with pin-to-select behavior.
 *
 * - **Hover** a legend item to transiently highlight its trace
 * - **Click** to "pin" (persistent selection that survives hover-out)
 * - **Click again** to unpin, **click different item** to switch pin
 * - **Click empty space** to unpin
 * - Pinned item is **bold**, others faded but hoverable (0.7 opacity cue)
 *
 * Wraps `useTraceLegend` which wraps `useLegendHover`.
 */
export function usePinnedLegend({
  allItems,
  selectedItems,
  setSelectedItems,
  nameMap,
  active = true,
  containerRef: externalContainerRef,
  unpinExcludeSelectors = [],
}: PinnedLegendOpts): PinnedLegendReturn {
  const pickerSnapshotRef = useRef<string[]>([...allItems])
  const pinnedRef = useRef<string | null>(null)
  const suppressRef = useRef<string | null>(null)
  const isHoverActiveRef = useRef(false)

  const legend = useTraceLegend(
    allItems, selectedItems, setSelectedItems, nameMap, pickerSnapshotRef.current, externalContainerRef,
  )

  const containerRef = legend.containerRef

  // --- Picker integration ---
  const onPickerChange = useCallback((items: string[]) => {
    pickerSnapshotRef.current = items
    pinnedRef.current = null
    setSelectedItems(items)
  }, [setSelectedItems])

  // --- Hover effect ---
  const prevHoveredRef = useRef<string | null>(null)
  useEffect(() => {
    if (!active) return
    // Skip if hoveredItem hasn't actually changed (prevents re-render loops)
    if (legend.hoveredItem === prevHoveredRef.current) return
    prevHoveredRef.current = legend.hoveredItem
    if (pinnedRef.current) return
    if (legend.hoveredItem) {
      if (suppressRef.current && suppressRef.current !== legend.hoveredItem) {
        suppressRef.current = null
      }
      if (suppressRef.current) return
      isHoverActiveRef.current = true
      setSelectedItems([legend.hoveredItem])
    } else {
      suppressRef.current = null
      if (isHoverActiveRef.current) {
        isHoverActiveRef.current = false
        setSelectedItems([...pickerSnapshotRef.current])
      }
    }
  }, [legend.hoveredItem, setSelectedItems, active])

  // --- Click handler: pin/unpin/switch ---
  const onLegendClick = useCallback((event: unknown) => {
    if (!active) return legend.onLegendClick(event)

    if (isHoverActiveRef.current && legend.hoveredItem) {
      isHoverActiveRef.current = false
      if (pinnedRef.current === legend.hoveredItem) {
        // Unpin
        pinnedRef.current = null
        suppressRef.current = legend.hoveredItem
        setSelectedItems([...pickerSnapshotRef.current])
      } else {
        // Pin
        pinnedRef.current = legend.hoveredItem
        setSelectedItems([legend.hoveredItem])
      }
      return false
    }
    // Click different LI while pinned: switch pin
    if (pinnedRef.current && legend.hoveredItem && pinnedRef.current !== legend.hoveredItem) {
      pinnedRef.current = legend.hoveredItem
      setSelectedItems([legend.hoveredItem])
      return false
    }
    isHoverActiveRef.current = false
    pinnedRef.current = null
    return legend.onLegendClick(event)
  }, [legend.onLegendClick, legend.hoveredItem, setSelectedItems, active])

  // --- Effective legend (strips hover when pinned/suppressed) ---
  const reverseNameMap = useMemo(() => {
    if (!nameMap) return null
    return Object.fromEntries(Object.entries(nameMap).map(([k, v]) => [v, k]))
  }, [nameMap])

  const effectiveLegend = useMemo(() => {
    // When pinned, always return pinned state regardless of hover.
    // Previously this required `legend.hoveredItem` to be non-null, so
    // mouseout caused activeItem to drop to null (losing pinned state).
    if (pinnedRef.current) {
      const pinnedName = nameMap?.[pinnedRef.current] ?? pinnedRef.current
      const noHoverFaded = (traceName: string) => {
        if (legend.isAllSelected) return false
        const item = reverseNameMap ? reverseNameMap[traceName] : traceName
        return item ? !selectedItems.includes(item) : !selectedItems.includes(traceName)
      }
      return {
        ...legend,
        activeItem: pinnedName,
        isFaded: noHoverFaded,
      }
    }
    // Suppress hover on just-unpinned trace (prevents flash before mouseout)
    if (suppressRef.current && suppressRef.current === legend.hoveredItem) {
      const noHoverFaded = (traceName: string) => {
        if (legend.isAllSelected) return false
        const item = reverseNameMap ? reverseNameMap[traceName] : traceName
        return item ? !selectedItems.includes(item) : !selectedItems.includes(traceName)
      }
      return {
        ...legend,
        activeItem: null,
        isFaded: noHoverFaded,
      }
    }
    return legend
  }, [legend, selectedItems, nameMap, reverseNameMap])

  // --- Effective items (hover-inclusive, respects pin/suppress) ---
  const effectiveItems = useMemo(() => {
    if (active && legend.hoveredItem && !pinnedRef.current && suppressRef.current !== legend.hoveredItem) {
      return [legend.hoveredItem]
    }
    return legend.isAllSelected ? [...allItems] as string[] : selectedItems
  }, [active, legend.hoveredItem, legend.isAllSelected, allItems, selectedItems])

  // --- Pinned styling (bold, opacity, hover cue) ---
  const applyPinnedStyling = useCallback(() => {
    const container = containerRef?.current
    if (!container) return
    const pinnedItem = pinnedRef.current
    const pinnedName = pinnedItem ? (nameMap?.[pinnedItem] ?? pinnedItem) : null
    const hoveredName = legend.hoverTrace
    const traceNames = legend.traceNames
    container.querySelectorAll('.legend .traces').forEach(traceEl => {
      const svg = traceEl as SVGElement
      const textEl = traceEl.querySelector('.legendtext') as SVGTextElement | null
      if (!textEl) return
      const name = textEl.textContent?.trim() ?? ''
      if (!traceNames.includes(name)) return
      svg.style.pointerEvents = ''
      if (pinnedName) {
        if (name === pinnedName) {
          textEl.style.fontWeight = '700'
          svg.style.opacity = '1'
        } else if (name === hoveredName) {
          textEl.style.fontWeight = ''
          svg.style.opacity = '0.7'
        } else {
          textEl.style.fontWeight = ''
          svg.style.opacity = '0.4'
        }
      } else {
        textEl.style.fontWeight = ''
      }
    })
  }, [containerRef, legend.hoverTrace, legend.traceNames, nameMap])

  useEffect(() => {
    applyPinnedStyling()
  }, [selectedItems, applyPinnedStyling])

  const onAfterPlot = useCallback(() => {
    legend.attachLegend()
    applyPinnedStyling()
  }, [legend.attachLegend, applyPinnedStyling])

  // --- Container click to unpin ---
  const excludeSelector = [DEFAULT_UNPIN_EXCLUDE, ...unpinExcludeSelectors].join(', ')
  const onContainerClick = useCallback((e: React.MouseEvent) => {
    if (!pinnedRef.current) return
    const target = e.target as HTMLElement
    if (target.closest(excludeSelector)) return
    pinnedRef.current = null
    suppressRef.current = null
    setSelectedItems([...pickerSnapshotRef.current])
  }, [setSelectedItems, excludeSelector])

  // --- Clear pin (for filter badge × buttons, keyboard shortcuts) ---
  const clearPin = useCallback(() => {
    pinnedRef.current = null
    suppressRef.current = null
    setSelectedItems([...pickerSnapshotRef.current])
  }, [setSelectedItems])

  return {
    containerRef,
    traceNames: legend.traceNames,
    hoverTrace: legend.hoverTrace,
    hoveredItem: legend.hoveredItem,
    onLegendDoubleClick: legend.onLegendDoubleClick,

    activeItem: effectiveLegend.activeItem,
    isAllSelected: effectiveLegend.isAllSelected,
    isFaded: effectiveLegend.isFaded,
    effectiveItems,

    onLegendClick: onLegendClick as (event: unknown) => boolean,
    onAfterPlot,
    onContainerClick,
    onPickerChange,
    clearPin,

    isPinned: pinnedRef.current !== null,
  }
}
