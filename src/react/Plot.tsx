import React, { useMemo, useEffect, useRef, useCallback } from 'react'
import type { ComponentType, CSSProperties } from 'react'
import type { Data, Layout, Config, PlotRelayoutEvent } from 'plotly.js'
import { useContainerWidth } from './useContainerWidth'
import { usePlotlyAutosize } from './usePlotlyAutosize'
import { useTheme } from './useTheme'
import { useMatchMedia } from './useMatchMedia'
import { useLegendHover } from './useLegendHover'
import { useActiveTrace } from '../interaction/useActiveTrace'
import { useOutsideDismiss } from '../interaction/useOutsideDismiss'
import { mergePlotLayouts } from './mergePlotLayouts'
import { usePlotlyHoverDismiss } from './usePlotlyHoverDismiss'
import { useUnifiedHoverY } from './useUnifiedHoverY'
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
import { fadeTargets, flattenStyle, soloEmptiedYAxes, soloVisibility, type StyleFn, type StyleOverride } from '../interaction/fade'

/** CSS that prevents unwanted mobile touch behaviors on the plot container */
const TOUCH_SAFE_STYLE: CSSProperties = {
  WebkitTouchCallout: 'none',
  WebkitUserSelect: 'none',
  userSelect: 'none',
  WebkitTapHighlightColor: 'transparent',
}


/** Read a dot-path on a (possibly nested) trace object. Returns undefined
 *  if any segment is missing. */
/** Copy a trace so pltly owns the objects it hands plotly: `Plotly.restyle`
 *  (via `applyFadeSolo`) writes attrs and `_pltlyOrigs` into `gd.data[i]` in
 *  place, which must not leak into the consumer's objects (and so into any
 *  other `<Plot>` sharing them). Plain objects are copied recursively (restyle
 *  writes nested paths like `line.width`); arrays are kept by reference
 *  (restyle replaces them, never mutates). */
function ownTrace<T>(value: T): T {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value
  if (Object.getPrototypeOf(value) !== Object.prototype) return value
  const out: any = {}
  for (const [k, v] of Object.entries(value)) out[k] = ownTrace(v)
  return out
}

/** Layout key of a y axis id: `'y2'` → `'yaxis2'`. */
const yAxisName = (id: string) => `yaxis${id.slice(1)}`

function readDotPath(obj: any, path: string): any {
  let cur = obj
  for (const seg of path.split('.')) {
    if (cur == null) return undefined
    cur = cur[seg]
  }
  return cur
}

/** Set a dot-path attr (`line.width`) on a trace in place, creating
 *  intermediate objects as needed. `null`/`undefined` deletes the attr (the
 *  in-place analogue of `Plotly.restyle(…, null)` resetting to default). */
function writeDotPath(obj: any, path: string, value: any): void {
  const segs = path.split('.')
  const last = segs.pop()!
  let cur = obj
  for (const seg of segs) cur = (cur[seg] ??= {})
  if (value == null) delete cur[last]
  else cur[last] = value
}

/** A `<Plot>` renderer other than plotly: gets all of `<Plot>`'s props. */
export type PlotBackend = ComponentType<PlotProps>

export interface PlotProps {
  /** Renderer: `'plotly'` (default), or a component taking these props, e.g. `SvgBackend` from
   *  `pltly/react/svg` (`pltly/svg`'s `<SvgPlot>`, experimental; see specs/svg-backend.md), which throws
   *  `UnsupportedFeatureError` naming any prop it doesn't support yet. Passed in rather than named, so
   *  apps that only use plotly don't bundle the SVG backend. */
  backend?: 'plotly' | PlotBackend
  /** SVG backend only: `false` downgrades unsupported `data`/`layout` attributes from throwing
   *  `UnsupportedFeatureError` to warnings. Default `true`. */
  strict?: boolean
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
  /** With `hovermode: 'x unified'`: keep the hover box's top here, px from the figure's top. By default
   *  it moves up and down with the hovered points. */
  unifiedHoverY?: number
  /** Disable solo/pin dismiss on outside click (default: false). When false,
   *  any document-level click outside the plot's legend items / data points
   *  / annotations / `[data-pltly-keep-pin]` regions resets the soloed
   *  trace, matching the hover-dismiss behavior. Consumers can mark
   *  controls (toggles, dropdowns, etc.) with `data-pltly-keep-pin` so
   *  clicks there preserve the pin. */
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
  /** Controlled solo/pin. When provided (incl. `null`), pltly's internal solo
   *  state is ignored; the parent owns it. Pair with `onSoloTraceChange`.
   *  Useful for sharing a pin across multiple plots (bidirectional brushing). */
  soloTrace?: string | null
  /** Fires when user interaction would change the solo value. In controlled
   *  mode, pass the new value back via `soloTrace` to complete the update. */
  onSoloTraceChange?: (name: string | null) => void
  /** External active-trace signal (typically another plot's local active). Fills
   *  in the visual brush (fade + bold + linked traces) when there's no local
   *  hover/pin, enabling cross-plot hover brushing. `onActiveTraceChange` still
   *  fires only for local activity. */
  externalActiveTrace?: string | null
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
  /** Plotly attribute overrides applied to the active (hovered/pinned) trace.
   *  Receives the trace and its index; returns a Plotly attribute bag (nested
   *  objects ok — flattened to dot-paths internally) or null/undefined for no
   *  override. Applied via grouped scalar `Plotly.restyle` (no full re-plot).
   *  Reapplied in `afterplot` so a subsequent `Plotly.react` re-installs it. */
  activeStyle?: StyleFn
  /** Plotly attribute overrides applied to inactive traces while *some* trace
   *  is active. When omitted but fade is enabled, defaults to `{ opacity:
   *  fadeOpacity ?? 1 }` (today's behavior). When `null`/undefined is returned
   *  for a trace, no override is applied. Same restyle/reapply semantics as
   *  `activeStyle`. Ignored under `soloMode: 'hide'`. */
  inactiveStyle?: StyleFn
}

export type { StyleOverride, StyleFn }
export { mergePlotLayouts }

/**
 * `<Plot>`: dispatches on `backend` (split here so neither backend's hooks are conditional).
 */
export function Plot(props: PlotProps) {
  const { backend: Backend = 'plotly' } = props
  if (Backend === 'plotly') return <PlotlyPlot {...props} />
  if (typeof Backend === 'string') {
    throw new Error(`<Plot backend="${Backend}">: pass the backend component, e.g. \`backend={SvgBackend}\` from 'pltly/react/svg'`)
  }
  return <Backend {...props} />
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
export function PlotlyPlot({
  backend: _backend,
  strict: _strict,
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
  unifiedHoverY,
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
  soloTrace: soloTraceProp,
  onSoloTraceChange,
  externalActiveTrace,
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
  activeStyle,
  inactiveStyle,
}: PlotProps) {
  const { ref, width } = useContainerWidth()
  const plotDivRef = useRef<HTMLDivElement>(null)
  const initializedRef = useRef(false)
  const annotationClickRef = useRef(false)
  const { theme } = useTheme()
  // Reactive touch detection: re-evaluate when `(hover: hover)` flips (e.g.
  // toggling Chrome DevTools' mobile mode), so mobile-safe overrides follow
  // live UA changes instead of being captured once at mount.
  const isTouch = !useMatchMedia('(hover: hover)')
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
  // Effective active trace for visuals: local `pinned ?? hovered`, else the
  // external cross-plot signal (for bidirectional hover brushing). Reports
  // LOCAL activity to consumers (shared with the SVG backend).
  const { activeTrace, soloTrace, onLegendClick, onLegendDoubleClick, resetSolo } = useActiveTrace(names, hoverTrace, {
    soloTrace: soloTraceProp,
    onSoloTraceChange,
    externalActiveTrace,
    onActiveTraceChange,
    onHoverTraceChange,
  })

  const providerConfig = usePlotlyConfig()
  const boldWeight = boldWeightProp ?? providerConfig.boldWeight ?? 600

  // Compute letter-spacing for non-bold legend items to reserve width for bold text.
  // Derives from boldWeight when 'auto': heavier weight → more spacing needed.
  // Letter-spacing pre-reservation disabled by default — it caused a one-time
  // layout shift on first hover because Plotly's initial legend layout didn't
  // account for the letter-spacing added post-render.
  const legendLetterSpacingRaw = legendLetterSpacingProp ?? providerConfig.legendLetterSpacing ?? 0
  const letterSpacingPx = useMemo(() => {
    if (typeof legendLetterSpacingRaw === 'number') return legendLetterSpacingRaw
    return 0
  }, [legendLetterSpacingRaw])

  // Bold legend text for active + preview traces, with letter-spacing to reserve width.
  // Must run both on state change AND after Plotly re-renders (which recreates DOM).
  // Skip when the caller is using an external system (`highlight`) that manages
  // bold/fontWeight itself. Disable flags suppress pltly's own visual fade, but
  // bold is a state reflection — when the caller opts into state tracking via
  // `onActiveTraceChange`, they expect pltly to bold the active LI.
  const applyLegendBold = useCallback(() => {
    if (highlight) return
    if (disableLegendHover && disableSoloTrace && !onActiveTraceChange && !onHoverTraceChange) return
    const plotDiv = ref.current
    if (!plotDiv) return
    const legendTexts = plotDiv.querySelectorAll('.legend .traces .legendtext')
    const weight = boldWeight === 'normal' ? '' : String(boldWeight)
    legendTexts.forEach(el => {
      const svgEl = el as SVGElement
      const name = el.textContent?.trim() ?? ''
      const active = name === soloTrace
      svgEl.style.fontWeight = active ? weight : ''
      // Always apply letter-spacing to non-bold items so bold expansion is pre-reserved.
      // Active (bold) items get no letter-spacing since their natural width is wider.
      if (letterSpacingPx > 0) {
        svgEl.style.letterSpacing = active ? '' : `${letterSpacingPx}px`
      } else {
        svgEl.style.letterSpacing = ''
      }
    })
  }, [highlight, disableLegendHover, disableSoloTrace, onActiveTraceChange, onHoverTraceChange, soloTrace, ref, boldWeight, letterSpacingPx])
  useEffect(applyLegendBold, [applyLegendBold])
  // Ref, so `applyFadeSolo` can re-bold after its restyles without taking
  // `applyLegendBold` (whose identity flips per pin) as a dep.
  const applyLegendBoldRef = useRef(applyLegendBold)
  applyLegendBoldRef.current = applyLegendBold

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

  // `activeTrace` is only consumed inside this memo under `soloMode: 'hide'`
  // (the autorange-on-solo branch below). In the default `'fade'` mode the
  // value is unused, so we MUST NOT include it in the dep list — otherwise
  // every legend-hover flip rebuilds `mergedLayout`, which makes the main
  // `Plotly.react` effect dispatch a full re-plot per hover. That re-plot
  // resets `opacity`/etc. to defaults; `applyFadeSolo` then immediately
  // restyles back to the faded values — one visible flicker per hover, plus
  // a stream of `react` calls when the cursor sweeps the legend column.
  // Gating the dep on `'hide'` keeps the atomic 'hide'-mode update path
  // (single `Plotly.react` carries visibility + autorange together) while
  // making 'fade' mode's mergedLayout referentially stable across hovers.
  const hideActiveTrace = soloMode === 'hide' && !highlight ? activeTrace : null
  // Y axes that soloing leaves empty, joined (a string, so a new `data` array alone doesn't rebuild
  // `mergedLayout`), and the ranges they had before it.
  const emptiedYAxes = useMemo(() => soloEmptiedYAxes(data as any[], hideActiveTrace).join(), [data, hideActiveTrace])
  const unsoloedRangesRef = useRef<Record<string, [number, number]>>({})
  const mergedLayout = useMemo<Partial<Layout>>(() => {
    // Layer order: theme → mobile-safe → user.
    const themed = disableTheme ? {} : themedLayout(theme)
    const mobile = disableMobileFix ? {} : autoMobileLayout(isTouch)
    const merged: any = mergePlotLayouts(themed, mobile, userLayout ?? {})
    if (customHover) merged.hovermode = 'x'
    // In `soloMode: 'hide'` with an active trace, override the consumer's
    // pinned y-axis to autorange so the visible-only data is fit. The
    // consumer's pin is intended for the all-traces case (stable height
    // when nothing is soloed); soloing requires recomputing. This used to
    // be dispatched as a separate `Plotly.relayout({yaxis.autorange:true})`
    // by `applyFadeSolo` — folding it here keeps it atomic with the
    // visibility change in the single `Plotly.react` dispatch.
    if (hideActiveTrace) {
      merged.yaxis = { ...(merged.yaxis ?? {}), autorange: true, range: undefined }
      for (const id of emptiedYAxes.split(',')) {
        const range = unsoloedRangesRef.current[id]
        if (range) merged[yAxisName(id)] = { ...merged[yAxisName(id)], autorange: false, range }
      }
    }
    return merged
  }, [disableTheme, disableMobileFix, theme, userLayout, customHover, isTouch, hideActiveTrace, emptiedYAxes])
  const { remeasure, resizes } = usePlotlyAutosize(plotDivRef, mergedLayout, width > 0)
  useUnifiedHoverY(ref, mergedLayout.hovermode === 'x unified' ? unifiedHoverY : undefined)

  const mergedConfig = useMemo<Partial<Config>>(() => {
    const base: Partial<Config> = { responsive: true, displayModeBar: false }
    if (!disableMobileFix) Object.assign(base, autoMobileConfig(isTouch))
    const merged: any = { ...base, ...userConfig }
    // deferAutoMargin: prop overrides provider, provider overrides default (off)
    const dam = deferAutoMargin ?? providerConfig.deferAutoMargin
    if (dam !== undefined) merged.deferAutoMargin = dam
    return merged as Partial<Config>
  }, [disableMobileFix, userConfig, deferAutoMargin, providerConfig.deferAutoMargin, isTouch])

  // Trace data passes through without fade styling — fading is applied via
  // Plotly.restyle (below) for instant hover/pin without Plotly.react overhead.
  // Copied once per `data` identity (`ownTrace`), so restyles mutate pltly's
  // objects, not the consumer's; stable across hovers, which the in-place
  // pre-react fade (e2e/fade-linked-atomic) relies on.
  const ownedData = useMemo(() => data.map(ownTrace), [data])
  const styledData = useMemo(() => {
    if (highlight) return highlight.fadeTraces(ownedData)
    return ownedData
  }, [ownedData, highlight])

  // --- Restyle-based fade/solo ---
  // Apply opacity/visibility changes via Plotly.restyle instead of mutating
  // trace data. This avoids the React render → Plotly.react cycle on every
  // hover, making legend interaction instant.
  const soloModeRef = useRef(soloMode)
  soloModeRef.current = soloMode
  const fadeOpacityRef = useRef(fadeOpacity)
  fadeOpacityRef.current = fadeOpacity
  const activeTraceRef = useRef(activeTrace)
  activeTraceRef.current = activeTrace
  const activeStyleRef = useRef(activeStyle)
  activeStyleRef.current = activeStyle
  const inactiveStyleRef = useRef(inactiveStyle)
  inactiveStyleRef.current = inactiveStyle

  /** Reapply fade/solo visibility to the current Plotly trace set. Idempotent —
   *  safe to call on both activeTrace change AND after each `Plotly.react`
   *  (which resets `visible` flags to defaults on new trace arrays).
   *
   *  In `'hide'` mode this is a single-attr (`visible`) fast path. In `'fade'`
   *  mode (default), `activeStyle` / `inactiveStyle` callbacks describe per-
   *  trace attribute overrides; absent `inactiveStyle` defaults to a flat
   *  `opacity: fadeOpacity ?? 0.3` (preserving today's behavior).
   *
   *  In the 'fade' branch, restyles are grouped by (attr, value) and issued
   *  as scalar `Plotly.restyle({attr: val}, [idxs])` calls — array-form
   *  restyles don't repaint bar-trace SVGs (see commit history). The 'hide'
   *  branch is unaffected by that warning: it uses `Plotly.update` with a
   *  per-trace `visible` array, which routes through a layout-affecting
   *  path and does force a repaint. Originals (for fade) are stashed on
   *  the trace object itself (`trace._pltlyOrigs`) so a `Plotly.react`
   *  data swap (new trace objects) naturally clears them. */
  const applyFadeSolo = useCallback((inPlace?: Data[]) => {
    if (highlight || (disableLegendHover && disableSoloTrace)) return
    const plotDiv = plotDivRef.current as any
    if (!plotDiv?.data || !plotDiv._Plotly) return
    const P = plotDiv._Plotly
    const traces: any[] = inPlace ?? plotDiv.data
    const mode = soloModeRef.current
    const fop = fadeOpacityRef.current
    const active = activeTraceRef.current
    const aStyle = activeStyleRef.current
    const iStyle = inactiveStyleRef.current

    // 'hide' mode: no-op here. Visibility is baked into `plotData` via
    // `dataWithSoloVisibility` and applied atomically by the main
    // `Plotly.react` effect on every `activeTrace` change — one call,
    // one paint, no intermediate "tiny bars at old wide y-range" frame
    // or "linked trace lags behind visibility update" flicker. See
    // pltly/specs/react-driven-architecture.md.
    if (mode === 'hide') return

    // 'fade' mode: arbitrary attrs via activeStyle / inactiveStyle. Default
    // inactive (when iStyle omitted) synthesizes `{ opacity: fop ?? 0.3 }`.
    type Group = { value: any; idxs: number[] }
    const groupsByAttr = new Map<string, Map<string, Group>>()
    const targetAttrsByIndex = new Map<number, Set<string>>()

    const queue = (i: number, attr: string, value: any) => {
      let byValue = groupsByAttr.get(attr)
      if (!byValue) groupsByAttr.set(attr, byValue = new Map())
      const valueKey = JSON.stringify(value ?? null)
      const existing = byValue.get(valueKey)
      if (existing) existing.idxs.push(i)
      else byValue.set(valueKey, { value, idxs: [i] })
      let attrs = targetAttrsByIndex.get(i)
      if (!attrs) targetAttrsByIndex.set(i, attrs = new Set())
      attrs.add(attr)
    }

    // Per-trace targets, incl. the legendgroup shadow-trace matching and the
    // `hoverinfo: 'skip'` exemption (see `fadeTargets` / `traceActivity`).
    const targets = fadeTargets(traces, active, { fadeOpacity: fop, activeStyle: aStyle, inactiveStyle: iStyle })
    for (let i = 0; i < traces.length; i++) {
      const trace = traces[i] as any
      const style = targets[i]
      if (style) {
        const flat = flattenStyle(style)
        for (const [attr, value] of Object.entries(flat)) {
          // Save original on first override per (trace, attr) so reset can
          // restore precisely. Stored on the trace object itself — when
          // `Plotly.react` swaps in new trace objects, the marker is gone
          // and bookkeeping starts fresh against the new baseline.
          const origs = (trace._pltlyOrigs ??= {})
          if (!(attr in origs)) origs[attr] = readDotPath(trace, attr) ?? null
          queue(i, attr, value)
        }
      }
    }

    // Restore attrs that were previously overridden on a trace but aren't
    // in the new target. Read from the per-trace `_pltlyOrigs` snapshot.
    for (let i = 0; i < traces.length; i++) {
      const trace = traces[i] as any
      const origs = trace._pltlyOrigs
      if (!origs) continue
      const newAttrs = targetAttrsByIndex.get(i)
      for (const attr of Object.keys(origs)) {
        if (!newAttrs?.has(attr)) {
          queue(i, attr, origs[attr])
          delete origs[attr]
        }
      }
      if (Object.keys(origs).length === 0) delete trace._pltlyOrigs
    }

    // In-place mode: the caller is about to `Plotly.react` these very trace
    // objects, so write the targets into them and let that react draw the
    // fade — atomically with whatever else it carries (e.g. a moved linked
    // trace). A separate `Plotly.restyle` would paint the fade a frame early.
    if (inPlace) {
      for (const [attr, byValue] of groupsByAttr) {
        for (const { value, idxs } of byValue.values()) {
          for (const i of idxs) writeDotPath(traces[i], attr, value)
        }
      }
      return
    }

    // Re-bucket by idx-signature so all attrs targeting the exact same set
    // of trace indices coalesce into one `Plotly.restyle` call. For the
    // typical hover this is two batches: one for the active trace's full
    // attr bag, one for inactive traces sharing a uniform style. Each
    // restyle's value is still scalar (or array-wrapped to suppress
    // Plotly's per-index fan-out), so `bfeba44`'s bar-paint invariant
    // holds — only the *dispatch* is collapsed.
    type Bundle = { idxs: number[]; attrs: Record<string, any> }
    const bundles = new Map<string, Bundle>()
    for (const [attr, byValue] of groupsByAttr) {
      for (const { value, idxs } of byValue.values()) {
        const key = idxs.join(',')
        let b = bundles.get(key)
        if (!b) bundles.set(key, b = { idxs, attrs: {} })
        b.attrs[attr] = Array.isArray(value) ? [value] : value
      }
    }
    if (bundles.size === 0) return

    // Pin the current axis ranges BEFORE restyling, so the restyle can't
    // autorange and shift the plot area. Pinning after was too late: a
    // restyle that changes calc (e.g. an active bar `width`) re-autoranges
    // first, and the widened range got pinned and stuck after un-hover
    // (e2e/fade-restyle-side-effects). Axes already pinned need nothing.
    const layoutUpdate: any = {}
    for (const ax of ['xaxis', 'yaxis', 'yaxis2'] as const) {
      const fax = plotDiv._fullLayout?.[ax]
      if (fax?.range && fax.autorange !== false) {
        layoutUpdate[`${ax}.range`] = fax.range.slice()
        layoutUpdate[`${ax}.autorange`] = false
      }
    }
    if (Object.keys(layoutUpdate).length > 0) P.relayout(plotDiv, layoutUpdate)

    const restyles = [...bundles.values()].map(({ idxs, attrs }) => P.restyle(plotDiv, attrs, idxs))
    // The restyle redraws plotly's legend (`doTraceStyle` → `legend.draw`,
    // which can settle after `restyle` returns), resetting text styles, and
    // emits no `plotly_afterplot` to re-bold on.
    Promise.all(restyles).then(() => applyLegendBoldRef.current())
  }, [highlight, disableLegendHover, disableSoloTrace])

  // `plotData` most recently handed to `Plotly.react`. When this commit's
  // `plotData` differs, the main effect (below) is about to react, and it
  // applies the fade in place first — so the `activeTrace` effect must not
  // also restyle, or the fade paints a frame before the react's other changes
  // (the "linked avg line lags the fade" flicker, e2e/fade-linked-atomic).
  const reactedPlotDataRef = useRef<Data[] | null>(null)
  const plotDataRef = useRef<Data[] | null>(null)
  // Ref, not a dep: `applyFadeSolo` in the main effect's deps would re-fire
  // `Plotly.react` whenever its identity flips.
  const applyFadeSoloRef = useRef(applyFadeSolo)
  applyFadeSoloRef.current = applyFadeSolo

  const prevActiveRef = useRef<string | null>(null)
  useEffect(() => {
    if (activeTrace === prevActiveRef.current) return
    prevActiveRef.current = activeTrace
    if (plotDataRef.current !== reactedPlotDataRef.current) return
    applyFadeSolo()
  }, [activeTrace, applyFadeSolo])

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
  const linkedTracesFnRef = useRef(linkedTracesFn)
  linkedTracesFnRef.current = linkedTracesFn
  const linkedCountRef = useRef(0)

  // Stable empty sentinel so the no-linked-traces case returns the SAME
  // array ref on every `activeTrace` flip. Without this, `useMemo(() => …
  // if (!linkedTracesFn) return [], …, activeTrace)` returns a fresh `[]`
  // each time → `plotData` (below) sees a new ref → the main `Plotly.react`
  // effect fires per legend-hover, defeating the whole "one paint per
  // logical action" invariant for consumers that don't use linked traces.
  const EMPTY_LINKED: Data[] = useMemo(() => [], [])

  // Recompute linked traces whenever `activeTrace` changes. Previously this
  // was memo'd against `data` only (initial value with `active=null`) and a
  // separate `useEffect` dispatched `Plotly.restyle` to update them on
  // active-change. That separate dispatch was a second paint after
  // `applyFadeSolo`'s — the "12mo avg line lags" flicker. By making it
  // part of `plotData`, the main `Plotly.react` effect picks it up and
  // updates everything in one call. See
  // pltly/specs/react-driven-architecture.md.
  const linkedData = useMemo(() => {
    if (!linkedTracesFn) return EMPTY_LINKED
    const activeData = activeTrace ? data.find(t => t.name === activeTrace) ?? null : null
    return linkedTracesFn(activeData as Data | null, data)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- callback identity via ref
  }, [data, activeTrace, !!linkedTracesFn, EMPTY_LINKED])

  // Bake `soloMode: 'hide'` visibility into the data passed to Plotly.react.
  // Previously this was applied via a separate `applyFadeSolo` dispatch after
  // each `activeTrace` change — a second paint. Threading it through `plotData`
  // means the main `Plotly.react` effect handles both visibility + linked
  // traces in one atomic call.
  const dataWithSoloVisibility = useMemo(() => {
    if (highlight || soloMode !== 'hide' || !activeTrace) return finalData
    return soloVisibility(finalData as any[], activeTrace) as Data[]
  }, [finalData, activeTrace, soloMode, highlight])

  // Append linked traces to the visibility-baked data for Plotly.react.
  const plotData = useMemo(() => {
    if (linkedData.length === 0) {
      linkedCountRef.current = 0
      return dataWithSoloVisibility
    }
    linkedCountRef.current = linkedData.length
    return [...dataWithSoloVisibility, ...linkedData]
  }, [dataWithSoloVisibility, linkedData])
  plotDataRef.current = plotData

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
  // `afterRender` is invoked from the main `Plotly.react` effect. The callbacks
  // it depends on (`applyAxisFade`, `raiseActiveTrace`, …) flip identity per
  // `activeTrace` change. If we let those flow into `afterRender`'s dep list,
  // the main effect re-fires per legend-hover → an unwanted `Plotly.react`
  // dispatch (the architecture spec's "one paint per logical action" invariant
  // is violated). Wrap them in a ref instead: the latest closure is captured
  // every render, but the *callback identity* exposed via `afterRender` stays
  // stable, so the main effect's deps don't churn.
  const afterRenderImplRef = useRef<(isInit: boolean) => void>(() => {})
  afterRenderImplRef.current = (isInit: boolean) => {
    // Always attach legend handlers if hover callbacks are provided (even when fade is disabled)
    if (useInternalLegend && (!disableLegendHover || onActiveTraceChange || onHoverTraceChange)) {
      if (isInit) legendHandlers.onInitialized()
      else legendHandlers.onUpdate()
    }
    if (!disableHoverDismiss) hoverDismiss()
    if (brushOpt) brushSetup()
    if (onTraceReorder) dragReorderHandlers.onUpdate()
    if (soloMode === 'hide' && !activeTrace) {
      const fullLayout = (plotDivRef.current as any)?._fullLayout
      for (const id of new Set(data.map(t => (t as any).yaxis ?? 'y'))) {
        const range = fullLayout?.[yAxisName(id)]?.range
        if (range) unsoloedRangesRef.current[id] = range.slice()
      }
    }
    raiseActiveTrace()
    applyLegendBold()
    applyAxisFade()
    // Reapply fade/solo: Plotly.react resets `visible` flags to defaults on
    // new trace arrays, so if solo was pinned before a data change, we need
    // to restore `visible: 'legendonly'` / opacity on the fresh traces.
    applyFadeSolo()
    annotationSetup()
    onAfterPlot?.()
    if (isInit) userOnInit?.()
    else userOnUpdate?.()
  }
  const afterRender = useCallback((isInit: boolean) => {
    afterRenderImplRef.current(isInit)
  }, [])

  // Track pltly's own handlers so we can remove only those on re-bind,
  // without wiping Plotly's internal handlers (which live on a separate
  // emitter) or any user-added handlers outside pltly.
  const pltlyHandlersRef = useRef<Map<string, Function>>(new Map())

  // Plotly event wiring (called after each Plotly.react when initializedRef was reset).
  // Same ref-trampoline rationale as `afterRender` above: the underlying
  // callbacks (`onLegendClick`, `applyLegendBold`, …) flip identity per
  // `activeTrace` change. Including them directly in the dep list would
  // churn `bindEvents`'s identity per legend-hover and re-fire the main
  // `Plotly.react` effect. Trampolining through a ref keeps the outer
  // callback stable while reading the latest closure each time the bound
  // handlers fire (post-Plotly.react re-bind).
  const bindEventsImplRef = useRef<(plotDiv: HTMLDivElement) => void>(() => {})
  bindEventsImplRef.current = (plotDiv: HTMLDivElement) => {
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
  }
  const bindEvents = useCallback((plotDiv: HTMLDivElement) => {
    bindEventsImplRef.current(plotDiv)
  }, [])

  // Outside-click dismiss (shared with the SVG backend): any document-level
  // tap/click outside legend items / `[data-pltly-keep-pin]` regions resets
  // solo state; drags/scrolls past the tap threshold don't. Plotly-specific
  // keeps: trace data points, and annotations (checked via DOM and the ref
  // flag — Plotly's drag cover intercepts mouseup so the DOM target may be
  // the cover, not `.annotation`). Even with `disableSoloTrace`, the caller
  // may still be tracking pin state via `onActiveTraceChange` and will want
  // outside-click to unpin.
  useOutsideDismiss(
    !disableSoloDismiss && !(disableSoloTrace && !onActiveTraceChange),
    () => { resetSolo(); userOnResetSolo?.() },
    target => !!target.closest('.trace') || !!target.closest('.annotation') || annotationClickRef.current,
  )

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
    reactedPlotDataRef.current = plotData

    loadPlotly().then(P => {
      if (!plotDivRef.current) return
      ;(plotDivRef.current as any)._Plotly = P
      ;(plotDivRef.current as any)._linkedTracesFn = linkedTracesFnRef.current
      // Test hook (opt-in via `window.__PLTLY_TEST__ = true`). Counts main-
      // effect Plotly.react dispatches per the "1 paint per logical action"
      // invariant. Zero overhead in production unless the flag is set. See
      // pltly/e2e/hide-mode-render-count.spec.ts. (External `Plotly.update`
      // spies are unreliable — Vite's dev pipeline returns per-import
      // module-namespace wrappers that are NOT reference-equal across
      // `<Plot>` instances.)
      if (typeof window !== 'undefined' && (window as any).__PLTLY_TEST__) {
        ;(window as any).__pltlyReacts = ((window as any).__pltlyReacts ?? 0) + 1
      }
      // Fold the current fade into the traces this react draws, so a pinned
      // or just-changed fade paints in the same frame as the react's other
      // changes (new linked traces, new data) instead of un-fading then
      // re-fading via `afterRender`'s restyle.
      applyFadeSoloRef.current(plotData)
      remeasure()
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
  }, [plotData, mergedLayout, mergedConfig, width, resizes, remeasure, afterRender, bindEvents, loadPlotly])

  // (Removed: the prior `useEffect` that dispatched `Plotly.update` for
  // linked traces on `activeTrace` change. `linkedData` now depends on
  // `activeTrace` and is part of `plotData`, so the main `Plotly.react`
  // effect handles the linked-trace update atomically with everything
  // else. One paint per logical action.)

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
        if ((e.target as Element)?.closest?.('[data-pltly-keep-pin]')) return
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
