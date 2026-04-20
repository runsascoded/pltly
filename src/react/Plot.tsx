import React, { useMemo, useEffect, useRef, useCallback } from 'react'
import type { CSSProperties } from 'react'
import type { Data, Layout, Config, PlotRelayoutEvent } from 'plotly.js'
import { useContainerWidth } from './useContainerWidth'
import { useTheme } from './useTheme'
import { useLegendHover } from './useLegendHover'
import { useSoloTrace } from './useSoloTrace'
import { usePlotlyHoverDismiss } from './usePlotlyHoverDismiss'
import { usePlotlyBrush } from './usePlotlyBrush'
import type { UsePlotlyBrushOptions, BrushSelection } from './usePlotlyBrush'
import { useLegendDragReorder } from './useLegendDragReorder'
import type { UseTraceHighlightReturn } from './useTraceHighlight'
import type { UseCustomHoverReturn } from './useCustomHover'
import { themedLayout } from '../plotly/theme'
import { fadeColor } from '../plotly/fade'
import { autoMobileLayout, autoMobileConfig } from '../mobile/touch'
import { usePlotlyLoader, usePlotlyConfig } from './PlotlyProvider'
import { useAnnotationEvents } from './useAnnotationEvents'

/** CSS that prevents unwanted mobile touch behaviors on the plot container */
const TOUCH_SAFE_STYLE: CSSProperties = {
  WebkitTouchCallout: 'none',
  WebkitUserSelect: 'none',
  userSelect: 'none',
  WebkitTapHighlightColor: 'transparent',
}

export interface PlotProps {
  data: Data[]
  layout?: Partial<Layout>
  config?: Partial<Config>
  style?: CSSProperties
  /** Pre-loaded Plotly instance, or async loader function.
   *  Precedence: this prop > PlotlyProvider > window.Plotly > import('plotly.js') */
  plotly?: typeof import('plotly.js') | (() => Promise<typeof import('plotly.js')>)
  /** Disable automatic mobile touch fixes (default: false) */
  disableMobileFix?: boolean
  /** Disable automatic theme detection (default: false) */
  disableTheme?: boolean
  /** Disable legend hover highlight (default: false) */
  disableLegendHover?: boolean
  /** Disable click-to-solo (default: false) */
  disableSoloTrace?: boolean
  /** Disable hover dismiss on outside click (default: false) */
  disableHoverDismiss?: boolean
  /** Disable solo/pin dismiss on outside click (default: false). When false,
   *  any document-level click outside the plot's legend items / data points
   *  resets the soloed trace, matching the hover-dismiss behavior. */
  disableSoloDismiss?: boolean
  /** External trace highlight state (for custom legends). When provided, disables
      internal legend hover/solo and uses this instead. */
  highlight?: UseTraceHighlightReturn
  /** Trace names for legend interaction (auto-detected from data if omitted) */
  traceNames?: string[]
  /** Loading fallback shown before first render */
  fallback?: React.ReactNode
  onInitialized?: () => void
  onUpdate?: () => void
  onLegendClick?: (data: unknown) => boolean
  onLegendDoubleClick?: () => boolean
  /** Called on Plotly `plotly_hover` event (raw trace hover, not legend hover) */
  onHover?: (event: any) => void
  /** Called on Plotly `plotly_unhover` event */
  onUnhover?: (event: any) => void
  /** Called on pan/zoom (Plotly `plotly_relayout` event) */
  onRelayout?: (event: PlotRelayoutEvent) => void
  /** Called on double-click (Plotly `plotly_doubleclick` event) */
  onDoubleClick?: () => void
  /** Called after every Plotly render completes (Plotly `plotly_afterplot` event) */
  onAfterPlot?: () => void
  /** Enable brush selection. Pass options object or `true` for defaults. */
  brush?: boolean | UsePlotlyBrushOptions
  /** Called when brush selection changes */
  onBrushChange?: (selection: BrushSelection | null) => void
  /** How to handle non-solo traces: 'fade' (opacity/color) or 'hide' (visible: false).
   *  Use 'hide' for stacked bar charts where fading doesn't remove the trace from the stack.
   *  Default: 'fade' */
  soloMode?: 'fade' | 'hide'
  /** Replace Plotly's native hover with custom React hover. When provided,
   *  suppresses native tooltips and wires plotly_hover/unhover to the hook's handlers. */
  customHover?: UseCustomHoverReturn
  /** Enable drag-to-reorder legend items. Callback receives new trace name order. */
  onTraceReorder?: (newOrder: string[]) => void
  /** Called when the active (highlighted) trace changes. null = no trace active. */
  onActiveTraceChange?: (name: string | null) => void
  /** Called when the hovered legend trace changes (transient). null = not hovering. */
  onHoverTraceChange?: (name: string | null) => void
  /** Called when solo/pin is reset (background click, double-click). For consumers
   *  with external solo state (custom legends). */
  onResetSolo?: () => void
  /** Defer margin calculation to rAF after initial render (fork-only, faster first paint).
   *  Overrides PlotlyProvider default. Upstream plotly.js ignores this. */
  deferAutoMargin?: boolean
  /** Opacity for faded (non-active) traces. 0–1. When set, overrides fadeColor's
   *  default HSL desaturation with a flat opacity. */
  fadeOpacity?: number
  /** Font-weight for active legend items. Default: 600 (semi-bold).
   *  Overrides PlotlyProvider default. Set 'normal' to disable bolding. */
  boldWeight?: number | 'bold' | 'normal'
  /** Letter-spacing (px) applied to non-bold legend items to pre-reserve width,
   *  preventing layout shift when bold is applied. 'auto' derives from boldWeight.
   *  Set 0 to disable. Default: 'auto'. Overrides PlotlyProvider default. */
  legendLetterSpacing?: number | 'auto'
  /** Fade the non-associated Y-axis when a trace is highlighted on a dual-axis plot.
   *  When enabled, hovering/pinning a y2 trace fades y1 axis labels+gridlines, and vice versa.
   *  Default: false */
  fadeInactiveAxis?: boolean
  /** Content rendered below the plot. Typically a `<LegendRow>` for custom legends
   *  with icons, buttons, or other toolbar content. */
  legendRow?: React.ReactNode
  /** Secondary traces that follow the active legend item (e.g. rolling averages,
   *  trendlines). Called with the active trace object (or null) and the original
   *  data array. Returned traces are appended after solo/fade and updated via
   *  `Plotly.restyle` (not full re-plot) to avoid hover-reset loops. */
  linkedTraces?: (activeTrace: Data | null, allData: Data[]) => Data[]
  /** Called when a Plotly annotation with `captureevents: true` is clicked.
   *  Receives the annotation index and the annotation object. */
  onClickAnnotation?: (event: { index: number; annotation: any; fullAnnotation: any }) => void
  /** Called when a Plotly annotation with `captureevents: true` is hovered. */
  onHoverAnnotation?: (event: { index: number; annotation: any; fullAnnotation: any }) => void
  /** Called when a Plotly annotation with `captureevents: true` is unhovered. */
  onUnhoverAnnotation?: (event: { index: number; annotation: any; fullAnnotation: any }) => void
}

/**
 * Plotly `<Plot>` component that wires together:
 * - Mobile scroll fix (`dragmode: false` + `fixedrange`)
 * - Touch/selection prevention CSS
 * - Dark/light theme detection (transparent bg by default)
 * - Legend hover highlight (with `fadeColor`)
 * - Click-to-solo traces
 * - Hover dismiss on outside click
 * - Container width detection
 * - Calls `Plotly.react()` directly (no react-plotly.js dependency)
 *
 * All features can be individually disabled.
 */
export function Plot({
  data,
  layout: userLayout,
  config: userConfig,
  style,
  plotly: plotlyProp,
  disableMobileFix = false,
  disableTheme = false,
  disableLegendHover = false,
  disableSoloTrace = false,
  disableHoverDismiss = false,
  disableSoloDismiss = false,
  highlight,
  traceNames: userTraceNames,
  fallback,
  onInitialized: userOnInit,
  onUpdate: userOnUpdate,
  onLegendClick: userOnLegendClick,
  onLegendDoubleClick: userOnLegendDoubleClick,
  onHover: userOnHover,
  onUnhover: userOnUnhover,
  onRelayout,
  onDoubleClick,
  onAfterPlot,
  brush: brushOpt,
  onBrushChange,
  soloMode = 'fade',
  customHover,
  onTraceReorder,
  onActiveTraceChange,
  onHoverTraceChange,
  onResetSolo: userOnResetSolo,
  deferAutoMargin,
  fadeOpacity,
  boldWeight: boldWeightProp,
  legendLetterSpacing: legendLetterSpacingProp,
  fadeInactiveAxis = false,
  legendRow,
  linkedTraces: linkedTracesFn,
  onClickAnnotation,
  onHoverAnnotation,
  onUnhoverAnnotation,
}: PlotProps) {
  const { ref, width } = useContainerWidth()
  const plotDivRef = useRef<HTMLDivElement>(null)
  const initializedRef = useRef(false)
  const annotationClickRef = useRef(false)
  const { theme } = useTheme()
  const hoverDismiss = usePlotlyHoverDismiss(ref)
  const { setup: annotationSetup, cleanup: annotationCleanup } = useAnnotationEvents(ref, plotDivRef, {
    onClickAnnotation: onClickAnnotation ? (e) => {
      annotationClickRef.current = true
      requestAnimationFrame(() => { annotationClickRef.current = false })
      onClickAnnotation(e)
    } : undefined,
    onHoverAnnotation,
    onUnhoverAnnotation,
  })
  const brushOptions = brushOpt === true ? {} : brushOpt || undefined
  const { selection: brushSelection, setup: brushSetup } = usePlotlyBrush(ref, brushOptions)

  const names = useMemo(
    () => userTraceNames ?? data.map(d => d.name).filter((n): n is string => !!n),
    [userTraceNames, data],
  )

  const { handlers: dragReorderHandlers, isDragging } = useLegendDragReorder(ref, names, onTraceReorder)
  const { hoverTrace, handlers: legendHandlers } = useLegendHover(ref, names)
  const { activeTrace, soloTrace, previewTrace, onLegendClick, onLegendDoubleClick, resetSolo } = useSoloTrace(names, hoverTrace)

  // Expose highlight state to consumers
  useEffect(() => { onActiveTraceChange?.(activeTrace) }, [activeTrace, onActiveTraceChange])
  useEffect(() => { onHoverTraceChange?.(hoverTrace) }, [hoverTrace, onHoverTraceChange])

  const providerConfig = usePlotlyConfig()
  const boldWeight = boldWeightProp ?? providerConfig.boldWeight ?? 600

  // Compute letter-spacing for non-bold legend items to reserve width for bold text.
  // Derives from boldWeight when 'auto': heavier weight → more spacing needed.
  const legendLetterSpacingRaw = legendLetterSpacingProp ?? providerConfig.legendLetterSpacing ?? 'auto'
  const letterSpacingPx = useMemo(() => {
    if (legendLetterSpacingRaw === 0) return 0
    if (typeof legendLetterSpacingRaw === 'number') return legendLetterSpacingRaw
    // 'auto': derive from boldWeight
    if (boldWeight === 'normal') return 0
    const w = boldWeight === 'bold' ? 700 : Number(boldWeight)
    if (w >= 700) return 0.8
    if (w >= 600) return 0.6
    return 0.3
  }, [legendLetterSpacingRaw, boldWeight])

  // Bold legend text for active + preview traces, with letter-spacing to reserve width.
  // Must run both on state change AND after Plotly re-renders (which recreates DOM).
  // Skip when internal legend interaction is disabled (external usePinnedLegend or
  // useTraceHighlight manages its own bold/fontWeight styling).
  const applyLegendBold = useCallback(() => {
    if (highlight || (disableLegendHover && disableSoloTrace)) return
    const plotDiv = ref.current
    if (!plotDiv) return
    const legendTexts = plotDiv.querySelectorAll('.legend .traces .legendtext')
    const weight = boldWeight === 'normal' ? '' : String(boldWeight)
    legendTexts.forEach(el => {
      const svgEl = el as SVGElement
      const name = el.textContent?.trim() ?? ''
      const active = name === activeTrace || name === previewTrace
      svgEl.style.fontWeight = active ? weight : ''
      // Always apply letter-spacing to non-bold items so bold expansion is pre-reserved.
      // Active (bold) items get no letter-spacing since their natural width is wider.
      if (letterSpacingPx > 0) {
        svgEl.style.letterSpacing = active ? '' : `${letterSpacingPx}px`
      } else {
        svgEl.style.letterSpacing = ''
      }
    })
  }, [highlight, disableLegendHover, disableSoloTrace, activeTrace, previewTrace, ref, boldWeight, letterSpacingPx])
  useEffect(applyLegendBold, [applyLegendBold])

  // On dual-axis plots, fade the Y-axis not associated with the active trace.
  // Derives axis from trace.yaxis ('y2' → yaxis2, default → yaxis).
  const applyAxisFade = useCallback(() => {
    const plotDiv = ref.current
    if (!plotDiv || !fadeInactiveAxis) return
    // Determine which axis the active trace belongs to
    const effectiveActive = highlight ? highlight.activeTrace : activeTrace
    let activeAxis: string | null = null
    if (effectiveActive) {
      const trace = data.find(t => t.name === effectiveActive)
      if (trace) {
        const ya = (trace as any).yaxis as string | undefined
        activeAxis = ya ?? 'y'
      }
    }
    // Map: 'y' → ['ytick', 'ygrid', 'g-ytitle'], 'y2' → ['y2tick', 'y2grid', 'g-y2title']
    const axisPairs = [
      { key: 'y', classes: ['ytick', 'ygrid', 'g-ytitle'] },
      { key: 'y2', classes: ['y2tick', 'y2grid', 'g-y2title'] },
    ]
    for (const { key, classes } of axisPairs) {
      const shouldFade = activeAxis !== null && activeAxis !== key
      const opacity = shouldFade ? '0.2' : ''
      for (const cls of classes) {
        plotDiv.querySelectorAll(`.${cls}`).forEach(el => {
          ;(el as SVGElement).style.opacity = opacity
        })
      }
    }
  }, [ref, fadeInactiveAxis, activeTrace, highlight, data])
  useEffect(applyAxisFade, [applyAxisFade])

  const mergedLayout = useMemo<Partial<Layout>>(() => {
    const base: Partial<Layout> = {}
    if (!disableTheme) Object.assign(base, themedLayout(theme))
    if (!disableMobileFix) Object.assign(base, autoMobileLayout())
    const merged = { ...base, ...userLayout }
    // Deep-merge axis objects so user xaxis/yaxis don't clobber themed gridcolor etc.
    for (const key of ['xaxis', 'yaxis', 'xaxis2', 'yaxis2'] as const) {
      if (base[key] && userLayout?.[key]) {
        ;(merged as any)[key] = { ...base[key], ...userLayout[key] }
      }
    }
    if (customHover) merged.hovermode = 'x'
    return merged
  }, [disableTheme, disableMobileFix, theme, userLayout, customHover])

  const mergedConfig = useMemo<Partial<Config>>(() => {
    const base: Partial<Config> = { responsive: true, displayModeBar: false }
    if (!disableMobileFix) Object.assign(base, autoMobileConfig())
    const merged: any = { ...base, ...userConfig }
    // deferAutoMargin: prop overrides provider, provider overrides default (off)
    const dam = deferAutoMargin ?? providerConfig.deferAutoMargin
    if (dam !== undefined) merged.deferAutoMargin = dam
    return merged as Partial<Config>
  }, [disableMobileFix, userConfig, deferAutoMargin, providerConfig.deferAutoMargin])

  const styledData = useMemo(() => {
    if (highlight) return highlight.fadeTraces(data)
    if (disableLegendHover && disableSoloTrace) return data
    if (!activeTrace) {
      // Plotly.react doesn't revert attrs that become undefined in new data,
      // so opacity/line.width set during fade/highlight stays stuck on reset.
      // Force-emit user values (or defaults) to clear any stale _fullData state.
      return data.map(trace => {
        const out: any = { ...trace, opacity: (trace as any).opacity ?? 1 }
        const line = 'line' in trace ? trace.line : undefined
        if (typeof line === 'object' && line) {
          out.line = { ...line, width: (line as any).width ?? 2 }
        }
        return out as Data
      })
    }
    return data.map(trace => {
      if (trace.name === activeTrace) {
        const line = 'line' in trace ? trace.line : undefined
        if (typeof line === 'object' && line) {
          return { ...trace, line: { ...line, width: Math.min(((line as any).width ?? 2) + 2, 8) } } as Data
        }
        return trace
      }
      if (soloMode === 'hide') return { ...trace, visible: 'legendonly' } as Data
      if (fadeOpacity !== undefined) return { ...trace, opacity: fadeOpacity } as Data
      const line = 'line' in trace ? trace.line : undefined
      const color = typeof line === 'object' && line && 'color' in line
        ? (line as { color?: string }).color
        : undefined
      if (!color || !color.startsWith('#')) return { ...trace, opacity: 0.3 } as Data
      return { ...trace, line: { ...line, color: fadeColor(color) } } as Data
    })
  }, [data, highlight, activeTrace, disableLegendHover, disableSoloTrace, soloMode, fadeOpacity])

  // Suppress native hover when customHover is active
  const finalData = useMemo(() => {
    if (!customHover) return styledData
    return styledData.map(trace => {
      const t = trace as any
      const patched: any = { ...t, hoverinfo: 'none' }
      delete patched.hovertemplate
      return patched as Data
    })
  }, [styledData, customHover])

  // --- Linked traces: secondary traces that follow the active legend item ---
  // Store callback in ref to avoid re-render on callback identity change.
  const linkedTracesFnRef = useRef(linkedTracesFn)
  linkedTracesFnRef.current = linkedTracesFn
  const linkedCountRef = useRef(0)

  // Compute initial linked traces (with no active trace) for the first render.
  // This is only used for the initial Plotly.react call; subsequent updates
  // use Plotly.restyle to avoid the hover-reset re-render loop.
  const initialLinked = useMemo(() => {
    if (!linkedTracesFn) return []
    return linkedTracesFn(null, data)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally only depends on data
  }, [data, !!linkedTracesFn])

  // Append linked traces to finalData for Plotly.react
  const plotData = useMemo(() => {
    if (initialLinked.length === 0) {
      linkedCountRef.current = 0
      return finalData
    }
    linkedCountRef.current = initialLinked.length
    return [...finalData, ...initialLinked]
  }, [finalData, initialLinked])

  // Forward brush selection changes to callback
  useEffect(() => {
    if (brushOpt && onBrushChange) onBrushChange(brushSelection)
  }, [brushOpt, onBrushChange, brushSelection])

  // Raise the active trace's SVG group above others (SVG paints last-on-top)
  const effectiveActiveTrace = highlight ? highlight.activeTrace : activeTrace
  const raiseActiveTrace = useCallback(() => {
    const plotDiv = plotDivRef.current
    if (!plotDiv || !effectiveActiveTrace) return
    const idx = plotData.findIndex(t => t.name === effectiveActiveTrace)
    if (idx < 0) return
    const traceGroups = plotDiv.querySelectorAll('.plot .trace')
    const el = traceGroups[idx]
    if (el?.parentNode) el.parentNode.appendChild(el)
  }, [effectiveActiveTrace, plotData])

  const useInternalLegend = !highlight
  const afterRender = useCallback((isInit: boolean) => {
    // Always attach legend handlers if hover callbacks are provided (even when fade is disabled)
    if (useInternalLegend && (!disableLegendHover || onActiveTraceChange || onHoverTraceChange)) {
      if (isInit) legendHandlers.onInitialized()
      else legendHandlers.onUpdate()
    }
    if (!disableHoverDismiss) hoverDismiss()
    if (brushOpt) brushSetup()
    if (onTraceReorder) dragReorderHandlers.onUpdate()
    raiseActiveTrace()
    applyLegendBold()
    applyAxisFade()
    annotationSetup()
    onAfterPlot?.()
    if (isInit) userOnInit?.()
    else userOnUpdate?.()
  }, [useInternalLegend, disableLegendHover, onActiveTraceChange, onHoverTraceChange, disableHoverDismiss, brushOpt, onTraceReorder, legendHandlers, hoverDismiss, brushSetup, dragReorderHandlers, raiseActiveTrace, applyLegendBold, applyAxisFade, annotationSetup, onAfterPlot, userOnInit, userOnUpdate])

  // Track pltly's own handlers so we can remove only those on re-bind,
  // without wiping Plotly's internal handlers (which live on a separate
  // emitter) or any user-added handlers outside pltly.
  const pltlyHandlersRef = useRef<Map<string, Function>>(new Map())

  // Plotly event wiring (called after each Plotly.react when initializedRef was reset)
  const bindEvents = useCallback((plotDiv: HTMLDivElement) => {
    const el = plotDiv as any
    // Remove only pltly's previously-bound handlers (not all listeners)
    for (const [evt, fn] of pltlyHandlersRef.current) {
      el.removeListener?.(evt, fn)
    }
    pltlyHandlersRef.current.clear()

    const bind = (evt: string, fn: Function) => {
      el.on?.(evt, fn)
      pltlyHandlersRef.current.set(evt, fn)
    }

    bind('plotly_legendclick', (event: any) => {
      if (isDragging()) return false
      // Always intercept clicks when callbacks are provided (prevents Plotly's native toggle)
      if (useInternalLegend && (!disableSoloTrace || onActiveTraceChange)) {
        return onLegendClick(event)
      }
      return userOnLegendClick?.(event) ?? true
    })
    bind('plotly_legenddoubleclick', () => {
      if (isDragging()) return false
      userOnResetSolo?.()
      if (useInternalLegend && (!disableSoloTrace || onActiveTraceChange)) {
        return onLegendDoubleClick()
      }
      return userOnLegendDoubleClick?.() ?? true
    })
    if (onRelayout) bind('plotly_relayout', onRelayout)
    if (onDoubleClick) bind('plotly_doubleclick', onDoubleClick)
    if (customHover) {
      bind('plotly_hover', customHover.handleHover)
      bind('plotly_unhover', customHover.handleUnhover)
      bind('plotly_click', customHover.handleClick)
    } else {
      if (userOnHover) bind('plotly_hover', userOnHover)
      if (userOnUnhover) bind('plotly_unhover', userOnUnhover)
    }
    // Annotation click/hover events are wired via native DOM in
    // useAnnotationEvents (called from afterRender), not via Plotly's
    // event emitter — see annotation-events-native-dom spec.
    // Re-apply legend bold after every Plotly render (handles deferred redraws
    // that recreate legend SVG after applyLegendBold already ran)
    bind('plotly_afterplot', applyLegendBold)
  }, [useInternalLegend, disableSoloTrace, onActiveTraceChange, onLegendClick, onLegendDoubleClick, userOnLegendClick, userOnLegendDoubleClick, userOnHover, userOnUnhover, onRelayout, onDoubleClick, customHover, isDragging, applyLegendBold])

  // Outside-click dismiss: any document click (or touch) outside legend items /
  // trace data points resets solo state. Mirrors `usePlotlyHoverDismiss` so solo
  // and hover dismiss have consistent semantics. Includes clicks on the plot's
  // own background as well as the surrounding page.
  useEffect(() => {
    if (disableSoloTrace || disableSoloDismiss) return
    const handler = (e: Event) => {
      const target = e.target as Element | null
      if (!target) return
      // Don't unpin if clicking on a legend item (handled by plotly_legendclick)
      if (target.closest('.legend .traces')) return
      // Don't unpin if clicking on a trace data point
      if (target.closest('.trace')) return
      // Don't unpin if clicking on an annotation (handled by plotly_clickannotation).
      // Check both DOM (.annotation) and the ref flag — Plotly's drag cover
      // intercepts mouseup so the DOM target may be the cover, not .annotation.
      if (target.closest('.annotation') || annotationClickRef.current) return
      resetSolo()
      userOnResetSolo?.()
    }
    document.addEventListener('mouseup', handler)
    document.addEventListener('touchend', handler)
    return () => {
      document.removeEventListener('mouseup', handler)
      document.removeEventListener('touchend', handler)
    }
  }, [disableSoloTrace, disableSoloDismiss, resetSolo, userOnResetSolo])

  const providerLoader = usePlotlyLoader()

  const loadPlotly = useMemo(() => {
    if (typeof plotlyProp === 'function') return plotlyProp
    if (plotlyProp) return () => Promise.resolve(plotlyProp)
    if (providerLoader) return providerLoader
    // Check for globally loaded Plotly (e.g. CDN script tag)
    const win = (window as any).Plotly
    if (win) return () => Promise.resolve(win as typeof import('plotly.js'))
    // No Plotly source configured — provide or use PlotlyProvider
    return null
  }, [plotlyProp, providerLoader])

  // Call Plotly.react() when data/layout/config change
  useEffect(() => {
    const plotDiv = plotDivRef.current
    if (!plotDiv || width <= 0 || !loadPlotly) return

    loadPlotly().then(P => {
      if (!plotDivRef.current) return
      ;(plotDivRef.current as any)._Plotly = P
      ;(plotDivRef.current as any)._linkedTracesFn = linkedTracesFnRef.current
      P.react(plotDivRef.current, plotData, mergedLayout, mergedConfig).then(() => {
        if (!initializedRef.current) {
          initializedRef.current = true
          bindEvents(plotDivRef.current!)
          afterRender(true)
        } else {
          afterRender(false)
        }
      })
    })

    // Reset initialized flag on cleanup so bindEvents runs again after
    // StrictMode remount or dep change (Plotly.purge in the unmount effect
    // removes all event bindings, so they must be re-bound).
    return () => { initializedRef.current = false }
  }, [plotData, mergedLayout, mergedConfig, width, afterRender, bindEvents, loadPlotly])

  // When activeTrace changes, restyle linked traces via Plotly.restyle
  // (bypasses React render cycle, avoids hover-reset loop).
  useEffect(() => {
    const fn = linkedTracesFnRef.current
    if (!fn || linkedCountRef.current === 0) return
    const plotDiv = plotDivRef.current
    if (!plotDiv) return

    const activeData = activeTrace ? data.find(t => t.name === activeTrace) ?? null : null
    const linked = fn(activeData as Data | null, data)
    if (linked.length === 0) return

    // Load Plotly and restyle just the linked trace indices
    loadPlotly?.().then(P => {
      if (!plotDivRef.current) return
      const baseCount = finalData.length
      for (let i = 0; i < linked.length; i++) {
        const traceIdx = baseCount + i
        const trace = linked[i] as any
        const update: Record<string, any> = {}
        for (const key of Object.keys(trace)) {
          const val = trace[key]
          // Plotly.restyle expects arrays for per-trace values
          update[key] = Array.isArray(val) ? [val] : val
        }
        P.restyle(plotDivRef.current!, update, [traceIdx])
      }
    })
  }, [activeTrace, data, finalData.length, loadPlotly])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      annotationCleanup()
      const plotDiv = plotDivRef.current
      if (!plotDiv || !loadPlotly) return
      loadPlotly().then(P => P.purge(plotDiv))
    }
  }, [loadPlotly, annotationCleanup])

  // Outside-touch dismiss for customHover
  useEffect(() => {
    if (!customHover) return
    const container = ref.current
    if (!container) return
    const onTouchOutside = (e: TouchEvent) => {
      if (!container.contains(e.target as Node)) {
        customHover.dismiss()
      }
    }
    document.addEventListener('touchstart', onTouchOutside, { passive: true })
    return () => document.removeEventListener('touchstart', onTouchOutside)
  }, [customHover, ref])

  const containerStyle: CSSProperties = {
    width: '100%',
    ...(disableMobileFix ? {} : TOUCH_SAFE_STYLE),
    ...style,
  }

  const onMouseLeave = customHover?.handleMouseLeave

  return (
    <div ref={ref} style={containerStyle} onContextMenu={disableMobileFix ? undefined : e => e.preventDefault()} onMouseLeave={onMouseLeave}>
      {width > 0
        ? <div ref={plotDivRef} style={{ width: '100%', height: '100%' }} />
        : (fallback ?? <div style={{ width: '100%', height: '100%' }} />)
      }
      {legendRow}
    </div>
  )
}
