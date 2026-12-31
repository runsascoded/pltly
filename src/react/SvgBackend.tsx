/**
 * `<SvgBackend>`: the migration path in specs/svg-backend.md ("API / migration posture"), from
 * `pltly/react/svg`. Pass it to `<Plot backend={SvgBackend}>` to move one chart, or render it directly
 * (same props) where nothing needs plotly. `<Plot>` doesn't import it, so plotly apps don't bundle it.
 * Takes `<Plot>`'s props, applies the same theme → mobile-safe → user layout layering, and renders
 * `<SvgPlot>` with the legend interaction props. Props the SVG backend doesn't support yet throw
 * `UnsupportedFeatureError` naming the prop, so each chart's migration surfaces its own gaps.
 *
 * Its props (`SvgBackendProps`) are typed by the SVG schema, not plotly.js, so an app rendering it directly
 * needn't install plotly.js; through `<Plot>`, it gets `<Plot>`'s and checks them at render.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { PlotProps } from './Plot'
import type { PlotBaseProps } from './plot-props'
import { mergePlotLayouts } from './mergePlotLayouts'
import { dataTableOptions } from './data-table-options'
import { LazyDataTable } from './lazy'
import { useHoverDock } from './HoverDock'
import { both } from './handlers'
import type { CellRef, CellsShown, PointRef } from '../interaction/cells'
import { keepsPin } from '../interaction/useOutsideDismiss'
import type { HeatmapBand, HeatmapPicks } from '../svg/picks'
import { useTheme } from './useTheme'
import { useFittedTicks } from './useFittedTicks'
import { useMatchMedia } from './useMatchMedia'
import { usePlotlyConfig } from './PlotlyProvider'
import { SVG_LEGEND, useLegendDragReorder } from './useLegendDragReorder'
import type { UseTraceHighlightReturn } from './useTraceHighlight'
import { themedLayout } from '../plotly/theme'
import { defaultHovermode, withHoverColors, withHoverLabelDefaults } from '../plotly/hover-defaults'
import { stackTraceorder, withStackTraceorder } from '../plotly/stack-order'
import { autoMobileLayout } from '../mobile/touch'
import type { DoubleClick, ScrubDirection, TouchMode } from '../svg/pan'
import type { LoupeZoom } from '../svg/HoverLayer'
import { SvgPlot, type SvgPlotProps } from '../svg/SvgPlot'
import { moduleOf } from '../svg/scene'
import { gestureAsks } from '../svg/movable'
import { ErrorFrame, PlotErrorBoundary } from '../svg/PlotErrorBoundary'
import { errorReporter } from '../core/errors'
import { homeXRange, withXRange, xRangeKey } from '../core/x-range'
import { UnsupportedFeatureError, type Layout as SvgLayout, type Trace as SvgTrace } from '../svg/schema'

/** Same as the plotly backend's container. */
const TOUCH_SAFE_STYLE: CSSProperties = {
  WebkitTouchCallout: 'none',
  WebkitUserSelect: 'none',
  userSelect: 'none',
  WebkitTapHighlightColor: 'transparent',
}

const FILL_HEIGHT: CSSProperties = { height: '100%' }

/** `<Plot>` props with no SVG-backend implementation yet (any value throws). */
export const SVG_UNSUPPORTED_PROPS = [
  'brush',
  'onBrushChange',
  'onDoubleClick',
  'onLegendClick',
  'onLegendDoubleClick',
  'onInitialized',
  'onUpdate',
  'onAfterPlot',
] as const satisfies readonly (keyof PlotProps)[]

/** `config` keys that are no-ops for the SVG backend (no modebar, always responsive). */
const IGNORED_CONFIG = new Set(['displayModeBar', 'displaylogo', 'responsive', 'showTips', 'doubleClickDelay', 'deferAutoMargin'])

const DOUBLE_CLICKS: unknown[] = [false, 'reset', 'autosize', 'reset+autosize']
const TOUCH_MODES: unknown[] = ['scroll', 'drag', 'scrub', 'pan']
const SCRUB_DIRECTIONS: unknown[] = ['sideways', 'any']

/** The `config` the SVG backend accepts: plotly's keys it ignores (no modebar, always responsive), `doubleClick`,
 *  `scrollZoom`, and `touch` (pltly's). */
export interface SvgConfig {
  /** On the plot area, after a pan or zoom: see `DoubleClick`. */
  doubleClick?: DoubleClick
  /** Not plotly's: what touch does on the plot area (default `'scroll'`); see `<SvgPlot touch>`. With `'drag'`,
   *  `'scrub'` or `'pan'`, `<Plot>`'s mobile layout (`dragmode: false`, `fixedrange` axes on touch-primary devices) is left
   *  out: the app has opted into touch gestures, and that layout exists to keep touch scrolling. */
  touch?: TouchMode
  /** Not plotly's: with `touch: 'scrub'`, which one-finger drags on a plot area move the hover (default
   *  `'sideways'`; `'any'`: the page scrolls only from outside the plot areas); see `<SvgPlot scrub>` */
  scrub?: ScrubDirection
  /** @deprecated `touch: 'drag'` (`true`) or `'scroll'`. */
  touchDrag?: boolean
  /** Not plotly's: with `touch: 'pan'` or `'scrub'`, what's under a long press's finger, magnified, above it (`zoom`: both
   *  axes', or `{ x, y }`); see `<SvgPlot loupe>` */
  loupe?: boolean | { size?: number, zoom?: LoupeZoom }
  displayModeBar?: boolean | 'hover'
  displaylogo?: boolean
  responsive?: boolean
  showTips?: boolean
  doubleClickDelay?: number
  deferAutoMargin?: boolean
  /** The wheel zooms the hovered panel's axes without `fixedrange`, about the pointer (see `<SvgPlot scrollZoom>`).
   *  Default `false`. */
  scrollZoom?: boolean
}

/** `<SvgBackend>`'s props: `<Plot>`'s, with the SVG schema's `data` / `layout` (`pltly/svg`'s `Trace` / `Layout`) in
 *  place of plotly's, and without the props in `SVG_UNSUPPORTED_PROPS`. */
export interface SvgBackendProps extends PlotBaseProps {
  data: SvgTrace[]
  layout?: SvgLayout
  /** A heatmap's cells the chart shows changed: the hovered one (a mouse's, the keyboard's, a scrub's; not a tap's) and
   *  the pinned one, each `null` with none; docked (`hover: 'dock'`, or `'auto'` on a phone), as the dock's readout
   *  shows them (`readout.cells`), else the plot's own (`<SvgPlot onCellsChange>`). Not called at first, with neither. */
  onCellsChange?: (cells: CellsShown) => void
  /** The pinned heatmap cell, when the app keeps it (`null`: none), docked or not: the chart shows it (the dock's
   *  readout, the plot's outline), and a tap or click that pins or unpins (×, Escape, a tap elsewhere) asks for one
   *  (`onPinnedCellChange`), shown once the app passes it back. So an app can keep the same pin through a change of
   *  what its cells are, moving it to where that is now. Without it, the chart keeps its own, and
   *  `onPinnedCellChange` follows it. */
  pinnedCell?: CellRef | null
  onPinnedCellChange?: (cell: CellRef | null) => void
  /** Docked, in a figure with a heatmap, the same for the pinned points (another trace's: a line's), which a tap pins
   *  in place of a cell, and a scrub moves. Undocked, marks on them (`<SvgPlot pinnedPoints>`). */
  pinnedPoints?: readonly PointRef[] | null
  onPinnedPointsChange?: (points: readonly PointRef[] | null) => void
  /** A heatmap's picked rows and columns (one with `hovercross`, in its styles), when the app keeps them (`null`:
   *  none), docked or not: a row from its band of the y axis's labels, a column from a panel under the heatmap on its x
   *  axis (a line's); a click (Cmd / Ctrl: one more, Shift: a run), a mouse's drag (a run), a finger's tap on a row's
   *  band, or long press, then drag. Each pick or release (Escape, a tap off the chart, the dock's ×) asks for them
   *  (`onPicksChange`). Without them, the chart keeps its own, and `onPicksChange` follows them. See `<SvgPlot picks>`. */
  picks?: HeatmapPicks | null
  onPicksChange?: (picks: HeatmapPicks | null) => void
  /** A heatmap's row or column hovered on its own changed (`null`: none): a row's band of the y axis's labels (a
   *  mouse's), or the column at a hovered point of a panel under it (a line's) */
  onBandHover?: (band: HeatmapBand | null) => void
  config?: SvgConfig
  /** Only `0` (or `'auto'`, the same here): the SVG backend doesn't pre-reserve bold legend text's width. */
  legendLetterSpacing?: 0 | 'auto'
  /** Secondary traces that follow the active legend item (e.g. rolling averages, trendlines): called with the
   *  active trace (or null) and the data; the returned traces are drawn after the faded ones. */
  linkedTraces?: SvgPlotProps['linkedTraces']
  /** Custom legend items (`size` + `render`), in place of plotly's symbol and text; see `<SvgPlot legendItem>`. */
  legendItem?: SvgPlotProps['legendItem']
  /** Buttons on each legend item, in place of its swatch; see `<SvgPlot legendButtons>`. */
  legendButtons?: SvgPlotProps['legendButtons']
  /** Called after a pan, with plotly's `plotly_relayout` update (`'xaxis.range[0]'`, …). */
  onRelayout?: SvgPlotProps['onRelayout']
  /** A custom legend's state (`useTraceHighlight`), as on `<Plot>`: the plot's own legend no longer hovers, pins or
   *  solos, the traces take `highlight.fadeTraces`' styles, and `fadeInactiveAxis` and `linkedTraces` follow
   *  `highlight.activeTrace`. */
  highlight?: UseTraceHighlightReturn
  /** What the figure needs beyond scatter and bar traces: `histogram`, `heatmap`, `scattergl`, `scaleanchor`, `images`,
   *  and `pan` for gestures that move the plot (drag, wheel, pinch), from `pltly/svg/modules`, so apps that don't use
   *  them don't bundle them. A figure that needs one it wasn't given throws `UnsupportedFeatureError` naming it
   *  (plotly's default `dragmode` asks for nothing: without `pan`, a drag just doesn't zoom, which a development build
   *  notes in the console, once per page; `dragmode: false` drops it), on every device (the
   *  mobile layout doesn't hide a request for gestures without `pan`). Keep the array stable (module-level or
   *  memoized). */
  modules?: SvgPlotProps['modules']
  /** How the pinned trace's legend item shows it's pinned, beyond the bold: `'box'` (default) or `'none'`; see
   *  `<SvgPlot legendPinStyle>`. */
  legendPinStyle?: SvgPlotProps['legendPinStyle']
  /** A heatmap's colorbar highlight (`colorbar.highlight`): the value on its bar, the values it picks, and how many
   *  cells match; `null` when it ends. See `<SvgPlot onColorbarHover>`. */
  onColorbarHover?: SvgPlotProps['onColorbarHover']
  /** The colorbar highlight marker's text for a value; see `<SvgPlot colorbarLabel>`. */
  colorbarLabel?: SvgPlotProps['colorbarLabel']
}

/** What `checkSvgProps` reads: `SvgBackendProps`, or `<Plot>`'s props on their way to it. */
export type SvgCheckedProps = Partial<Record<(typeof SVG_UNSUPPORTED_PROPS)[number], unknown>> & {
  config?: object
  legendLetterSpacing?: number | 'auto'
}

/** Throw `UnsupportedFeatureError` for props the SVG backend can't honor. */
export function checkSvgProps(props: SvgCheckedProps, provider: { legendLetterSpacing?: number | 'auto' } = {}): void {
  for (const k of SVG_UNSUPPORTED_PROPS) {
    if (props[k] !== undefined) throw new UnsupportedFeatureError(`<SvgBackend> ${k}`)
  }
  const letterSpacing = props.legendLetterSpacing ?? provider.legendLetterSpacing
  if (typeof letterSpacing === 'number' && letterSpacing !== 0) {
    throw new UnsupportedFeatureError('<SvgBackend> legendLetterSpacing')
  }
  for (const [k, v] of Object.entries(props.config ?? {})) {
    if (v === undefined || IGNORED_CONFIG.has(k)) continue
    if (k === 'scrollZoom' && typeof v === 'boolean') continue
    if (k === 'doubleClick' && DOUBLE_CLICKS.includes(v)) continue
    if (k === 'touchDrag' && typeof v === 'boolean') continue
    if (k === 'touch' && TOUCH_MODES.includes(v)) continue
    if (k === 'scrub' && SCRUB_DIRECTIONS.includes(v)) continue
    if (k === 'loupe' && (typeof v === 'boolean' || (typeof v === 'object' && v !== null))) continue
    throw new UnsupportedFeatureError(`<SvgBackend> config.${k}`)
  }
}

export function SvgBackend(props: SvgBackendProps) {
  const { onError, errorFallback, data, layout, config, strict, style, datatable } = props
  const [errors] = useState(errorReporter)
  const table = dataTableOptions(datatable)
  // (outside the error boundary: a plot that fails to draw still has its numbers)
  const plot = onError === false ? <SvgBackendView {...props} /> : (
    // (catches an unsupported prop, here; `<SvgPlot>` catches its own failures, which keeps `legendRow`)
    <PlotErrorBoundary
      onError={onError}
      reporter={errors}
      resetKeys={[data, layout, xRangeKey(props.xRange), config, strict]}
      fallback={error => <ErrorFrame error={error} fallback={errorFallback} font={layout?.font} height={layout?.height} style={style} />}
    >
      <SvgBackendView {...props} onDrawn={errors.clear} />
    </PlotErrorBoundary>
  )
  return table ? <>{plot}<LazyDataTable data={data} layout={layout} {...table} /></> : plot
}

function SvgBackendView({ onDrawn, ...props }: SvgBackendProps & { onDrawn?: () => void }) {
  const providerConfig = usePlotlyConfig()
  checkSvgProps(props, providerConfig)
  const {
    data,
    layout: userLayout,
    style,
    strict,
    disableMobileFix = false,
    disableTheme = false,
    fitTicks = true,
    legendRow,
    boldWeight,
    customHover: ownCustomHover,
    xRange,
  } = props
  const { theme } = useTheme()
  const isTouch = !useMatchMedia('(hover: hover)')
  const touch: TouchMode = props.config?.touch ?? (props.config?.touchDrag ? 'drag' : 'scroll')
  // (touch gestures opted into: the mobile layout, which turns dragging off on touch devices, steps aside; as it does
  // for a plot that asks for gestures without the `pan` module, which can't move it anyway, so `<SvgPlot>` says it
  // needs `pan` on every device)
  const lacksPan = !moduleOf(props.modules, 'pan') && gestureAsks(userLayout ?? {}, props.config?.scrollZoom, touch).length > 0
  const mobileFix = !disableMobileFix && touch === 'scroll' && !lacksPan
  const ref = useRef<HTMLDivElement>(null)
  // `hover: 'dock'`: the numbers under the chart, through the `customHover` events
  const { pinnedCell, onPinnedCellChange, pinnedPoints, onPinnedPointsChange } = props
  // a heatmap's picks: the app's, or the chart's own (here, so the dock's × lets them go)
  const [ownPicks, setOwnPicks] = useState<HeatmapPicks | null>(null)
  const picksKept = props.picks !== undefined
  const picks = picksKept ? props.picks! : ownPicks
  const onPicksRef = useRef(props.onPicksChange)
  onPicksRef.current = props.onPicksChange
  const setPicks = useCallback((next: HeatmapPicks | null) => {
    if (!picksKept) setOwnPicks(next)
    onPicksRef.current?.(next)
  }, [picksKept])
  // (the app's, read-only without `onPicksChange`)
  const onPicks = picksKept && !props.onPicksChange ? undefined : setPicks
  const dock = useHoverDock({ data, layout: userLayout, hover: props.hover, dock: props.dock, customHover: ownCustomHover, onCellsChange: props.onCellsChange, pinnedCell, onPinnedCellChange, pinnedPoints, onPinnedPointsChange, pinnedX: props.pinnedX, onPinnedXChange: props.onPinnedXChange, onUnpin: onPicks && (() => { if (picks) onPicks(null) }) }, ref)
  // (docked, the dock keeps the pins, and the plot draws them; else the plot keeps its cell's)
  const docked = !!dock.customHover
  const customHover = ownCustomHover ?? dock.customHover
  // `customHover` replaces the native labels, as on the plotly backend: x hover, events only
  const hasCustomHover = !!customHover
  // a controlled x range: the fitted ticks fit it (and not the drag's relayouts)
  const controlledX = xRange !== undefined
  const xKey = xRangeKey(xRange)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rangedLayout = useMemo(() => withXRange(userLayout ?? {}, xRange), [userLayout, xKey])
  const fittedTicks = useFittedTicks(fitTicks, data, rangedLayout, ref)
  const applyTicks = fittedTicks.apply
  // (a string, so a new `data` array alone doesn't rebuild the layout)
  const stackOrder = useMemo(() => stackTraceorder(data, rangedLayout), [data, rangedLayout])
  const autoHovermode = useMemo(() => defaultHovermode(data), [data])
  const layout = useMemo(() => {
    const merged = withStackTraceorder(applyTicks(mergePlotLayouts<SvgLayout>(disableTheme ? {} : themedLayout(theme), mobileFix ? autoMobileLayout(isTouch) : {}, rangedLayout)), stackOrder)
    if (hasCustomHover) return { ...merged, hovermode: ownCustomHover ? 'x' as const : dock.hovermode }
    return withHoverLabelDefaults(merged, theme, { hovermode: autoHovermode, themed: !disableTheme })
  }, [disableTheme, mobileFix, theme, isTouch, rangedLayout, hasCustomHover, ownCustomHover, dock.hovermode, applyTicks, stackOrder, autoHovermode])
  const userOnRelayout = props.onRelayout
  const onRelayout = useCallback<NonNullable<SvgPlotProps['onRelayout']>>(update => {
    if (!controlledX) fittedTicks.onRelayout(update)
    userOnRelayout?.(update)
  }, [fittedTicks, userOnRelayout, controlledX])
  const highlight = props.highlight
  const plotData = useMemo(() => {
    // (a custom hover: no box, but the same points hovered: `'skip'` stays)
    const d = hasCustomHover ? data.map(t => t.hoverinfo === 'skip' ? t : { ...t, hoverinfo: 'none' as const, hovertemplate: undefined }) : withHoverColors(data, layout)
    return highlight ? highlight.fadeTraces(d) : d
  }, [data, hasCustomHover, highlight, layout])
  // `onTraceReorder`: drag legend items to reorder, re-attached after each render (as on the plotly backend)
  const names = useMemo(() => props.traceNames ?? data.map(t => t.name).filter((n): n is string => !!n), [props.traceNames, data])
  const { handlers: { onUpdate: attachDrag }, isDragging } = useLegendDragReorder(ref, names, props.onTraceReorder, SVG_LEGEND)
  const isDraggingRef = useRef(isDragging)
  isDraggingRef.current = isDragging
  const reorderable = !!props.onTraceReorder
  const onScene = useCallback(() => {
    onDrawn?.()
    if (reorderable) attachDrag()
  }, [onDrawn, reorderable, attachDrag])
  useEffect(() => {
    const el = ref.current
    if (!el || !reorderable) return
    // The click (or double-click) that ends a drag isn't a legend click. (Chromium already sends it to `<body>`,
    // not the item; this is for browsers that don't, as the plotly backend's `isDragging` check is.)
    const swallow = (e: MouseEvent) => { if (isDraggingRef.current()) e.stopPropagation() }
    el.addEventListener('click', swallow, true)
    el.addEventListener('dblclick', swallow, true)
    return () => {
      el.removeEventListener('click', swallow, true)
      el.removeEventListener('dblclick', swallow, true)
    }
  }, [reorderable])
  const dismissCustomHover = customHover?.dismiss
  useEffect(() => {
    if (!dismissCustomHover) return
    const onTouchOutside = (e: TouchEvent) => {
      const target = e.target as Element | null
      if (target && (ref.current?.contains(target) || (typeof target.closest === 'function' && keepsPin(target)))) return
      dismissCustomHover()
    }
    document.addEventListener('touchstart', onTouchOutside, { passive: true })
    return () => document.removeEventListener('touchstart', onTouchOutside)
  }, [dismissCustomHover])
  const plot = (
    <div
      ref={ref}
      onMouseLeave={customHover?.handleMouseLeave}
      style={{ width: '100%', ...(disableMobileFix ? {} : TOUCH_SAFE_STYLE), ...style }}
      onContextMenu={disableMobileFix ? undefined : e => e.preventDefault()}
    >
      <SvgPlot
        data={plotData}
        layout={layout}
        // fill the container, as the plotly backend's graph div does (`style={{ height: 540 }}`
        // sizes the plot; with no container height, the default 450 applies)
        style={FILL_HEIGHT}
        strict={strict}
        modules={props.modules}
        disableLegendHover={highlight ? true : props.disableLegendHover}
        disableSoloTrace={highlight ? true : props.disableSoloTrace}
        disableSoloDismiss={props.disableSoloDismiss}
        soloMode={highlight ? undefined : props.soloMode}
        traceNames={props.traceNames}
        soloTrace={props.soloTrace}
        onSoloTraceChange={props.onSoloTraceChange}
        externalActiveTrace={highlight ? highlight.activeTrace : props.externalActiveTrace}
        onActiveTraceChange={highlight ? undefined : props.onActiveTraceChange}
        onHoverTraceChange={highlight ? undefined : props.onHoverTraceChange}
        onResetSolo={props.onResetSolo}
        onLegendItem={props.onLegendItem}
        legendTip={props.legendTip}
        hiddenTraces={props.hiddenTraces}
        onHiddenTracesChange={props.onHiddenTracesChange}
        fadeOpacity={props.fadeOpacity}
        activeStyle={props.activeStyle}
        inactiveStyle={props.inactiveStyle}
        fadeInactiveAxis={props.fadeInactiveAxis}
        boldWeight={boldWeight ?? providerConfig.boldWeight ?? 600}
        legendPinStyle={props.legendPinStyle}
        onHover={both(customHover?.handleHover, props.onHover)}
        onUnhover={both(customHover?.handleUnhover, props.onUnhover)}
        onClick={both(customHover?.handleClick, props.onClick)}
        pinnedCell={docked ? dock.pinnedCell : pinnedCell}
        onPinnedCellChange={docked ? undefined : onPinnedCellChange}
        onCellsChange={docked ? undefined : props.onCellsChange}
        pinnedPoints={docked ? dock.pinnedPoints : pinnedPoints}
        picks={picks}
        onPicksChange={onPicks}
        onBandHover={props.onBandHover}
        onColorbarHover={props.onColorbarHover}
        colorbarLabel={props.colorbarLabel}
        onClickAnnotation={props.onClickAnnotation}
        onHoverAnnotation={props.onHoverAnnotation}
        onUnhoverAnnotation={props.onUnhoverAnnotation}
        disableHoverDismiss={props.disableHoverDismiss}
        unifiedHoverY={props.unifiedHoverY}
        linkedTraces={props.linkedTraces}
        legendItem={props.legendItem}
        legendButtons={props.legendButtons}
        onScene={onScene}
        onRelayout={onRelayout}
        doubleClick={props.config?.doubleClick}
        touch={touch}
        scrub={props.config?.scrub}
        loupe={props.config?.loupe}
        scrollZoom={props.config?.scrollZoom}
        xRange={xRange}
        onXRangeChange={props.onXRangeChange}
        xHome={controlledX ? homeXRange(userLayout) : undefined}
        onError={props.onError}
        errorFallback={props.errorFallback}
      />
      {legendRow}
    </div>
  )
  return dock.place(plot)
}
