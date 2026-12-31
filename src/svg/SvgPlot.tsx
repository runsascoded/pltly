/**
 * `<SvgPlot>`: renders a `Scene` (see `scene.ts`) as plain SVG, with pltly's legend interactions
 * (hover highlight, click to pin/solo, outside-click dismiss) from the shared interaction core
 * (`src/interaction/`), the same state machine `<Plot>` runs over plotly. Fade/solo styling is
 * declarative: `fadeTargets` overrides are merged into the data before layout, so every state
 * change is one React render (one paint), with no imperative restyles.
 *
 * Size comes from `width`/`height` props, else `layout.width`/`layout.height`, else the container
 * (`ResizeObserver`; height falls back to plotly's default 450 if the container has none).
 *
 * Theming: colors the layout leaves unset render as `var(--pltly-*, <plotly default>)` (see
 * `THEME_VARS`), so e.g. `.dark { --pltly-text: #ddd; --pltly-grid: #333 }` re-themes without a
 * relayout.
 */
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { getFontsVersion, serverFontsVersion, subscribeFonts } from '../core/measure'
import { UnsupportedFeatureError, yAxisIdOf, type AxisId, type Layout, type ShapeLayout, type Trace, type YAxisId } from './schema'
import { layoutRange, layoutScene, marksInOrder, moduleOf, needsModule, reporter, type AxisScene, type BarMark, type GridScene, type HeatmapMark, type MainTitleScene, type ScatterMark, type Scene } from './scene'
import type { ColorbarHoverEvent } from './colorbarHighlight'
import type { ColorbarRenderOpts } from './useColorbarHighlight'
import { Label, SegmentLine } from './AxisMarks'
import type { ImageScene } from './images'
import type { ClipAxes } from './shapes'
import { SHOW_ALL_TRACE, itemShape, type MeasureText, type StripTier } from './legend'
import { applyStyle, DEFAULT_FADE_OPACITY, fadeTargets, soloEmptiedYAxes, soloVisibility, traceActivity, type ActiveSelection, type StyleFn } from '../interaction/fade'
import { hasTips, legendNames, legendTargets, partTip, shapeItemName, splitTargets, toggleHidden, togglesTraces, withHidden, withHiddenShapes, type LegendItemEvent, type LegendTarget, type LegendTipFn, type LegendTipItem, type OnLegendItem } from '../interaction/legend-targets'
import { canHover, LegendTip, tipAnchor, type TipAnchor } from '../react/LegendTip'
import { useActiveTrace } from '../interaction/useActiveTrace'
import type { CellRef, CellsShown, PointRef } from '../interaction/cells'
import { pickRegionAt, type HeatmapBand, type HeatmapPicks } from './picks'
import { useHoverTrace } from '../interaction/useHoverTrace'
import { useOutsideDismiss } from '../interaction/useOutsideDismiss'
import type { LegendClickEvent } from '../react/useSoloTrace'
import { AnnotationLayer, type AnnotationHandlers, type AnnotationLayerProps } from './AnnotationLayer'
import { HoverLayer, type HoverEvent, type LoupeOptions, type LoupeZoom } from './HoverLayer'
import { LegendLayer, MarkerShape, type LegendItemHandlers, type LegendItemRenderer, type LegendItemState, type LegendRenderOpts } from './LegendLayer'
import { LEGEND_BUTTON_SIZE, type LegendButton, type LegendButtons } from './legendButtons'
import { PatternDef } from './PatternFill'
import type { HeatmapModule, PanModule, ScatterglModule, SvgModule } from './modules'
import { TextAt, TextLines } from './TextLines'
import type { DoubleClick, ScrubDirection, TouchClaim, TouchMode } from './pan'
import type { RelayoutUpdate } from './usePan'
import { dragAxes, gestureAsks } from './movable'
import { recordFigure, SVG_PLOT_CLASS } from './figure'
import { ErrorFrame, PlotErrorBoundary, type ErrorFallback } from './PlotErrorBoundary'
import { errorReporter } from '../core/errors'
import { homeXRange, withXRange, xRangeKey, type XRange, type XRangeInput } from '../core/x-range'
import type { BarText } from './barText'
import type { PatternScene } from './pattern'

/** plotly: plots/layout_attributes.ts default `height` (used when the container has no height). */
const DEFAULT_HEIGHT = 450

/** Legend interaction props, with `<Plot>`'s semantics (see `PlotProps`). */
export interface SvgInteractionProps {
  /** Disable legend hover highlight. */
  disableLegendHover?: boolean
  /** Disable click-to-pin/solo. */
  disableSoloTrace?: boolean
  /** Disable outside-click/tap dismiss of the pin (`keepsPin`: the page's controls and `[data-pltly-keep-pin]` regions
   *  keep it; `[data-pltly-unpin]` opts controls out). */
  disableSoloDismiss?: boolean
  /** `'fade'` (default): restyle inactive traces; `'hide'`: `visible: 'legendonly'` + y autorange. */
  soloMode?: 'fade' | 'hide'
  /** Trace names that take part in legend interaction (default: every named trace). */
  traceNames?: string[]
  /** Controlled pin; pair with `onSoloTraceChange`. */
  soloTrace?: string | null
  onSoloTraceChange?: (name: string | null) => void
  /** Another plot's active trace; fills in when there's no local hover/pin. */
  externalActiveTrace?: string | null
  /** The local active trace (`pinned ?? hovered`) changed. */
  onActiveTraceChange?: (name: string | null) => void
  onHoverTraceChange?: (name: string | null) => void
  /** Pin reset by outside click / legend double-click. */
  onResetSolo?: () => void
  /** Every legend item event: a click or hover, on its swatch or label (`layout.legend.swatch` / `label` set what
   *  each does). Return `false` to skip the built-in action. */
  onLegendItem?: OnLegendItem
  /** Each legend part's tip, from its item and its state (e.g. "Mark %s" while hidden, "Hide %s" while shown): its
   *  text, or `null` for none. Over `layout.legend.swatch.tip` / `label.tip`; with it, every item has a hit region
   *  per part */
  legendTip?: LegendTipFn
  /** pltly's: buttons on each legend item (but "Hide all"), in place of its swatch, e.g. an eye that shows or hides it
   *  and an app's own action on it. Each has its own hit region, tip, click and `aria-pressed`, and is a keyboard stop
   *  (arrows step through them); `onLegendItem`'s events name it (`button`). See `LegendButtons` */
  legendButtons?: LegendButtons
  /** Controlled hidden traces (`legend.swatch.click: 'toggle'`, or `itemclick: 'toggle'`); pair with
   *  `onHiddenTracesChange` */
  hiddenTraces?: readonly string[]
  /** Traces toggled off or on in the legend: every hidden trace's name */
  onHiddenTracesChange?: (names: string[]) => void
  /** Inactive-trace opacity when `inactiveStyle` is absent (default 0.3). */
  fadeOpacity?: number
  /** Overrides for the active trace (nested plotly attrs, e.g. `{ line: { width: 5 } }`). */
  activeStyle?: StyleFn
  /** Overrides for inactive traces while one is active (default `{ opacity: fadeOpacity ?? 0.3 }`). */
  inactiveStyle?: StyleFn
  /** Font weight of the pinned trace's legend text (default 600; `'normal'` disables). */
  boldWeight?: number | 'bold' | 'normal'
  /** How the pinned trace's legend item shows it's pinned, beyond the bold (hover looks as it did): `'box'` (default)
   *  a box behind the item, tinted with the legend's text color (`.pltly-legend-pin`, restyled by CSS); `'none'`.
   *  The item's `<g>` has `pltly-legend-item--pinned` either way. Custom items (`legendItem`) draw their own, from
   *  their state's `pinned`. */
  legendPinStyle?: 'box' | 'none'
  /** With two y axes, fade the labels, title and gridlines of the one the active trace isn't on. */
  fadeInactiveAxis?: boolean
  /** Traces that follow the active one (e.g. its average): called with it (or `null`) and `data`, and drawn
   *  after `data`. `soloMode: 'hide'` doesn't hide them; the fade treats them as any other trace. As on
   *  `<Plot>`, a new function alone doesn't re-run it: `data` or the active trace has to change. */
  linkedTraces?: (active: Trace | null, data: readonly Trace[]) => Trace[]
}

export interface SvgPlotProps extends SvgInteractionProps, AnnotationHandlers {
  data: readonly Trace[]
  layout?: Layout
  width?: number
  height?: number
  /** Default `true`: unsupported attributes throw `UnsupportedFeatureError`. `false`: warn + ignore. */
  strict?: boolean
  className?: string
  style?: CSSProperties
  /** Legend text measurement (default: canvas `measureText`). */
  measureText?: MeasureText
  /** Custom legend items, in place of plotly's symbol and text: `size(entry)` declares each item's box, which the
   *  legend lays out (rows, columns, `rows: 'balanced'`, margins) as it would plotly's items, and `render(entry, state)`
   *  draws it. Hover, click / pin and drag stay pltly's. Keep it stable (e.g. module-level or memoized): a new one
   *  lays the plot out again. */
  legendItem?: LegendItemRenderer
  /** What the figure needs beyond scatter and bar traces: `histogram`, `heatmap`, `scattergl`, `scaleanchor`, `images`
   *  (`pltly/svg/modules`), and `pan` for anything that moves the plot (drag, wheel, pinch, double-click reset; read
   *  when the plot mounts). Keep the array stable (module-level or memoized): a new one lays the plot out again. */
  modules?: readonly SvgModule[]
  /** Receives each laid-out `Scene` after it renders (debugging / tests). */
  onScene?: (scene: Scene) => void
  /** plotly `plotly_hover`: the hovered points changed (`points[i].curveNumber/pointNumber/x/y/data/customdata`). */
  onHover?: (e: HoverEvent) => void
  /** plotly `plotly_unhover`: the previously hovered points. */
  onUnhover?: (e: HoverEvent) => void
  /** plotly `plotly_click`: a click/tap on the plot area that hits at least one point. */
  onClick?: (e: HoverEvent) => void
  /** The pinned heatmap cell, when the app keeps it (`<SvgBackend>`'s hover dock does): drawn, and a click on a cell
   *  only emits `onClick`, unless `onPinnedCellChange` takes the pin. Without it, the plot keeps its own: a click or
   *  tap on a cell pins it (again unpins), as Enter does the keyboard's; Escape or a click elsewhere unpins.
   *  `clickmode: 'none'`: no pin */
  pinnedCell?: CellRef | null
  /** The pin a click or tap on a cell (again: `null`), Enter, Escape or a click elsewhere asks for: with `pinnedCell`,
   *  for the app to keep (it shows what's passed back, so a pin it moves, say to the same day when the cells re-lay
   *  out, holds); without it, the plot's own, as it changes */
  onPinnedCellChange?: (cell: CellRef | null) => void
  /** A heatmap's cells the plot shows changed: the hovered one (a mouse's, the keyboard's, a scrub's; not a tap's, whose
   *  cell is the click's) and the pinned one (its own, or `pinnedCell`), each `null` with none. Not called at first,
   *  with neither. */
  onCellsChange?: (cells: CellsShown) => void
  /** The pinned points, when the app keeps them (`<SvgBackend>`'s hover dock does, in a figure with a heatmap): a
   *  mark on each (a dot in its trace's color, cased in the background's). Hovered points have one too, in a figure
   *  with heatmap cells or with this (fainter while anything's pinned) */
  pinnedPoints?: readonly PointRef[] | null
  /** A heatmap's picked rows and columns (one with `hovercross`, in its styles), when the app keeps them (`null`: none):
   *  drawn, and each pick or release asks for them (`onPicksChange`). A row's picked from its band of the y axis's
   *  labels, a column from a panel under the heatmap on its x axis (a line's): a click (Cmd / Ctrl: one more, Shift: a
   *  run), a mouse's drag (a run: not a zoom there), a finger's tap on a row's band, or long press, then drag. Escape or
   *  a tap off the chart lets them go. Without them, the plot keeps its own, and `onPicksChange` follows them;
   *  `clickmode: 'none'`: no picking */
  picks?: HeatmapPicks | null
  onPicksChange?: (picks: HeatmapPicks | null) => void
  /** A heatmap's row or column hovered on its own changed (`null`: none): a row's band of the y axis's labels (a
   *  mouse's), or the column at a hovered point of a panel under it (a line's) */
  onBandHover?: (band: HeatmapBand | null) => void
  /** A heatmap's colorbar highlight (`colorbar.highlight`): the value hovered on its bar (or dragged to, or stepped to
   *  with its arrow keys), the values it picks, and how many cells match; `null` when it ends. */
  onColorbarHover?: (e: ColorbarHoverEvent | null) => void
  /** The highlight marker's text, for value `z` on trace `curveNumber`'s colorbar (default: the bar's tick format,
   *  with hover's extra digits), and the bar's `aria-valuetext`. */
  colorbarLabel?: (z: number, curveNumber: number) => string
  /** Keep hover labels through outside taps/clicks and drags. */
  disableHoverDismiss?: boolean
  /** With `hovermode: 'x unified'`: keep the hover box's top here, px from the figure's top. By default
   *  it moves up and down with the hovered points. */
  unifiedHoverY?: number
  /** plotly `plotly_relayout`, after a pan (`layout.dragmode: 'pan'`) or a box zoom (`'zoom'`, plotly's default):
   *  `{ 'xaxis.range[0]': …, 'xaxis.range[1]': … }` per moved axis, date axes' as date strings. A double-click on the
   *  plot area is plotly's `'reset+autosize'`: after a pan or zoom, `{ 'xaxis.range': <the layout's> }`
   *  (`'xaxis.autorange': true` where it has none); else
   *  `{ 'xaxis.autorange': true }`. */
  onRelayout?: (update: RelayoutUpdate) => void
  /** plotly's `config.doubleClick` (default `'reset+autosize'`); `false` keeps the ranges. See `DoubleClick`. */
  doubleClick?: DoubleClick
  /** Controlled x range (`null`: autorange), over `layout.xaxis`'s `range` / `autorange`: a pan or zoom along x
   *  previews the move, then asks for the new range (`onXRangeChange`), and the axis shows `xRange` again. `Date`s,
   *  date strings or epoch ms on a date axis; numbers on others. See `<Plot xRange>`. */
  xRange?: XRangeInput | null
  /** A pan, box zoom or double-click (which asks for `layout.xaxis.range`, or `null`, autorange) asks for an x range
   *  other than `xRange`: `Date`s on a date axis, numbers on others. See `<Plot onXRangeChange>`. */
  onXRangeChange?: (range: XRange | null) => void
  /** Where a double-click takes a controlled x (`xRange`): its home, by default `layout.xaxis.range` (`homeXRange`);
   *  `null`: none (autorange). For a `layout` with `xRange` already in it (`<SvgBackend>`'s), the app's own. */
  xHome?: XRangeInput | null
  /** What touch does on the plot area (default `'scroll'`: a swipe scrolls the page, a tap shows the hover there).
   *  `'drag'`: one finger pans or zooms, per `dragmode`, as the mouse does. `'scrub'`: one finger dragged sideways
   *  moves the hover (`onHover` fires; the hover stays when it lifts), a vertical swipe scrolls the page, two fingers
   *  pan and pinch x (unless `fixedrange`, whatever the `dragmode`), and a double tap is a double-click. `'pan'`: one
   *  finger dragged sideways pans x, a vertical swipe scrolls the page, two fingers zoom x about where they began, a
   *  tap shows the hover (pins a heatmap cell), and a long press (350ms), then a drag, moves the hover as `'scrub'`'s
   *  one finger does (`loupe` magnifies what's under it). See `TouchMode`. plotly's touch drags pan or zoom wherever
   *  `dragmode` allows. */
  touch?: TouchMode
  /** With `touch: 'scrub'`: which one-finger drags on a plot area move the hover. `'sideways'` (default): those mostly
   *  sideways, and a vertical swipe scrolls the page. `'any'`: all of them, so the page scrolls only from outside the
   *  plot areas (the margins, tick labels, the legend, the page beside the plot). See `ScrubDirection`. */
  scrub?: ScrubDirection
  /** With `touch: 'pan'` or `'scrub'`: while a long press (350ms) moves the hover, what's under the finger, magnified,
   *  in a circle above it (a heatmap's hovered cell outlined), as it would otherwise hide it. With `'scrub'`, a finger
   *  held still that long shows it, until it lifts; one that moves first scrubs without it. `true`: 96px across, at
   *  2.5×. `zoom: { x, y }` magnifies each axis its own, for cells thin across and tall (lines and dots stretch with
   *  them). Default off */
  loupe?: boolean | { size?: number, zoom?: LoupeZoom }
  /** @deprecated `touch: 'drag'` (`true`) or `'scroll'`. */
  touchDrag?: boolean
  /** plotly's `config.scrollZoom`: the wheel zooms the hovered panel's axes without `fixedrange`, about the pointer,
   *  whatever the `dragmode` (plotly's factor, `exp(deltaY / 200)` with `deltaY` clamped to ±20). Each step shows at
   *  once; `onRelayout` / `onXRangeChange` get the range 50ms after the last wheel event. Default `false`. Needs the
   *  `pan` module, as do drags (`layout.dragmode`), `touch: 'drag'`, `'pan'`, and `'scrub'`'s two fingers. */
  scrollZoom?: boolean
  /** The plot failed to draw (e.g. `strict`'s `UnsupportedFeatureError`). Whether or not this is passed, the error
   *  doesn't throw: a box the plot's size (`data-pltly-error`) says so (`errorFallback`) until `data`, `layout`,
   *  `xRange`, `width`, `height`, `strict`, `measureText`, `legendItem` or `modules` changes, when it draws again, and React logs it
   *  (`console.error`, or a React 19 root's `onCaughtError`). This is called with each failure, but not one like the
   *  last until the plot draws. `false`: the error throws, as any component's (to the app's error boundary, or React
   *  unmounts the page). */
  onError?: ((error: Error) => void) | false
  /** What a plot that failed to draw shows, centered in a box its size: content, or a function of the error.
   *  Default: a line saying the chart couldn't be drawn, and the error below it, in `layout.font`'s color; `null`:
   *  nothing. */
  errorFallback?: ErrorFallback
}

function useContainerSize(enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ width: number, height: number } | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!enabled || !el) return
    const update = (width: number, height: number) =>
      setSize(prev => prev && prev.width === width && prev.height === height ? prev : { width, height })
    // Seed synchronously: hidden/background tabs defer `ResizeObserver`
    // callbacks until shown (same reason as `useContainerWidth`).
    const { width, height } = el.getBoundingClientRect()
    if (width > 0) update(width, height)
    const ro = new ResizeObserver(entries => {
      const r = entries[0].contentRect
      update(r.width, r.height)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [enabled])
  return { ref, size }
}

const EMPTY_LAYOUT: Layout = {}
/** What a strip legend's held height (`legend.placement: 'x'`) is for: its width, fonts, items (the names of the
 *  traces and shapes that can have one) and options; not their x's, nor traces and shapes without items, which come
 *  and go (a page's marks, guides, shadow traces) */
function stripKey(w: number, fonts: number, data: readonly Trace[], layout: Layout): string {
  const names = [...data.filter(t => t.showlegend !== false).map(t => t.name ?? ''), ...(layout.shapes ?? []).filter(s => s.showlegend).map(s => s.name ?? '')]
  return JSON.stringify([w, fonts, names, layout.legend])
}
/** Text drawn as it's measured (`canvasMeasureText`'s): unhinted, its glyphs at fractional positions. Otherwise Chrome
 *  on Linux at 1× hints SVG text, rounding each glyph's advance, and a label runs up to a few px past the width the
 *  layout gave it (into a pole beside it, or the next item) */
const TEXT_RENDERING = 'geometricPrecision'
const NO_TRACES: Trace[] = []
const NO_NAMES: ReadonlySet<string> = new Set()

/** What `<SvgPlot>` uses of the `pan` module. */
/** The `heatmap` module's colorbar highlight hook; without the module, no colorbars */
type ColorbarHook = { useColorbarHighlight: (...args: Parameters<HeatmapModule['useColorbarHighlight']>) => ColorbarRenderOpts | undefined }
const NO_COLORBAR: ColorbarHook = { useColorbarHighlight: () => undefined }

/** What `<SceneSvg>` draws heatmaps and colorbars with: the `heatmap` module's */
export type HeatmapDrawing = Pick<HeatmapModule, 'HeatmapNode' | 'ColorbarLayer' | 'activeHighlight' | 'HeatmapLoupe'>

type Gestures = { usePan: PanModule['usePan'], ZoomLayer: (props: Parameters<PanModule['ZoomLayer']>[0]) => ReactNode }

/** Without the `pan` module: nothing moves the plot (so there's no zoom box). */
const NO_PAN: Gestures = {
  usePan: (_ref, layout) => ({ layout, dragging: false, zoom: null }),
  ZoomLayer: () => null,
}

/** What a development build logs (once per page) for a plot whose drag would zoom, with `pan`: which plot (`which`),
 *  then its element (DevTools highlights it) */
const dragNote = (which: string) => `[pltly] A plot${which && ` (${which})`} leaves \`dragmode\` unset (plotly's ` +
  "default, 'zoom') but has no `pan` module, so dragging over it does nothing. To zoom, pass `pan` from " +
  "'pltly/svg/modules' in `modules`; to drop this note, set `dragmode: false`. (Development builds only, once per page.)"
let dragNoted = false

/** A plot, for a console note: its title, else its first traces' names */
function plotLabel(layout: Layout, data: readonly Trace[]): string {
  const title = typeof layout.title === 'string' ? layout.title : layout.title?.text
  if (title) return `"${title}"`
  const names = data.map(t => t.name).filter((n): n is string => !!n)
  return names.length ? `traces ${names.slice(0, 3).join(', ')}${names.length > 3 ? ', …' : ''}` : ''
}

/** (Node's, or what a bundler writes in its place; the build has no Node types) */
declare const process: { env: { NODE_ENV?: string } }

/** A development build: bundlers replace `process.env.NODE_ENV` (as React's own checks need it); a browser with nothing
 *  to replace it throws, and isn't one. */
function isDev(): boolean {
  try { return process.env.NODE_ENV !== 'production' } catch { return false }
}

/** A plot that asks for gestures (`gestureAsks`) without the `pan` module: reported once per change (`strict`: thrown,
 *  to the error boundary). One that leaves `dragmode` unset asks for nothing (a drag just doesn't zoom), but a
 *  development build notes it, once per page, once it has data (not a loading state's empty plot), naming it: a plot
 *  that zoomed before `pan` was a module doesn't, silently. */
function useGesturesReport(
  pan: boolean,
  layout: Layout,
  data: readonly Trace[],
  scrollZoom: boolean | undefined,
  touch: TouchMode,
  strict: boolean,
  el: RefObject<HTMLElement>,
) {
  const asked = pan ? '' : gestureAsks(layout, scrollZoom, touch).join(', ')
  useMemo(() => { if (asked) reporter(strict)(asked, needsModule('pan')) }, [asked, strict])
  const wouldZoom = !pan && layout.dragmode === undefined && dragAxes(layout).length > 0 && data.some(t => t.visible !== false)
  const label = wouldZoom ? plotLabel(layout, data) : ''
  useEffect(() => {
    if (!wouldZoom || dragNoted || !isDev()) return
    dragNoted = true
    if (el.current) console.info(dragNote(label), el.current)
    else console.info(dragNote(label))
  }, [wouldZoom, label, el])
}

/** Pin `layout`'s axes to `scene`'s resolved ranges (plotly's `applyFadeSolo` pins them after a
 *  fade restyle, so e.g. an active-trace bar `width` doesn't re-autorange). */
function pinRanges(layout: Layout, scene: Scene): Layout {
  return {
    ...layout,
    xaxis: { ...layout.xaxis, range: layoutRange(scene.xaxis), autorange: false },
    ...(scene.xaxis2 && { xaxis2: { ...layout.xaxis2, range: layoutRange(scene.xaxis2), autorange: false } }),
    yaxis: { ...layout.yaxis, range: layoutRange(scene.yaxis), autorange: false },
    ...(scene.yaxis2 && { yaxis2: { ...layout.yaxis2, range: layoutRange(scene.yaxis2), autorange: false } }),
  }
}

export function SvgPlot(props: SvgPlotProps) {
  const { onError, errorFallback, onScene, data, layout = EMPTY_LAYOUT, width, height, strict, measureText, legendItem, modules, className, style } = props
  const [errors] = useState(errorReporter)
  const drew = useCallback((scene: Scene) => { errors.clear(); onScene?.(scene) }, [errors, onScene])
  if (onError === false) return <SvgPlotView {...props} />
  return (
    <PlotErrorBoundary
      onError={onError}
      reporter={errors}
      resetKeys={[data, layout, xRangeKey(props.xRange), width, height, strict, measureText, legendItem, modules]}
      fallback={error => (
        <ErrorFrame
          error={error}
          fallback={errorFallback}
          font={layout.font}
          className={className ? `${SVG_PLOT_CLASS} ${className}` : SVG_PLOT_CLASS}
          width={width ?? layout.width}
          height={height ?? layout.height}
          style={style}
        />
      )}
    >
      <SvgPlotView {...props} onScene={drew} />
    </PlotErrorBoundary>
  )
}

function SvgPlotView({
  data: dataIn,
  layout: layoutIn = EMPTY_LAYOUT,
  width,
  height,
  strict = true,
  className,
  style,
  measureText,
  legendItem,
  modules,
  onScene,
  onHover,
  onUnhover,
  onClick,
  pinnedCell,
  onPinnedCellChange,
  onCellsChange,
  pinnedPoints,
  picks,
  onPicksChange,
  onBandHover,
  onColorbarHover,
  colorbarLabel,
  onClickAnnotation,
  onHoverAnnotation,
  onUnhoverAnnotation,
  disableHoverDismiss = false,
  unifiedHoverY,
  disableLegendHover = false,
  disableSoloTrace = false,
  disableSoloDismiss = false,
  soloMode = 'fade',
  traceNames,
  soloTrace: soloTraceProp,
  onSoloTraceChange,
  externalActiveTrace,
  onActiveTraceChange,
  onHoverTraceChange,
  onResetSolo,
  onLegendItem,
  legendTip,
  legendButtons,
  hiddenTraces,
  onHiddenTracesChange,
  fadeOpacity,
  activeStyle,
  inactiveStyle,
  boldWeight = 600,
  legendPinStyle = 'box',
  fadeInactiveAxis = false,
  linkedTraces,
  onRelayout,
  doubleClick,
  touch: touchMode,
  scrub,
  touchDrag,
  loupe: loupeIn,
  scrollZoom,
  xRange,
  onXRangeChange,
  xHome,
}: SvgPlotProps) {
  const fixedW = width ?? layoutIn.width
  const fixedH = height ?? layoutIn.height
  const { ref, size } = useContainerSize(fixedW === undefined || fixedH === undefined)
  const w = fixedW ?? size?.width
  const h = fixedH ?? (size?.height || DEFAULT_HEIGHT)

  // traces toggled off in the legend (`legend.swatch.click: 'toggle'`), with their shadows: `legendonly`
  const [ownHidden, setOwnHidden] = useState<ReadonlySet<string>>(NO_NAMES)
  const hidden = useMemo(() => hiddenTraces ? new Set(hiddenTraces) : ownHidden, [hiddenTraces, ownHidden])
  const setHidden = useCallback((next: ReadonlySet<string>) => {
    if (!hiddenTraces) setOwnHidden(next)
    onHiddenTracesChange?.([...next])
  }, [hiddenTraces, onHiddenTracesChange])
  const data = useMemo(() => withHidden(dataIn, hidden), [dataIn, hidden])
  // shapes too: hidden items', and their groups' (`shapes[].showlegend`)
  const layout = useMemo(() => {
    const shapes = withHiddenShapes(layoutIn.shapes, hidden, dataIn)
    return shapes === layoutIn.shapes ? layoutIn : { ...layoutIn, shapes: shapes as ShapeLayout[] }
  }, [layoutIn, hidden, dataIn])

  // Interaction state (shared core; same flags/semantics as `<Plot>`)
  const names = useMemo(
    () => traceNames ?? data.map(d => d.name).filter((n): n is string => !!n),
    [traceNames, data],
  )
  const { hoverTrace, over, out } = useHoverTrace(names)
  const { activeTrace, soloTrace, onLegendClick, onLegendDoubleClick, resetSolo } = useActiveTrace(names, hoverTrace, {
    soloTrace: soloTraceProp,
    onSoloTraceChange,
    externalActiveTrace,
    onActiveTraceChange,
    onHoverTraceChange,
  })
  const hoverEnabled = !disableLegendHover || !!onActiveTraceChange || !!onHoverTraceChange
  // what the swatch and the label do (`legend.swatch` / `label`, else `itemclick`: `false`, nothing)
  const itemTargets = useMemo(() => legendTargets(layout.legend), [layout.legend])
  const pinEnabled = !disableSoloTrace || !!onActiveTraceChange
  const clickEnabled = (itemTargets.swatch.click === 'pin' || itemTargets.label.click === 'pin') && pinEnabled
  const doubleClickEnabled = layout.legend?.itemdoubleclick !== false
  // hovering an item whose target highlights its `legendgroup`: the group (unless a trace is pinned)
  const [hoverGroup, setHoverGroup] = useState<string | null>(null)
  const fadeActive = useMemo<ActiveSelection>(
    () => soloTrace === null && hoverGroup !== null && hoverTrace !== null ? { group: hoverGroup } : activeTrace,
    [soloTrace, hoverGroup, hoverTrace, activeTrace],
  )
  const fadeEnabled = !(disableLegendHover && disableSoloTrace)
  const boldEnabled = !(disableLegendHover && disableSoloTrace && !onActiveTraceChange && !onHoverTraceChange)
  // as on the plotly backend, clicking an annotation isn't a click outside (`KEEP_PIN_SELECTOR`)
  useOutsideDismiss(
    !disableSoloDismiss && !(disableSoloTrace && !onActiveTraceChange),
    () => { resetSolo(); onResetSolo?.() },
  )

  const linkedRef = useRef(linkedTraces)
  linkedRef.current = linkedTraces
  const hasLinked = !!linkedTraces
  const linked = useMemo(
    () => linkedRef.current?.(activeTrace ? data.find(t => t.name === activeTrace) ?? null : null, data) ?? NO_TRACES,
    [data, activeTrace, hasLinked],
  )
  // what's drawn: `data`, then the linked traces
  const all = useMemo(() => linked.length ? [...data, ...linked] : data, [data, linked])

  // `dragmode` `'pan'` / `'zoom'`: `view` is `layout` with the panned or zoomed ranges
  const sceneRef = useRef<Scene | null>(null)
  // a controlled x range (apps often pass a new array each render: the layout changes with the range)
  const xKey = xRangeKey(xRange)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ranged = useMemo(() => withXRange(layout, xRange), [layout, xKey])
  const xControl = xRange === undefined ? undefined : { range: xRange, onChange: onXRangeChange, home: xHome !== undefined ? xHome : homeXRange(layout) }
  const touch: TouchMode = touchMode ?? (touchDrag ? 'drag' : 'scroll')
  // (a hook: read when the plot mounts, so later renders call the same hooks)
  const [{ usePan, ZoomLayer }] = useState<Gestures>(() => moduleOf(modules, 'pan') ?? NO_PAN)
  useGesturesReport(usePan !== NO_PAN.usePan, ranged, dataIn, scrollZoom, touch, strict, ref)
  // `touch: 'pan'`: which gesture a finger is, a pan's or a long press's (shared by `usePan` and `HoverLayer`)
  const claim = useRef<TouchClaim | null>(null)
  const longPress = touch === 'pan' ? claim : undefined
  // (a mouse's drag on a panel under a heatmap picks its columns, when it can: not a pan or a zoom)
  const picking = layout.clickmode !== 'none' && (picks === undefined || !!onPicksChange)
  const skip = useCallback((x: number, y: number) => picking && !!sceneRef.current && pickRegionAt(sceneRef.current.hover, { x, y })?.part === 'column', [picking])
  const { layout: view, dragging, zoom } = usePan(ref, ranged, sceneRef, { onRelayout, doubleClick, touch, scrollZoom, x: xControl, claim: longPress, skip })
  const marksId = `pltly-marks-${useId().replace(/:/g, '')}`
  const loupeOn = (touch === 'pan' || touch === 'scrub') && !!loupeIn

  // `legend.placement: 'x'`: the last layout's tiers, kept while they work (an item's x moving a little doesn't swap
  // it with its neighbor's tier)
  const stripRef = useRef<StripTier[] | undefined>(undefined)
  // (and its height, held while it has the same items at the same width: x's that move, the app's or a pan's, and
  // items that leave the range, zoomed, don't move the plot. Unzoomed, it grows where a layout needs more, and keeps
  // that; zoomed, it's the unzoomed one's)
  const tiersRef = useRef<{ key?: string, tiers?: number, band?: number }>({})
  const zoomed = view !== ranged
  // (`legendButtons`, as the layout sees them: by value, so an app's inline object doesn't lay the plot out again)
  const buttonCount = legendButtons?.buttons.length ?? 0
  const buttonSize = legendButtons?.size ?? LEGEND_BUTTON_SIZE
  const buttonToggles = !!legendButtons?.buttons.some(b => b.click === 'toggle')
  const buttonsLayout = useMemo(() => buttonCount ? { count: buttonCount, size: buttonSize, toggles: buttonToggles } : undefined, [buttonCount, buttonSize, buttonToggles])
  // (a font that loads after the first layout: laid out again, its text measured afresh)
  const fonts = useSyncExternalStore(subscribeFonts, getFontsVersion, serverFontsVersion)
  const heldKey = w && view.legend?.placement === 'x' ? stripKey(w, fonts, all, view) : undefined
  const scene = useMemo(() => {
    if (!w) return null
    const held = heldKey !== undefined && tiersRef.current.key === heldKey ? tiersRef.current : undefined
    const opts = { width: w, height: h, strict, measureText, legendItemSize: legendItem?.size, legendButtons: buttonsLayout, modules, legendStrip: stripRef.current, legendStripTiers: held?.tiers, legendStripBand: held?.band }
    // 'hide': non-active legend traces → `legendonly`, y autoranges over what's left (if anything)
    const hide = soloMode === 'hide' && !!activeTrace
    const baseData = hide ? [...soloVisibility(data, activeTrace), ...linked] : all
    let baseLayout = view
    // every trace as given (for `hide`, which leaves only the active one)
    let full: Scene | undefined
    const fullScene = () => full ??= layoutScene(all, view, opts)
    if (hide) {
      baseLayout = { ...view, yaxis: { ...view.yaxis, autorange: true, range: undefined } }
      const emptied = soloEmptiedYAxes(data, activeTrace)
      if (emptied.length) {
        const { yaxis, yaxis2 } = pinRanges(view, fullScene())
        if (emptied.includes('y')) baseLayout.yaxis = yaxis
        if (emptied.includes('y2')) baseLayout.yaxis2 = yaxis2
      }
    }
    // `layout.groupmeans`' lines stay as every trace, unstyled, draws them
    const means = (s: Scene) => s.groupMeans ? { ...opts, groupMeans: s.groupMeans.calc } : opts
    const base = layoutScene(baseData, baseLayout, hide && view.groupmeans ? means(fullScene()) : opts)
    if (!fadeEnabled || soloMode === 'hide') return base
    const targets = fadeTargets(all, fadeActive, { fadeOpacity, activeStyle, inactiveStyle })
    if (!targets.some(Boolean)) return base
    return layoutScene(all.map((t, i) => applyStyle(t, targets[i])), pinRanges(view, base), means(base))
  }, [data, linked, all, view, w, h, strict, measureText, legendItem, buttonsLayout, modules, soloMode, activeTrace, fadeActive, fadeEnabled, fadeOpacity, activeStyle, inactiveStyle, zoomed, fonts])

  sceneRef.current = scene
  if (scene?.legend?.strip) stripRef.current = scene.legend.strip
  if (!zoomed) tiersRef.current = { key: heldKey, tiers: scene?.legend?.tiers, band: scene?.legend?.band }
  // (`heatmap`'s, read when it mounts, as `pan` is)
  const [{ useColorbarHighlight }] = useState<ColorbarHook>(() => moduleOf(modules, 'heatmap') ?? NO_COLORBAR)
  const colorbarOpts = useColorbarHighlight(scene, ref, { fadeOpacity: fadeOpacity ?? DEFAULT_FADE_OPACITY, colorbarLabel, onColorbarHover })

  useEffect(() => { if (ref.current && w) recordFigure(ref.current, { data: all, layout: { ...view, width: w, height: h }, legendItem, modules }) }, [all, view, w, h, legendItem, modules])

  useEffect(() => { if (scene) onScene?.(scene) }, [scene, onScene])

  const activeInput = fadeInactiveAxis && activeTrace ? data.find(t => t.name === activeTrace) : undefined
  const fadedAxis = activeInput ? (yAxisIdOf(activeInput) === 'y' ? 'y2' : 'y') : null

  /** A legend item's name: its trace's, or its shape's (`shapes[].showlegend`) */
  const nameOf = useCallback((i: number) => {
    const k = itemShape(i)
    return k === null ? all[i]?.name : layoutIn.shapes?.[k] && shapeItemName(layoutIn.shapes[k], k)
  }, [all, layoutIn.shapes])
  const activity = useMemo(() => legendItem ? traceActivity(all, fadeActive) : [], [legendItem, all, fadeActive])
  const buttons = buttonCount ? legendButtons!.buttons : null
  const toggles = togglesTraces(itemTargets) || buttonToggles
  const tips = hasTips(itemTargets) || !!legendTip || !!buttons?.some(b => b.tip)
  /** The button a part is (`k`, a `'swatch'`), or that the label acts as (`legendButtons.label`) */
  const buttonOf = useCallback((target: LegendTarget, k?: number): LegendButton | undefined =>
    k !== undefined ? buttons?.[k] : target === 'label' && legendButtons?.label !== undefined ? buttons?.find(b => b.key === legendButtons.label) : undefined,
  [buttons, legendButtons?.label])
  /** An item's trace or shape, as `onLegendItem` gets it */
  const itemOf = useCallback((i: number) => {
    const k = itemShape(i)
    return k === null
      ? { curveNumber: i, legendgroup: all[i]?.legendgroup }
      : { curveNumber: -1, shape: k, legendgroup: layoutIn.shapes?.[k]?.legendgroup }
  }, [all, layoutIn.shapes])
  /** An item and its state now, as `legendTip` and the buttons' functions get it */
  const itemInfo = useCallback((i: number): LegendTipItem | null => {
    const n = nameOf(i)
    return n ? { trace: n, ...itemOf(i), hidden: hidden.has(n), pinned: n === soloTrace && itemShape(i) === null } : null
  }, [nameOf, itemOf, hidden, soloTrace])
  /** A part's tip, from its item's state now (a button's, else `legendTip`'s, else the layout's) */
  const tipOf = useCallback((i: number, target: LegendTarget, k?: number): string | null => {
    const item = itemInfo(i)
    if (!item) return null
    const b = buttonOf(target, k)
    if (b) return b.tip?.(item) ?? null
    return partTip(legendTip, itemTargets, target, item)
  }, [itemInfo, buttonOf, legendTip, itemTargets])
  // the hovered part, whose tip shows (its text asked for each render, so a click that changes the item changes it)
  const [tip, setTip] = useState<{ i: number, target: LegendTarget, k?: number, anchor: TipAnchor } | null>(null)
  const tipText = tip && tipOf(tip.i, tip.target, tip.k)
  const legendOpts = useMemo(() => {
    /** Where a part's tip goes (on a screen that hovers) */
    const showTip = (i: number, target: LegendTarget, k?: number) => {
      const item = canHover() ? ref.current?.querySelector(`.pltly-legend-item[data-trace="${i}"]`) : null
      if (!item) return
      const part = item.querySelector(k === undefined ? `.pltly-legend-${target}-hit` : `.pltly-legend-button-hit[data-k="${k}"]`) ?? item
      const box = part.getBoundingClientRect()
      // (`placement: 'x'`: over the whole strip, so it covers none of the items in the tiers above)
      const top = sceneRef.current?.legend?.strip ? ref.current?.querySelector('.pltly-legend-bg')?.getBoundingClientRect().top : undefined
      setTip({ i, target, k, anchor: tipAnchor(top === undefined ? box : { left: box.left, right: box.right, top, bottom: box.bottom }, item.querySelector('text')) })
    }
    /** `onLegendItem`: whether the built-in action goes ahead */
    const report = (i: number, target: LegendTarget, kind: LegendItemEvent['kind'], k?: number) => {
      const n = nameOf(i)
      const b = buttonOf(target, k)
      return !n || !onLegendItem || onLegendItem({ trace: n, ...itemOf(i), target, kind, ...b && { button: b.key } }) !== false
    }
    /** Hover's highlight, as the target asks: its trace, or its group (not a hidden trace's, nor a shape's) */
    const highlight = (i: number, target: LegendTarget) => {
      const n = nameOf(i)
      const how = itemTargets[target].hover
      if (!n || !how || !hoverEnabled || hidden.has(n) || itemShape(i) !== null) return
      over(n)
      const group = all[i]?.legendgroup
      setHoverGroup(how === 'group' && group ? group : null)
    }
    const handlers: LegendItemHandlers = {
      onMouseOver: hoverEnabled || onLegendItem || tips ? (i, target, k) => {
        if (i === SHOW_ALL_TRACE) return
        if (tips) showTip(i, target, k)
        if (report(i, target, 'hover', k)) highlight(i, target)
      } : undefined,
      onMouseOut: hoverEnabled || onLegendItem || tips ? (i, target, k) => {
        if (i === SHOW_ALL_TRACE) return
        setTip(null)
        report(i, target, 'unhover', k)
        if (hoverEnabled) { out(); setHoverGroup(null) }
      } : undefined,
      // (an item clicked is hovered: in the click's render, not after it, when React has yet to render its mouseover)
      onClick: clickEnabled || toggles || onLegendItem || buttons ? (i, target, k) => {
        if (i === SHOW_ALL_TRACE) {
          const names = legendNames(dataIn, layoutIn.shapes)
          const hide = names.some(n => !hidden.has(n))
          setHidden(hide ? new Set(names) : NO_NAMES)
          // (a hidden trace isn't pinned)
          if (hide && soloTrace !== null) { resetSolo(); onResetSolo?.() }
          return
        }
        const n = nameOf(i)
        if (!n) return
        // (a button: its own action, then its built-in one, unless `onLegendItem` says no)
        const b = buttonOf(target, k)
        const go = report(i, target, 'click', k)
        if (b?.onClick) b.onClick(itemInfo(i)!)
        if (!go) return
        const action = b ? b.click ?? false : itemTargets[target].click
        if (action === 'toggle') {
          const next = toggleHidden(hidden, n)
          setHidden(next)
          if (next.has(n)) {
            // a hidden trace is neither hovered nor pinned
            if (hoverEnabled) { out(); setHoverGroup(null) }
            if (soloTrace === n) { resetSolo(); onResetSolo?.() }
          }
        } else if (action === 'pin' && pinEnabled && itemShape(i) === null) {
          // (pinning a hidden trace shows it)
          if (hidden.has(n) && soloTrace !== n) setHidden(toggleHidden(hidden, n))
          else highlight(i, target)
          onLegendClick({ data: all as LegendClickEvent['data'], curveNumber: i })
        }
      } : undefined,
      onDoubleClick: doubleClickEnabled ? () => { onResetSolo?.(); if (clickEnabled) onLegendDoubleClick() } : undefined,
    }
    return {
      handlers,
      split: splitTargets(itemTargets) || !!onLegendItem || !!legendTip,
      // (what `onClick` does with it, built in, or a button's; an app acting on a part in `onLegendItem` can style it by
      // its class)
      clickable: (i: number, target: LegendTarget, k?: number) => {
        if (i === SHOW_ALL_TRACE || buttonOf(target, k)) return true
        const action = itemTargets[target].click
        return action === 'toggle' || (action === 'pin' && pinEnabled && itemShape(i) === null)
      },
      hollow: (i: number) => { const n = nameOf(i); return !!n && hidden.has(n) },
      fontWeight: (i: number) => boldEnabled && boldWeight !== 'normal' && soloTrace !== null && nameOf(i) === soloTrace ? boldWeight : undefined,
      pinned: (i: number) => soloTrace !== null && nameOf(i) === soloTrace,
      // pinned, when a part pins (a shape's item never does); else shown, when a part toggles
      aria: (i: number) => {
        const n = nameOf(i)
        if (!n) return {}
        if (clickEnabled && itemShape(i) === null) return { pressed: n === soloTrace, hidden: hidden.has(n) }
        return toggles ? { pressed: !hidden.has(n) } : {}
      },
      // the tips, for the keyboard: the label's (Enter), and the swatch's (Shift+Enter)
      description: tips ? (i: number) => {
        const [label, swatch] = [tipOf(i, 'label'), tipOf(i, 'swatch')]
        return [label, swatch && swatch !== label && `Shift+Enter: ${swatch}`].filter(Boolean).join('. ') || undefined
      } : undefined,
      pinBox: legendPinStyle === 'box',
      ...buttons && {
        buttons: {
          key: (k: number) => buttons[k].key,
          icon: (_: number, k: number, state: Parameters<LegendButton['icon']>[0]) => buttons[k].icon(state),
          // a built-in click's state (shown; pinned), else the app's
          pressed: (i: number, k: number) => {
            const item = itemInfo(i)
            const b = buttons[k]
            if (!item) return false
            return b.click === 'toggle' ? !item.hidden : b.click === 'pin' ? item.pinned : !!b.pressed?.(item)
          },
          label: (i: number, k: number) => `${nameOf(i) ?? ''}: ${buttons[k].label}`,
          description: (i: number, k: number) => tipOf(i, 'swatch', k) ?? undefined,
        },
      },
      ...legendItem && {
        renderItem: legendItem.render,
        itemState: (i: number): LegendItemState => {
          const name = nameOf(i)
          return {
            hovered: !!name && name === hoverTrace,
            pinned: !!name && name === soloTrace,
            active: !!name && name === activeTrace,
            dimmed: fadeEnabled && activity[i] === 'inactive',
          }
        },
      },
    }
  }, [hoverEnabled, clickEnabled, toggles, tips, tipOf, itemOf, itemInfo, buttons, buttonOf, legendTip, pinEnabled, doubleClickEnabled, boldEnabled, boldWeight, legendPinStyle, soloTrace, nameOf, over, out, onLegendClick, onLegendDoubleClick, onResetSolo, resetSolo, all, legendItem, hoverTrace, activeTrace, fadeEnabled, activity, itemTargets, onLegendItem, hidden, setHidden, dataIn, layoutIn.shapes])

  // the loupe: the marks' group (a `<use>`) over each heatmap's cells, painted magnified on a canvas of its own
  const heatmapDrawing = moduleOf(modules, 'heatmap')
  const loupeOpts = useMemo((): LoupeOptions | null => {
    if (!loupeOn) return null
    const own = loupeIn === true ? {} : loupeIn
    const Cells = heatmapDrawing?.HeatmapLoupe
    const heatmaps = scene && Cells ? scene.heatmaps.map(mark => ({ mark, clip: clipRectOf(scene, `${mark.xaxis}${mark.yaxis}`) })) : []
    return { marksId, ...own, ...Cells && heatmaps.length > 0 && { cells: (at: { x: number, y: number }, k: { x: number, y: number }, size: number) => <Cells heatmaps={heatmaps} at={at} k={k} size={size} /> } }
  }, [loupeOn, loupeIn, marksId, scene, heatmapDrawing])

  return (
    <div ref={ref} className={className ? `${SVG_PLOT_CLASS} ${className}` : SVG_PLOT_CLASS} style={{ width: fixedW ?? '100%', ...style }}>
      {scene && (
        <SceneSvg
          scene={scene}
          legend={legendOpts}
          fadedAxis={fadedAxis}
          glCanvas={moduleOf(modules, 'scattergl')?.GlCanvas}
          colorbar={colorbarOpts}
          heatmap={heatmapDrawing}
          marksId={loupeOn ? marksId : undefined}
          annotations={{ inputs: layout.annotations, handlers: { onClickAnnotation, onHoverAnnotation, onUnhoverAnnotation } }}
          overlay={<>
            {zoom && <ZoomLayer scene={scene} zoom={zoom} />}
            <HoverLayer scene={scene} data={all} measureText={measureText} onHover={onHover} onUnhover={onUnhover} onClick={layout.clickmode === 'none' ? undefined : onClick} disableDismiss={disableHoverDismiss} unifiedHoverY={unifiedHoverY} paused={dragging} scrub={touch === 'scrub' ? scrub ?? 'sideways' : undefined} longPress={longPress} loupe={loupeOpts} pinnedCell={pinnedCell} onPinnedCellChange={onPinnedCellChange} onCellsChange={onCellsChange} pinnedPoints={pinnedPoints} pinCells={layout.clickmode !== 'none'} picks={picks} onPicksChange={onPicksChange} onBandHover={onBandHover} />
          </>}
        />
      )}
      {tip && tipText && <LegendTip text={tipText} anchor={tip.anchor} />}
    </div>
  )
}

/** The axis `fadeInactiveAxis` dims (the plotly backend's value). */
const FADED_AXIS_OPACITY = 0.2

function AxisLayer({ axis, opacity }: { axis: AxisScene, opacity?: number }) {
  const { tickMarks, minorTickMarks, line, title } = axis
  return (
    <g className={`pltly-${axis.id}axis`} data-range={axis.range.join(',')}>
      {line && <SegmentLine s={line.segment} stroke={line.color} width={line.width} />}
      <g className="pltly-axis-labels" opacity={opacity}>
        {minorTickMarks && minorTickMarks.segments.map((s, i) => <SegmentLine key={`m${i}`} s={s} stroke={minorTickMarks.color} width={minorTickMarks.width} />)}
        {tickMarks && tickMarks.segments.map((s, i) => <SegmentLine key={i} s={s} stroke={tickMarks.color} width={tickMarks.width} />)}
        {axis.font && axis.ticks.map((t, i) => t.label && <Label key={i} label={t.label} font={axis.font!} />)}
        {title && (
          <text
            className="pltly-axis-title"
            x={title.x}
            y={title.y}
            textAnchor="middle"
            fontSize={title.font.size}
            fill={title.font.color}
            fontFamily={title.font.family}
            transform={title.rotate ? `rotate(${title.rotate},${title.x},${title.y})` : undefined}
          >
            <TextLines lines={title.lines} x={title.x} y={title.y} />
          </text>
        )}
      </g>
    </g>
  )
}

function BarLabel({ t }: { t: BarText }) {
  const { font, lines, x, y, scale, angle, cx, cy } = t
  const transform = [
    `translate(${x},${y})`,
    ...(scale === 1 ? [] : [`scale(${scale})`]),
    ...(angle ? [`rotate(${angle},${cx},${cy})`] : []),
  ].join(' ')
  return (
    <text className={`pltly-bartext pltly-bartext-${t.position}`} textAnchor="middle" fontSize={font.size} fill={font.color} stroke="none" fontFamily={font.family} transform={transform} style={{ whiteSpace: 'pre', textShadow: font.shadow }}>
      <TextLines lines={lines} x={0} y={0} />
    </text>
  )
}

/** `layout.title`: plotly's `<text dy>`; multi-line titles as `<tspan>`s (their `dy` wins on line 1). */
function MainTitle({ title }: { title: MainTitleScene }) {
  const { x, y, dy, anchor, font, lines } = title
  return (
    <text className="pltly-title" x={x} y={y} dy={`${dy}em`} textAnchor={anchor} fontSize={font.size} fill={font.color} fontFamily={font.family} style={{ whiteSpace: 'pre' }}>
      <TextLines lines={lines} x={x} y={y} />
    </text>
  )
}

/** plotly's clip rects: a plot area (what an x and a y axis span), or the paper's width / height along one axis. */
function clipRectOf(scene: Scene, c: ClipAxes): { x: number, y: number, width: number, height: number } {
  const { plot } = scene
  const [, xid, yid] = c.match(/^(x2?)?(y2?)?$/)!
  const { x, width } = scene.subplots.find(s => s.xaxis === xid) ?? (xid ? plot : { x: 0, width: scene.width })
  const { y, height } = scene.subplots.find(s => (s.yaxes as string[]).includes(yid)) ?? (yid ? plot : { y: 0, height: scene.height })
  return { x, y, width, height }
}

/**
 * Renders a precomputed `Scene` (exported for callers that run `layoutScene` themselves). `overlay`
 * draws on top (`<SvgPlot>`'s hover layer, which keeps its own pointer state so moves don't re-render
 * the marks). `standalone` makes it an SVG document of its own, for a file or a rasterizer (see `sceneToSvg`),
 * or to put inside another `<svg>`.
 */
export const SceneSvg = memo(function SceneSvg({ scene, legend: legendOpts, fadedAxis, annotations: annotationOpts, overlay, standalone, glCanvas: GlCanvas, colorbar, heatmap, marksId }: { scene: Scene, legend?: LegendRenderOpts, fadedAxis?: AxisId | null, annotations?: Omit<AnnotationLayerProps, 'annotations'>, overlay?: ReactNode, standalone?: boolean, glCanvas?: ScatterglModule['GlCanvas'], colorbar?: ColorbarRenderOpts, heatmap?: HeatmapDrawing, /** The marks' group's id (the loupe draws it) */ marksId?: string }) {
  // (a scene has heatmaps and colorbars only when laid out with the module, whose drawing it needs too)
  if (!heatmap && (scene.heatmaps.length > 0 || scene.colorbars.length > 0)) throw new UnsupportedFeatureError('heatmap', needsModule('heatmap'))
  const clipId = `pltly-clip-${useId().replace(/:/g, '')}`
  // a colorbar highlight: its heatmap's fade, and its bar's mark
  const active = colorbar?.active
  const highlight = useMemo(
    () => heatmap && active ? heatmap.activeHighlight(scene, active, colorbar) : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [heatmap, active, scene, colorbar?.fadeOpacity, colorbar?.label],
  )
  const axes = [scene.xaxis, ...(scene.xaxis2 ? [scene.xaxis2] : []), scene.yaxis, ...(scene.yaxis2 ? [scene.yaxis2] : [])]
  const axisOpacity = (axis: AxisScene) => axis.id === fadedAxis ? FADED_AXIS_OPACITY : undefined
  const clipRect = (c: ClipAxes) => clipRectOf(scene, c)
  const usedClips = new Set<ClipAxes>()
  const clipOf = (c: ClipAxes | null) => {
    if (c === null) return undefined
    usedClips.add(c)
    return `url(#${clipId}-${c})`
  }
  const patternKey = (p: PatternScene) => JSON.stringify(p)
  const patterns = new Map(scene.bars.flatMap(b => b.rects).flatMap(r => r.pattern ? [[patternKey(r.pattern), r.pattern]] : []))
  const patternIds = new Map([...patterns.keys()].map((key, i) => [key, `${clipId}-pattern${i}`]))
  const barTextAbove = scene.barTextAbove === true
  const barNode = (bar: BarMark) => {
    const clip = clipOf(`${bar.xaxis}${bar.yaxis}`)
    // unclipped labels: clip the bars one by one instead of the trace
    const rectClip = bar.clipTexts ? undefined : clip
    // (`bartextlayer: 'above'`: the labels draw later, in `barTexts`)
    const texts = new Map(barTextAbove ? [] : bar.texts.map(t => [t.i, t]))
    const drawn = new Set(bar.rects.map(r => r.i))
    const children = bar.rects.map(r => ({ i: r.i, nodes: [
      <rect key={r.i} x={r.x} y={r.y} width={r.width} height={r.height} fill={r.pattern ? `url(#${patternIds.get(patternKey(r.pattern))})` : r.fill} opacity={r.opacity === 1 ? undefined : r.opacity} clipPath={rectClip} />,
      texts.has(r.i) && <BarLabel key={`t${r.i}`} t={texts.get(r.i)!} />,
    ] }))
    for (const t of texts.values()) if (!drawn.has(t.i)) children.push({ i: t.i, nodes: [<BarLabel key={`t${t.i}`} t={t} />] })
    return (
      <g key={`b${bar.trace}`} className="pltly-bars" data-trace={bar.trace} opacity={bar.opacity === 1 ? undefined : bar.opacity} stroke={bar.line.width ? bar.line.color : undefined} strokeWidth={bar.line.width || undefined} shapeRendering={bar.crisp ? 'crispEdges' : undefined} clipPath={bar.clipTexts ? clip : undefined}>
        {children.sort((a, b) => a.i - b.i).flatMap(c => c.nodes)}
      </g>
    )
  }
  const scatterNode = (sc: ScatterMark) => {
    const { fills, line, markers, texts } = sc
    const clip = clipOf(`${sc.xaxis}${sc.yaxis}`)
    // `cliponaxis: false`: only the fills and line are clipped
    const lineClip = sc.clip ? undefined : clip
    // `scattergl` (as SVG): the trace's opacity on the line and on each marker, as plotly's WebGL draws them
    const glOpacity = sc.gl && sc.opacity !== 1 ? sc.opacity : undefined
    return (
      <g key={`s${sc.trace}`} className="pltly-scatter" data-trace={sc.trace} opacity={sc.opacity === 1 || sc.gl ? undefined : sc.opacity} clipPath={sc.clip ? clip : undefined}>
        {fills.map(f => <path key={`f${f.trace}`} className="pltly-fill" data-trace={f.trace} d={f.d} fill={f.color} stroke="none" clipPath={lineClip} />)}
        {line && (line.runs ?? [line]).flatMap((run, k) => run.segments.map((seg, i) => (
          <polyline
            key={`${k}-${i}`}
            points={seg.map(([x, y]) => `${x},${y}`).join(' ')}
            fill="none"
            stroke={run.color}
            strokeWidth={run.width}
            strokeDasharray={run.dasharray || undefined}
            strokeLinejoin="round"
            opacity={glOpacity}
            clipPath={lineClip}
          />
        )))}
        {markers && markers.points.map(p => (
          <MarkerShape
            key={p.i}
            className="pltly-marker"
            symbol={markers.symbol}
            x={p.x}
            y={p.y}
            r={p.r ?? markers.r}
            fill={p.color ?? markers.color}
            opacity={markers.opacity * (glOpacity ?? 1)}
            stroke={markers.line.color}
            strokeWidth={markers.line.width}
          />
        ))}
        {texts.map(t => <TextAt key={`t${t.i}`} t={t} className="pltly-scattertext" />)}
      </g>
    )
  }
  const heatmapNode = (h: HeatmapMark) => heatmap && <heatmap.HeatmapNode key={`h${h.trace}`} mark={h} area={clipRect(`${h.xaxis}${h.yaxis}`)} clip={clipOf(`${h.xaxis}${h.yaxis}`)} standalone={standalone} fade={h.trace === highlight?.trace ? highlight.fade : undefined} />
  const marks = marksInOrder(scene).filter(m => !(m.kind === 'scatter' && m.gl)).map(m => m.kind === 'bar' ? barNode(m) : m.kind === 'heatmap' ? heatmapNode(m) : scatterNode(m))
  // `bartextlayer: 'above'`: each bar trace's labels, faded and clipped as its bars
  const barTexts = barTextAbove && (
    <g className="pltly-bartexts-above">
      {scene.bars.filter(b => b.texts.length).map(bar => (
        <g key={bar.trace} className="pltly-bartexts" data-trace={bar.trace} opacity={bar.opacity === 1 ? undefined : bar.opacity} clipPath={bar.clipTexts ? clipOf(`${bar.xaxis}${bar.yaxis}`) : undefined}>
          {bar.texts.map(t => <BarLabel key={t.i} t={t} />)}
        </g>
      ))}
    </g>
  )
  // (in a document of its own, as SVG)
  const glMarks = standalone && scene.scatters.some(s => s.gl) && <g className="pltly-gl">{scene.scatters.filter(s => s.gl).map(scatterNode)}</g>
  // (a scene has `gl` traces only when `modules` has `scattergl`, whose canvas `<SvgPlot>` passes)
  const glTraces = useMemo(() => scene.scatters.filter(s => s.gl).map(mark => ({ mark, clip: clipRectOf(scene, `${mark.xaxis}${mark.yaxis}`) })), [scene])
  const gridLayer = (axis: AxisScene, grid: GridScene | null, className: string) => grid && (
    <g key={axis.id} className={className} opacity={axisOpacity(axis)}>
      {grid.segments.map((s, i) => <SegmentLine key={i} s={s} stroke={grid.color} width={grid.width} dasharray={grid.dasharray} />)}
    </g>
  )
  const zeroLayer = (axis: AxisScene) => axis.zeroline && axis.zeroline.segments.map((s, i) => (
    <SegmentLine key={`${axis.id}${i}`} s={s} stroke={axis.zeroline!.color} width={axis.zeroline!.width} />
  ))
  const { images } = scene
  const imageLayer = (list: ImageScene[], name: string) => list.length > 0 && (
    <g className={`pltly-images-${name}`} pointerEvents="none">
      {list.map(img => (
        <image
          key={img.i}
          href={img.href}
          x={img.x}
          y={img.y}
          width={img.width}
          height={img.height}
          preserveAspectRatio={img.preserveAspectRatio}
          opacity={img.opacity === 1 ? undefined : img.opacity}
          clipPath={clipOf(img.clip)}
        />
      ))}
    </g>
  )
  const groupMeans = scene.groupMeans && scene.groupMeans.lines.length > 0 && (
    <g className="pltly-groupmeans" pointerEvents="none">
      {scene.groupMeans.lines.map(s => <path key={s.i} d={s.d} fill="none" stroke={s.stroke} strokeWidth={s.strokeWidth} strokeDasharray={s.dasharray || undefined} opacity={s.opacity === 1 ? undefined : s.opacity} clipPath={clipOf(s.clip)} />)}
    </g>
  )
  const shapeLayer = (layer: 'below' | 'above') => scene.shapes[layer].length > 0 && (
    <g className={`pltly-shapes-${layer}`} pointerEvents="none">
      {scene.shapes[layer].map(s => (
        <path
          key={s.i}
          data-index={s.i}
          d={s.d}
          fill={s.fill}
          stroke={s.stroke}
          strokeWidth={s.strokeWidth}
          strokeDasharray={s.dasharray || undefined}
          opacity={s.opacity === 1 ? undefined : s.opacity}
          clipPath={clipOf(s.clip)}
        />
      ))}
    </g>
  )
  // (before the `<defs>`: they note the clips they use)
  const layers = {
    imagesBelowPaper: imageLayer(images.belowPaper, 'below-paper'),
    shapesBelow: shapeLayer('below'),
    imagesBelowAxes: imageLayer(images.belowAxes, 'below'),
    imagesAbove: imageLayer(images.above, 'above'),
    shapesAbove: shapeLayer('above'),
    groupMeans,
  }
  return (
    <svg
      xmlns={standalone ? 'http://www.w3.org/2000/svg' : undefined}
      className="pltly-svg"
      width={scene.width}
      height={scene.height}
      viewBox={`0 0 ${scene.width} ${scene.height}`}
      fontFamily={scene.font.family}
      textRendering={TEXT_RENDERING}
      overflow={standalone ? 'visible' : undefined}
      style={standalone ? undefined : { display: 'block', overflow: 'visible' }}
    >
      <defs>
        {[...usedClips].map(c => {
          const r = clipRect(c)
          return <clipPath key={c} id={`${clipId}-${c}`}><rect x={r.x} y={r.y} width={r.width} height={r.height} /></clipPath>
        })}
        {[...patterns].map(([key, p]) => <PatternDef key={key} id={patternIds.get(key)!} pattern={p} />)}
      </defs>
      <rect className="pltly-paper" width={scene.width} height={scene.height} fill={scene.paperBg} />
      {scene.subplots.map(s => <rect key={s.id} className="pltly-plot-bg" data-subplot={s.id} x={s.x} y={s.y} width={s.width} height={s.height} fill={scene.plotBg} />)}
      {layers.imagesBelowPaper}
      {layers.shapesBelow}
      {layers.imagesBelowAxes}
      {axes.map(axis => gridLayer(axis, axis.minorGrid, `pltly-${axis.id}minorgrid`))}
      {axes.map(axis => gridLayer(axis, axis.grid, `pltly-${axis.id}grid`))}
      {axes.map(zeroLayer)}
      <g className="pltly-marks" id={marksId}>{marks}</g>
      {axes.map(axis => <AxisLayer key={axis.id} axis={axis} opacity={axisOpacity(axis)} />)}
      {layers.imagesAbove}
      {layers.shapesAbove}
      {layers.groupMeans}
      {barTexts}
      {scene.stackTotals && scene.stackTotals.length > 0 && (
        <g className="pltly-stacktotals" pointerEvents="none">
          {scene.stackTotals.map(t => <TextAt key={`${t.xaxis}${t.yaxis} ${t.k}`} t={t.text} className="pltly-stacktotal" />)}
        </g>
      )}
      {standalone ? glMarks : glTraces.length > 0 && GlCanvas && <GlCanvas traces={glTraces} width={scene.width} height={scene.height} />}
      {scene.title && <MainTitle title={scene.title} />}
      {scene.legend && <LegendLayer legend={scene.legend} opts={legendOpts} />}
      {heatmap && scene.colorbars.map(cb => (
        <heatmap.ColorbarLayer
          key={cb.trace}
          cb={cb}
          id={`${clipId}-cb${cb.trace}`}
          mark={highlight?.trace === cb.trace ? highlight.mark : null}
          focused={colorbar?.focused === cb.trace}
          props={colorbar?.props?.(cb)}
        />
      ))}
      {scene.annotations.length > 0 && <AnnotationLayer annotations={scene.annotations} {...annotationOpts} />}
      {overlay}
    </svg>
  )
})
