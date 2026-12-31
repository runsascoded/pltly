import React, { useMemo, useEffect, useRef, useCallback, useState } from 'react'
import type { ComponentType, CSSProperties } from 'react'
import type { Data, Layout, Config, PlotRelayoutEvent } from 'plotly.js'
import { useContainerWidth } from './useContainerWidth'
import { useFittedTicks, type FittedTicksLayout } from './useFittedTicks'
import type { FitTicksTrace } from '../plotly/fit-ticks'
import { usePlotlyAutosize } from './usePlotlyAutosize'
import { useTheme } from './useTheme'
import { dataTableOptions } from './data-table-options'
import { LazyDataTable } from './lazy'
import { useHoverDock } from './HoverDock'
import { both } from './handlers'
import { useMatchMedia } from './useMatchMedia'
import { legendPartBox, legendTargetAt, useLegendHover, type LegendHoverRoute } from './useLegendHover'
import { canHover, LegendTip, tipAnchor, type TipAnchor } from './LegendTip'
import { useActiveTrace } from '../interaction/useActiveTrace'
import { keepsPin, useOutsideDismiss } from '../interaction/useOutsideDismiss'
import { mergePlotLayouts } from './mergePlotLayouts'
import { errorReporter } from '../core/errors'
import { homeXRange, layoutEnds, sameXRange, withXRange, xRangeKey, xRangeOf } from '../core/x-range'
import { usePlotlyHoverDismiss } from './usePlotlyHoverDismiss'
import { useUnifiedHoverY } from './useUnifiedHoverY'
import { usePlotlyBrush } from './usePlotlyBrush'
import type { UsePlotlyBrushOptions, BrushSelection } from './usePlotlyBrush'
import { useLegendDragReorder } from './useLegendDragReorder'
import type { UseTraceHighlightReturn } from './useTraceHighlight'
import type { PlotBaseProps } from './plot-props'
import type { SvgBackendProps } from './SvgBackend'
import { themedLayout } from '../plotly/theme'
import { defaultHovermode, withHoverColors, withHoverLabelDefaults } from '../plotly/hover-defaults'
import { stackTraceorder, withStackTraceorder } from '../plotly/stack-order'
import { fadeColor } from '../plotly/fade'
import { autoMobileLayout, autoMobileConfig } from '../mobile/touch'
import { usePlotlyLoader, usePlotlyConfig } from './PlotlyProvider'
import { useAnnotationEvents } from './useAnnotationEvents'
import { fadeTargets, flattenStyle, soloEmptiedYAxes, soloVisibility, type ActiveSelection, type FadeTrace, type StyleFn, type StyleOverride } from '../interaction/fade'
import { hasTips, legendItemOf, legendNames, legendTargets, partTip, splitTargets, toggleHidden, togglesTraces, withHidden, withHiddenShapes, type LegendItemEvent, type LegendShape, type LegendTarget, type LegendTargetsLayout, type LegendTipItem } from '../interaction/legend-targets'

const NO_NAMES: ReadonlySet<string> = new Set()

/** The `meta` of `legend.showall`'s trace */
const SHOW_ALL_META = 'pltly-legend-showall'

/** "Hide all" (or "Show all"): no data, no symbol, last in the legend (its `legendrank`, as the order sorts it) */
function showAllTrace(allHidden: boolean, traceorder: string, hasGroups: boolean): Data {
  const reversed = traceorder.includes('reversed') && !(traceorder.includes('grouped') && hasGroups)
  return {
    // (one point, of no value: plotly hides a trace with none)
    type: 'scatter', mode: 'none', x: [null], y: [null], name: allHidden ? 'Show all' : 'Hide all', showlegend: true,
    hoverinfo: 'skip', legendrank: reversed ? -1e9 : 1e9, meta: SHOW_ALL_META,
  } as Data
}

/** A plotly legend item's symbol, hollow (its fills outlined, its lines dotted) or as drawn */
function hollowSwatch(item: Element, hollow: boolean) {
  item.classList.toggle('pltly-legend-hollow', hollow)
  item.querySelectorAll<SVGElement>('.legendsymbols path, .legendfill path, .legendlines path').forEach(path => {
    const st = path.style
    if (!hollow) {
      if (path.dataset.pltlyHollow === undefined) return
      const [fill, stroke, width, dash] = JSON.parse(path.dataset.pltlyHollow)
      Object.assign(st, { fill, stroke, strokeWidth: width, strokeDasharray: dash })
      delete path.dataset.pltlyHollow
      return
    }
    // (again after each restyle, which redraws the legend's styles; the fill as drawn, from the first time)
    if (path.dataset.pltlyHollow === undefined) {
      path.dataset.pltlyHollow = JSON.stringify([st.fill, st.stroke, st.strokeWidth, st.strokeDasharray, getComputedStyle(path).fill])
    }
    const fill: string = JSON.parse(path.dataset.pltlyHollow)[4]
    if (fill && fill !== 'none' && !fill.startsWith('url(')) {
      Object.assign(st, { fill: 'none', stroke: fill, strokeWidth: '1.5px' })
    } else {
      Object.assign(st, { strokeDasharray: '1 3' })
    }
  })
}

/** CSS that prevents unwanted mobile touch behaviors on the plot container */
const TOUCH_SAFE_STYLE: CSSProperties = {
  WebkitTouchCallout: 'none',
  WebkitUserSelect: 'none',
  userSelect: 'none',
  WebkitTapHighlightColor: 'transparent',
}

/** The plotly backend's default `onError`, as React logs an error its boundary catches (the SVG backend's). */
const logError = (error: Error) => console.error('pltly: plotly.js failed to draw a plot:', error)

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

/** A `<Plot>` renderer other than plotly: gets all of `<Plot>`'s props. `SvgBackend` declares its own (plotly-free)
 *  props, and checks at render that `<Plot>`'s fit them. */
export type PlotBackend = ComponentType<PlotProps> | ComponentType<SvgBackendProps>

export interface PlotProps extends PlotBaseProps {
  /** Renderer: `'plotly'` (default), or a component taking these props, e.g. `SvgBackend` from
   *  `pltly/react/svg` (`pltly/svg`'s `<SvgPlot>`, experimental; see specs/svg-backend.md), which throws
   *  `UnsupportedFeatureError` naming any prop it doesn't support yet. Passed in rather than named, so
   *  apps that only use plotly don't bundle the SVG backend. */
  backend?: 'plotly' | PlotBackend
  data: Data[]
  layout?: Partial<Layout>
  config?: Partial<Config>
  /** Pre-loaded Plotly instance, or async loader function.
   *  Precedence: this prop > PlotlyProvider > window.Plotly > import('plotly.js') */
  plotly?: typeof import('plotly.js') | (() => Promise<typeof import('plotly.js')>)
  /** External trace highlight state (for custom legends). When provided, disables
      internal legend hover/solo and uses this instead. */
  highlight?: UseTraceHighlightReturn
  /** Loading fallback shown before first render */
  fallback?: React.ReactNode
  onInitialized?: () => void
  onUpdate?: () => void
  onLegendClick?: (data: unknown) => boolean
  onLegendDoubleClick?: () => boolean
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
  /** Defer margin calculation to rAF after initial render (fork-only, faster first paint).
   *  Overrides PlotlyProvider default. Upstream plotly.js ignores this. */
  deferAutoMargin?: boolean
  /** Letter-spacing (px) applied to non-bold legend items to pre-reserve width,
   *  preventing layout shift when bold is applied. 'auto' derives from boldWeight.
   *  Set 0 to disable. Default: 'auto'. Overrides PlotlyProvider default. */
  legendLetterSpacing?: number | 'auto'
  /** Secondary traces that follow the active legend item (e.g. rolling averages,
   *  trendlines). Called with the active trace object (or null) and the original
   *  data array. Returned traces are appended after solo/fade and updated via
   *  `Plotly.restyle` (not full re-plot) to avoid hover-reset loops. */
  linkedTraces?: (activeTrace: Data | null, allData: Data[]) => Data[]
  /** SVG backend only (plotly draws everything): what the figure needs beyond scatter and bar traces, from
   *  `pltly/svg/modules`. See `SvgBackendProps.modules`. */
  modules?: SvgBackendProps['modules']
  /** SVG backend only: how the pinned trace's legend item shows it's pinned, beyond the bold (`'box'`, the default,
   *  or `'none'`). See `SvgBackendProps.legendPinStyle`. */
  legendPinStyle?: SvgBackendProps['legendPinStyle']
  /** SVG backend only: a heatmap's colorbar hovered (`colorbar.highlight`), at a value, and how many cells match; `null`
   *  when it ends. See `SvgBackendProps.onColorbarHover`. */
  onColorbarHover?: SvgBackendProps['onColorbarHover']
  /** SVG backend only: the colorbar highlight marker's text. See `SvgBackendProps.colorbarLabel`. */
  colorbarLabel?: SvgBackendProps['colorbarLabel']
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
  const Other = Backend as ComponentType<PlotProps>
  return <Other {...props} />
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
  data: dataIn,
  layout: userLayout,
  config: userConfig,
  style,
  datatable,
  plotly: plotlyProp,
  disableMobileFix = false,
  disableTheme = false,
  fitTicks = true,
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
  onClick: userOnClick,
  onRelayout,
  onDoubleClick,
  onAfterPlot,
  brush: brushOpt,
  onBrushChange,
  soloMode = 'fade',
  customHover: ownCustomHover,
  hover,
  dock: dockOpts,
  onTraceReorder,
  onActiveTraceChange,
  onHoverTraceChange,
  soloTrace: soloTraceProp,
  onSoloTraceChange,
  externalActiveTrace,
  onResetSolo: userOnResetSolo,
  onLegendItem,
  legendTip,
  hiddenTraces,
  onHiddenTracesChange,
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
  onError,
  xRange,
  onXRangeChange,
  pinnedX,
  onPinnedXChange,
}: PlotProps) {
  const { ref, width } = useContainerWidth()
  const plotDivRef = useRef<HTMLDivElement>(null)
  // traces toggled off in the legend (`legend.swatch.click: 'toggle'`), with their shadows: `legendonly`
  const [ownHidden, setOwnHidden] = useState<ReadonlySet<string>>(NO_NAMES)
  const hidden = useMemo(() => hiddenTraces ? new Set(hiddenTraces) : ownHidden, [hiddenTraces, ownHidden])
  const setHidden = useCallback((next: ReadonlySet<string>) => {
    if (!hiddenTraces) setOwnHidden(next)
    onHiddenTracesChange?.([...next])
  }, [hiddenTraces, onHiddenTracesChange])
  const data = useMemo(() => withHidden(dataIn as readonly FadeTrace[], hidden) as Data[], [dataIn, hidden])
  const itemTargets = useMemo(() => legendTargets(userLayout?.legend as LegendTargetsLayout | undefined), [userLayout?.legend])
  // `hover: 'dock'`: the numbers under the chart, through the `customHover` events
  const dock = useHoverDock({ data, layout: userLayout, hover, dock: dockOpts, customHover: ownCustomHover, pinnedX, onPinnedXChange }, ref)
  const customHover = ownCustomHover ?? dock.customHover
  const onErrorRef = useRef(onError)
  onErrorRef.current = onError
  const [errors] = useState(errorReporter)
  // A controlled x range: the layout's x axis shows `xRange`, under a `uirevision` of pltly's that changes after each
  // relayout along x, so the next `Plotly.react` puts `xRange` back (plotly keeps a user's pan while the axis'
  // `uirevision` stays). The fitted ticks fit `xRange` (and not the relayouts).
  const controlledX = xRange !== undefined
  const [xRevision, setXRevision] = useState(0)
  const xKey = xRangeKey(xRange)
  const rangedLayout = useMemo(
    () => controlledX ? withXRange(userLayout ?? {}, xRange, { uirevision: `pltly-x-range:${xRevision}` }) : userLayout,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userLayout, xKey, xRevision],
  )
  const xRangeLive = useRef({ xRange, onXRangeChange })
  xRangeLive.current = { xRange, onXRangeChange }
  // `Plotly.relayout`s of pltly's own (`applyFadeSolo`'s range pins), as their `plotly_relayout` updates: not a pan
  const ownRelayoutsRef = useRef<string[]>([])
  const fittedTicks = useFittedTicks(fitTicks, data as FitTicksTrace[], rangedLayout as FittedTicksLayout | undefined, ref)
  const applyTicks = fittedTicks.apply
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
  // legend hover, by part (`legend.swatch` / `label`): `onLegendItem` hears it, then the trace or its group lights up
  const [hoverGroup, setHoverGroup] = useState<string | null>(null)
  const legendHoverOn = !highlight && (!disableLegendHover || !!onActiveTraceChange || !!onHoverTraceChange)
  const userShapes = userLayout?.shapes as LegendShape[] | undefined
  const legendItemEvent = useCallback((name: string, target: LegendTarget, kind: LegendItemEvent['kind']) => {
    const item = legendItemOf(data as readonly FadeTrace[], userShapes, name) ?? { curveNumber: -1 }
    return !onLegendItem || onLegendItem({ trace: name, ...item, target, kind }) !== false
  }, [data, userShapes, onLegendItem])
  const legendHoverRef = useRef<{ over: (name: string) => void, out: () => void }>({ over: () => {}, out: () => {} })
  /** Hover's highlight, as the target asks: its trace, or its group (not a hidden trace's, nor a shape's) */
  const highlightItem = useCallback((name: string, target: LegendTarget) => {
    const how = itemTargets[target].hover
    if (!how || !legendHoverOn || hidden.has(name) || !names.includes(name)) return
    legendHoverRef.current.over(name)
    const group = (data.find(t => t.name === name) as { legendgroup?: string } | undefined)?.legendgroup
    setHoverGroup(how === 'group' && group ? group : null)
  }, [itemTargets, legendHoverOn, data, hidden, names])
  // the hovered part, whose tip shows (`legend.swatch.tip` / `label.tip`, `legendTip`: its text asked for each render)
  const tips = hasTips(itemTargets) || !!legendTip
  const [legendTipAt, setLegendTipAt] = useState<{ name: string, target: LegendTarget, anchor: TipAnchor } | null>(null)
  const legendRoute = useMemo<LegendHoverRoute>(() => ({
    items: [...names, ...legendNames([], userShapes)],
    split: splitTargets(itemTargets) || !!onLegendItem || !!legendTip,
    enter: (name, target, item) => {
      if (tips && canHover()) setLegendTipAt({ name, target, anchor: tipAnchor(legendPartBox(item, target), item.querySelector('.legendtext')) })
      if (legendItemEvent(name, target, 'hover')) highlightItem(name, target)
    },
    leave: (name, target) => {
      setLegendTipAt(null)
      legendItemEvent(name, target, 'unhover')
      if (legendHoverOn) { legendHoverRef.current.out(); setHoverGroup(null) }
    },
  }), [names, userShapes, itemTargets, onLegendItem, legendTip, tips, legendItemEvent, highlightItem, legendHoverOn])
  const { hoverTrace, over: legendOver, out: legendOut, handlers: legendHandlers } = useLegendHover(ref, names, legendRoute)
  legendHoverRef.current = { over: legendOver, out: legendOut }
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
  // toggled-off traces' swatches hollow (outlines, a line dotted), after each plotly render, as the bold
  const applyLegendHollow = useCallback(() => {
    const plotDiv = ref.current
    if (!plotDiv) return
    plotDiv.querySelectorAll('.legend .traces').forEach(item => {
      const name = item.querySelector('.legendtext')?.textContent?.trim() ?? ''
      hollowSwatch(item, hidden.has(name))
    })
  }, [ref, hidden])
  useEffect(applyLegendHollow, [applyLegendHollow])
  const applyLegendHollowRef = useRef(applyLegendHollow)
  applyLegendHollowRef.current = applyLegendHollow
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
  const stackOrder = useMemo(() => stackTraceorder(data, rangedLayout), [data, rangedLayout])
  // (a string, so a new `data` array alone doesn't rebuild the layout)
  const autoHovermode = useMemo(() => defaultHovermode(data), [data])
  // Traces toggled off or on: a new layout, without the ranges plotly pinned after the fade's restyles, so the axes
  // fit what's shown (as plotly's own legend toggle does). Strings, so a new `data` array alone doesn't rebuild it
  const hiddenKey = useMemo(() => [...hidden].join('\n'), [hidden])
  // the shapes hidden with them (`shapes[].showlegend`), by index
  const hiddenShapes = useMemo(() => {
    const out = withHiddenShapes(userShapes, hidden, dataIn as readonly FadeTrace[])
    return out === userShapes || !out ? '' : out.flatMap((s, i) => s !== userShapes![i] ? [i] : []).join()
  }, [userShapes, hidden, dataIn])
  const mergedLayout = useMemo<Partial<Layout>>(() => {
    void hiddenKey
    // Layer order: theme → mobile-safe → user.
    const themed = disableTheme ? {} : themedLayout(theme)
    const mobile = disableMobileFix ? {} : autoMobileLayout(isTouch)
    let merged: any = withStackTraceorder(applyTicks(mergePlotLayouts(themed, mobile, rangedLayout ?? {})), stackOrder)
    if (hiddenShapes) {
      const off = new Set(hiddenShapes.split(',').map(Number))
      merged.shapes = merged.shapes.map((s: object, i: number) => off.has(i) ? { ...s, visible: 'legendonly' } : s)
    }
    if (customHover) merged.hovermode = ownCustomHover ? 'x' : dock.hovermode
    else merged = withHoverLabelDefaults(merged, theme, { hovermode: autoHovermode, themed: !disableTheme })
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
  }, [disableTheme, disableMobileFix, theme, rangedLayout, customHover, ownCustomHover, dock.hovermode, isTouch, hideActiveTrace, emptiedYAxes, applyTicks, stackOrder, autoHovermode, hiddenKey, hiddenShapes])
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
  // what the fade lights up: the active trace, or a hovered item's group (`hover: 'group'`, nothing pinned)
  const fadeActive = useMemo<ActiveSelection>(
    () => soloTrace === null && hoverGroup !== null && hoverTrace !== null ? { group: hoverGroup } : activeTrace,
    [soloTrace, hoverGroup, hoverTrace, activeTrace],
  )
  const fadeActiveRef = useRef(fadeActive)
  fadeActiveRef.current = fadeActive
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
    const active = fadeActiveRef.current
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
    // ("Hide all" / "Show all" is a legend entry, not a trace: it never fades)
    const targets = fadeTargets(traces, active, { fadeOpacity: fop, activeStyle: aStyle, inactiveStyle: iStyle })
      .map((t, i) => traces[i]?.meta === SHOW_ALL_META ? null : t)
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
    if (Object.keys(layoutUpdate).length > 0) {
      ownRelayoutsRef.current.push(JSON.stringify(layoutUpdate))
      P.relayout(plotDiv, layoutUpdate)
    }

    const restyles = [...bundles.values()].map(({ idxs, attrs }) => P.restyle(plotDiv, attrs, idxs))
    // The restyle redraws plotly's legend (`doTraceStyle` → `legend.draw`,
    // which can settle after `restyle` returns), resetting text styles, and
    // emits no `plotly_afterplot` to re-bold on.
    Promise.all(restyles).then(() => { applyLegendBoldRef.current(); applyLegendHollowRef.current() })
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

  const prevActiveRef = useRef<ActiveSelection>(null)
  useEffect(() => {
    if (fadeActive === prevActiveRef.current) return
    prevActiveRef.current = fadeActive
    if (plotDataRef.current !== reactedPlotDataRef.current) return
    applyFadeSolo()
  }, [fadeActive, applyFadeSolo])

  // Suppress native hover when customHover is active; else per-point boxes' colors (`withHoverColors`)
  const finalData = useMemo(() => {
    if (!customHover) return withHoverColors(styledData, mergedLayout)
    return styledData.map(trace => {
      const t = trace as any
      // (no box, but the same points hovered: `'skip'` stays)
      if (t.hoverinfo === 'skip') return trace
      const patched: any = { ...t, hoverinfo: 'none' }
      delete patched.hovertemplate
      return patched as Data
    })
  }, [styledData, customHover, mergedLayout])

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

  // `legend.showall`: "Hide all" / "Show all", a trace of no data that's only its legend entry, last
  const showAll = useMemo(() => {
    const legend = mergedLayout.legend as (LegendTargetsLayout & { traceorder?: string }) | undefined
    if (highlight || !legend?.showall || !togglesTraces(itemTargets)) return null
    const all = legendNames(dataIn as readonly FadeTrace[], userShapes)
    if (!all.length) return null
    return showAllTrace(all.every(n => hidden.has(n)), legend.traceorder ?? 'normal', data.some(t => (t as { legendgroup?: string }).legendgroup))
  }, [highlight, mergedLayout.legend, itemTargets, dataIn, userShapes, data, hidden])

  // Append linked traces to the visibility-baked data for Plotly.react.
  const plotData = useMemo(() => {
    const tail = showAll ? [...linkedData, showAll] : linkedData
    if (tail.length === 0) {
      linkedCountRef.current = 0
      return dataWithSoloVisibility
    }
    linkedCountRef.current = linkedData.length
    return [...dataWithSoloVisibility, ...tail]
  }, [dataWithSoloVisibility, linkedData, showAll])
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
    // A controlled x range's initial range, which a double-click resets to, is its home (`homeXRange`: the layout's
    // own range, under `xRange`), else none: plotly autoranges an axis without one. It resets the others as
    // `'reset+autosize'` does, with x moved unless it's home (or autoranges, with none); the SVG backend's double-click
    // does the same. plotly saves initial ranges on the first draw, and keeps them through reacts.
    const xaxis = (plotDivRef.current as any)?._fullLayout?.xaxis
    if (controlledX && xaxis) {
      const home = homeXRange(userLayout as any)
      const ends = home && layoutEnds(home)
      xaxis._rangeInitial0 = ends?.[0]
      xaxis._rangeInitial1 = ends?.[1]
    }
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
  // A legend click, by part (`legend.swatch` / `label`): "Hide all" / "Show all"; `onLegendItem`; then the part's
  // action (pin, toggle). Whatever pltly handles, plotly doesn't (`false`); `legend.itemclick: false` and a part's
  // `click: false` leave plotly nothing to do either.
  const legendClickRef = useRef<(event: any) => boolean>(() => true)
  legendClickRef.current = (event: any) => {
    // (a shape's item: plotly's `curveNumber` is its index in `layout.shapes`)
    const shape = event.node?.__data__?.[0]?.trace?._isShape === true
    const trace = shape ? undefined : event.data?.[event.curveNumber]
    if (trace?.meta === SHOW_ALL_META) {
      const all = legendNames(dataIn as readonly FadeTrace[], userShapes)
      const hide = all.some(n => !hidden.has(n))
      setHidden(hide ? new Set(all) : NO_NAMES)
      // (a hidden trace isn't pinned)
      if (hide && soloTrace !== null) { resetSolo(); userOnResetSolo?.() }
      return false
    }
    if (!useInternalLegend) return userOnLegendClick?.(event) ?? true
    const name: string | undefined = shape ? event.node.__data__[0].trace.name : trace?.name
    const target: LegendTarget = event.node && event.event ? legendTargetAt(event.node, event.event.clientX) : 'label'
    if (name && !legendItemEvent(name, target, 'click')) return false
    const action = itemTargets[target].click
    if (action === 'toggle' && name) {
      const next = toggleHidden(hidden, name)
      setHidden(next)
      if (next.has(name)) {
        // a hidden trace is neither hovered nor pinned
        if (legendHoverOn) { legendHoverRef.current.out(); setHoverGroup(null) }
        if (soloTrace === name) { resetSolo(); userOnResetSolo?.() }
      }
      return false
    }
    // (a shape isn't pinned)
    if (shape) return false
    if (action === 'pin' && (!disableSoloTrace || onActiveTraceChange)) {
      // (pinning a hidden trace shows it)
      if (name && hidden.has(name) && soloTrace !== name) setHidden(toggleHidden(hidden, name))
      else if (name) highlightItem(name, target)
      return onLegendClick(event)
    }
    return userOnLegendClick?.(event) ?? false
  }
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

    // `legend.itemdoubleclick: false`: no un-solo, as on the SVG backend (plotly fires these events either way, then
    // does nothing itself)
    const itemDoubleClick = userLayout?.legend?.itemdoubleclick !== false
    bind('plotly_legendclick', (event: any) => {
      if (isDragging()) return false
      return legendClickRef.current(event)
    })
    bind('plotly_legenddoubleclick', () => {
      if (isDragging()) return false
      if (!itemDoubleClick) return userOnLegendDoubleClick?.() ?? true
      userOnResetSolo?.()
      if (useInternalLegend && (!disableSoloTrace || onActiveTraceChange)) {
        return onLegendDoubleClick()
      }
      return userOnLegendDoubleClick?.() ?? true
    })
    bind('plotly_relayout', (update: Readonly<Record<string, unknown>>) => {
      const own = ownRelayoutsRef.current.indexOf(JSON.stringify(update))
      if (own >= 0) ownRelayoutsRef.current.splice(own, 1)
      const { xRange, onXRangeChange } = xRangeLive.current
      if (xRange === undefined) fittedTicks.onRelayout(update)
      else if (own < 0) {
        const range = xRangeOf(update, el._fullLayout?.xaxis?.range)
        if (range !== undefined) {
          if (!sameXRange(xRange, range)) onXRangeChange?.(range)
          // (the next `Plotly.react` shows `xRange`, whether the app changed it or not)
          setXRevision(r => r + 1)
        }
      }
      return onRelayout?.(update as any)
    })
    if (onDoubleClick) bind('plotly_doubleclick', onDoubleClick)
    // (the app's own events too, whatever shows the hover: one handler an event, which `bind` keeps to unbind)
    const hover = both(customHover?.handleHover, userOnHover)
    const unhover = both(customHover?.handleUnhover, userOnUnhover)
    const click = both(customHover?.handleClick, userOnClick)
    if (hover) bind('plotly_hover', hover)
    if (unhover) bind('plotly_unhover', unhover)
    if (click) bind('plotly_click', click)
    // Annotation click/hover events are wired via native DOM in
    // useAnnotationEvents (called from afterRender), not via Plotly's
    // event emitter — see annotation-events-native-dom spec.
    // Re-apply legend bold after every Plotly render (handles deferred redraws
    // that recreate legend SVG after applyLegendBold already ran)
    bind('plotly_afterplot', () => { applyLegendBold(); applyLegendHollowRef.current() })
  }
  const bindEvents = useCallback((plotDiv: HTMLDivElement) => {
    bindEventsImplRef.current(plotDiv)
  }, [])

  // Outside-click dismiss (shared with the SVG backend): any document-level
  // tap/click that doesn't keep the pin (`keepsPin`: legend items, the page's
  // controls, `[data-pltly-keep-pin]` regions) resets solo state;
  // drags/scrolls past the tap threshold don't. Plotly-specific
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
      return P.react(plotDivRef.current, plotData, mergedLayout, mergedConfig).then(() => {
        if (!initializedRef.current) {
          initializedRef.current = true
          bindEvents(plotDivRef.current!)
          afterRender(true)
        } else {
          afterRender(false)
        }
        errors.clear()
      })
    }).catch((e: unknown) => {
      const onError = onErrorRef.current
      if (onError === false) throw e
      errors.report(e, onError ?? logError)
    })

    // Reset initialized flag on cleanup so bindEvents runs again after
    // StrictMode remount or dep change (Plotly.purge in the unmount effect
    // removes all event bindings, so they must be re-bound).
    return () => { initializedRef.current = false }
  }, [plotData, mergedLayout, mergedConfig, width, resizes, remeasure, afterRender, bindEvents, loadPlotly, errors])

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
        const target = e.target as Element | null
        if (target && typeof target.closest === 'function' && keepsPin(target)) return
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
  // the hovered part's tip, from its item's state now
  const legendTipText = legendTipAt && tips ? partTip(legendTip, itemTargets, legendTipAt.target, ((name): LegendTipItem => {
    const own = legendItemOf(data as readonly FadeTrace[], userShapes, name) ?? { curveNumber: -1 }
    return { trace: name, ...own, hidden: hidden.has(name), pinned: name === soloTrace && own.shape === undefined }
  })(legendTipAt.name)) : null

  const plot = (
    <div ref={ref} style={containerStyle} onContextMenu={disableMobileFix ? undefined : e => e.preventDefault()} onMouseLeave={onMouseLeave}>
      {width > 0
        ? <div ref={plotDivRef} style={{ width: '100%', height: '100%' }} />
        : (fallback ?? <div style={{ width: '100%', height: '100%' }} />)
      }
      {legendRow}
      {legendTipAt && legendTipText && <LegendTip text={legendTipText} anchor={legendTipAt.anchor} />}
    </div>
  )
  const table = dataTableOptions(datatable)
  return table ? <>{dock.place(plot)}<LazyDataTable data={data} layout={userLayout} {...table} /></> : dock.place(plot)
}
