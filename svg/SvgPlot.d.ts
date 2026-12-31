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
import { type CSSProperties, type ReactNode } from 'react';
import { type AxisId, type Layout, type Trace } from './schema.js';
import { type Scene } from './scene.js';
import type { ColorbarHoverEvent } from './colorbarHighlight.js';
import type { ColorbarRenderOpts } from './useColorbarHighlight.js';
import { type MeasureText } from './legend.js';
import { type StyleFn } from '../interaction/fade.js';
import { type LegendTipFn, type OnLegendItem } from '../interaction/legend-targets.js';
import type { CellRef, CellsShown, PointRef } from '../interaction/cells.js';
import { type HeatmapBand, type HeatmapPicks } from './picks.js';
import { type AnnotationHandlers, type AnnotationLayerProps } from './AnnotationLayer.js';
import { type HoverEvent, type LoupeZoom } from './HoverLayer.js';
import { type LegendItemRenderer, type LegendRenderOpts } from './LegendLayer.js';
import { type LegendButtons } from './legendButtons.js';
import type { HeatmapModule, ScatterglModule, SvgModule } from './modules.js';
import type { DoubleClick, ScrubDirection, TouchMode } from './pan.js';
import type { RelayoutUpdate } from './usePan.js';
import { type ErrorFallback } from './PlotErrorBoundary.js';
import { type XRange, type XRangeInput } from '../core/x-range.js';
/** Legend interaction props, with `<Plot>`'s semantics (see `PlotProps`). */
export interface SvgInteractionProps {
    /** Disable legend hover highlight. */
    disableLegendHover?: boolean;
    /** Disable click-to-pin/solo. */
    disableSoloTrace?: boolean;
    /** Disable outside-click/tap dismiss of the pin (`keepsPin`: the page's controls and `[data-pltly-keep-pin]` regions
     *  keep it; `[data-pltly-unpin]` opts controls out). */
    disableSoloDismiss?: boolean;
    /** `'fade'` (default): restyle inactive traces; `'hide'`: `visible: 'legendonly'` + y autorange. */
    soloMode?: 'fade' | 'hide';
    /** Trace names that take part in legend interaction (default: every named trace). */
    traceNames?: string[];
    /** Controlled pin; pair with `onSoloTraceChange`. */
    soloTrace?: string | null;
    onSoloTraceChange?: (name: string | null) => void;
    /** Another plot's active trace; fills in when there's no local hover/pin. */
    externalActiveTrace?: string | null;
    /** The local active trace (`pinned ?? hovered`) changed. */
    onActiveTraceChange?: (name: string | null) => void;
    onHoverTraceChange?: (name: string | null) => void;
    /** Pin reset by outside click / legend double-click. */
    onResetSolo?: () => void;
    /** Every legend item event: a click or hover, on its swatch or label (`layout.legend.swatch` / `label` set what
     *  each does). Return `false` to skip the built-in action. */
    onLegendItem?: OnLegendItem;
    /** Each legend part's tip, from its item and its state (e.g. "Mark %s" while hidden, "Hide %s" while shown): its
     *  text, or `null` for none. Over `layout.legend.swatch.tip` / `label.tip`; with it, every item has a hit region
     *  per part */
    legendTip?: LegendTipFn;
    /** pltly's: buttons on each legend item (but "Hide all"), in place of its swatch, e.g. an eye that shows or hides it
     *  and an app's own action on it. Each has its own hit region, tip, click and `aria-pressed`, and is a keyboard stop
     *  (arrows step through them); `onLegendItem`'s events name it (`button`). See `LegendButtons` */
    legendButtons?: LegendButtons;
    /** Controlled hidden traces (`legend.swatch.click: 'toggle'`, or `itemclick: 'toggle'`); pair with
     *  `onHiddenTracesChange` */
    hiddenTraces?: readonly string[];
    /** Traces toggled off or on in the legend: every hidden trace's name */
    onHiddenTracesChange?: (names: string[]) => void;
    /** Inactive-trace opacity when `inactiveStyle` is absent (default 0.3). */
    fadeOpacity?: number;
    /** Overrides for the active trace (nested plotly attrs, e.g. `{ line: { width: 5 } }`). */
    activeStyle?: StyleFn;
    /** Overrides for inactive traces while one is active (default `{ opacity: fadeOpacity ?? 0.3 }`). */
    inactiveStyle?: StyleFn;
    /** Font weight of the pinned trace's legend text (default 600; `'normal'` disables). */
    boldWeight?: number | 'bold' | 'normal';
    /** How the pinned trace's legend item shows it's pinned, beyond the bold (hover looks as it did): `'box'` (default)
     *  a box behind the item, tinted with the legend's text color (`.pltly-legend-pin`, restyled by CSS); `'none'`.
     *  The item's `<g>` has `pltly-legend-item--pinned` either way. Custom items (`legendItem`) draw their own, from
     *  their state's `pinned`. */
    legendPinStyle?: 'box' | 'none';
    /** With two y axes, fade the labels, title and gridlines of the one the active trace isn't on. */
    fadeInactiveAxis?: boolean;
    /** Traces that follow the active one (e.g. its average): called with it (or `null`) and `data`, and drawn
     *  after `data`. `soloMode: 'hide'` doesn't hide them; the fade treats them as any other trace. As on
     *  `<Plot>`, a new function alone doesn't re-run it: `data` or the active trace has to change. */
    linkedTraces?: (active: Trace | null, data: readonly Trace[]) => Trace[];
}
export interface SvgPlotProps extends SvgInteractionProps, AnnotationHandlers {
    data: readonly Trace[];
    layout?: Layout;
    width?: number;
    height?: number;
    /** Default `true`: unsupported attributes throw `UnsupportedFeatureError`. `false`: warn + ignore. */
    strict?: boolean;
    className?: string;
    style?: CSSProperties;
    /** Legend text measurement (default: canvas `measureText`). */
    measureText?: MeasureText;
    /** Custom legend items, in place of plotly's symbol and text: `size(entry)` declares each item's box, which the
     *  legend lays out (rows, columns, `rows: 'balanced'`, margins) as it would plotly's items, and `render(entry, state)`
     *  draws it. Hover, click / pin and drag stay pltly's. Keep it stable (e.g. module-level or memoized): a new one
     *  lays the plot out again. */
    legendItem?: LegendItemRenderer;
    /** What the figure needs beyond scatter and bar traces: `histogram`, `heatmap`, `scattergl`, `scaleanchor`, `images`
     *  (`pltly/svg/modules`), and `pan` for anything that moves the plot (drag, wheel, pinch, double-click reset; read
     *  when the plot mounts). Keep the array stable (module-level or memoized): a new one lays the plot out again. */
    modules?: readonly SvgModule[];
    /** Receives each laid-out `Scene` after it renders (debugging / tests). */
    onScene?: (scene: Scene) => void;
    /** plotly `plotly_hover`: the hovered points changed (`points[i].curveNumber/pointNumber/x/y/data/customdata`). */
    onHover?: (e: HoverEvent) => void;
    /** plotly `plotly_unhover`: the previously hovered points. */
    onUnhover?: (e: HoverEvent) => void;
    /** plotly `plotly_click`: a click/tap on the plot area that hits at least one point. */
    onClick?: (e: HoverEvent) => void;
    /** The pinned heatmap cell, when the app keeps it (`<SvgBackend>`'s hover dock does): drawn, and a click on a cell
     *  only emits `onClick`, unless `onPinnedCellChange` takes the pin. Without it, the plot keeps its own: a click or
     *  tap on a cell pins it (again unpins), as Enter does the keyboard's; Escape or a click elsewhere unpins.
     *  `clickmode: 'none'`: no pin */
    pinnedCell?: CellRef | null;
    /** The pin a click or tap on a cell (again: `null`), Enter, Escape or a click elsewhere asks for: with `pinnedCell`,
     *  for the app to keep (it shows what's passed back, so a pin it moves, say to the same day when the cells re-lay
     *  out, holds); without it, the plot's own, as it changes */
    onPinnedCellChange?: (cell: CellRef | null) => void;
    /** A heatmap's cells the plot shows changed: the hovered one (a mouse's, the keyboard's, a scrub's; not a tap's, whose
     *  cell is the click's) and the pinned one (its own, or `pinnedCell`), each `null` with none. Not called at first,
     *  with neither. */
    onCellsChange?: (cells: CellsShown) => void;
    /** The pinned points, when the app keeps them (`<SvgBackend>`'s hover dock does, in a figure with a heatmap): a
     *  mark on each (a dot in its trace's color, cased in the background's). Hovered points have one too, in a figure
     *  with heatmap cells or with this (fainter while anything's pinned) */
    pinnedPoints?: readonly PointRef[] | null;
    /** A heatmap's picked rows and columns (one with `hovercross`, in its styles), when the app keeps them (`null`: none):
     *  drawn, and each pick or release asks for them (`onPicksChange`). A row's picked from its band of the y axis's
     *  labels, a column from a panel under the heatmap on its x axis (a line's): a click (Cmd / Ctrl: one more, Shift: a
     *  run), a mouse's drag (a run: not a zoom there), a finger's tap on a row's band, or long press, then drag. Escape or
     *  a tap off the chart lets them go. Without them, the plot keeps its own, and `onPicksChange` follows them;
     *  `clickmode: 'none'`: no picking */
    picks?: HeatmapPicks | null;
    onPicksChange?: (picks: HeatmapPicks | null) => void;
    /** A heatmap's row or column hovered on its own changed (`null`: none): a row's band of the y axis's labels (a
     *  mouse's), or the column at a hovered point of a panel under it (a line's) */
    onBandHover?: (band: HeatmapBand | null) => void;
    /** A heatmap's colorbar highlight (`colorbar.highlight`): the value hovered on its bar (or dragged to, or stepped to
     *  with its arrow keys), the values it picks, and how many cells match; `null` when it ends. */
    onColorbarHover?: (e: ColorbarHoverEvent | null) => void;
    /** The highlight marker's text, for value `z` on trace `curveNumber`'s colorbar (default: the bar's tick format,
     *  with hover's extra digits), and the bar's `aria-valuetext`. */
    colorbarLabel?: (z: number, curveNumber: number) => string;
    /** Keep hover labels through outside taps/clicks and drags. */
    disableHoverDismiss?: boolean;
    /** With `hovermode: 'x unified'`: keep the hover box's top here, px from the figure's top. By default
     *  it moves up and down with the hovered points. */
    unifiedHoverY?: number;
    /** plotly `plotly_relayout`, after a pan (`layout.dragmode: 'pan'`) or a box zoom (`'zoom'`, plotly's default):
     *  `{ 'xaxis.range[0]': …, 'xaxis.range[1]': … }` per moved axis, date axes' as date strings. A double-click on the
     *  plot area is plotly's `'reset+autosize'`: after a pan or zoom, `{ 'xaxis.range': <the layout's> }`
     *  (`'xaxis.autorange': true` where it has none); else
     *  `{ 'xaxis.autorange': true }`. */
    onRelayout?: (update: RelayoutUpdate) => void;
    /** plotly's `config.doubleClick` (default `'reset+autosize'`); `false` keeps the ranges. See `DoubleClick`. */
    doubleClick?: DoubleClick;
    /** Controlled x range (`null`: autorange), over `layout.xaxis`'s `range` / `autorange`: a pan or zoom along x
     *  previews the move, then asks for the new range (`onXRangeChange`), and the axis shows `xRange` again. `Date`s,
     *  date strings or epoch ms on a date axis; numbers on others. See `<Plot xRange>`. */
    xRange?: XRangeInput | null;
    /** A pan, box zoom or double-click (which asks for `layout.xaxis.range`, or `null`, autorange) asks for an x range
     *  other than `xRange`: `Date`s on a date axis, numbers on others. See `<Plot onXRangeChange>`. */
    onXRangeChange?: (range: XRange | null) => void;
    /** Where a double-click takes a controlled x (`xRange`): its home, by default `layout.xaxis.range` (`homeXRange`);
     *  `null`: none (autorange). For a `layout` with `xRange` already in it (`<SvgBackend>`'s), the app's own. */
    xHome?: XRangeInput | null;
    /** What touch does on the plot area (default `'scroll'`: a swipe scrolls the page, a tap shows the hover there).
     *  `'drag'`: one finger pans or zooms, per `dragmode`, as the mouse does. `'scrub'`: one finger dragged sideways
     *  moves the hover (`onHover` fires; the hover stays when it lifts), a vertical swipe scrolls the page, two fingers
     *  pan and pinch x (unless `fixedrange`, whatever the `dragmode`), and a double tap is a double-click. `'pan'`: one
     *  finger dragged sideways pans x, a vertical swipe scrolls the page, two fingers zoom x about where they began, a
     *  tap shows the hover (pins a heatmap cell), and a long press (350ms), then a drag, moves the hover as `'scrub'`'s
     *  one finger does (`loupe` magnifies what's under it). See `TouchMode`. plotly's touch drags pan or zoom wherever
     *  `dragmode` allows. */
    touch?: TouchMode;
    /** With `touch: 'scrub'`: which one-finger drags on a plot area move the hover. `'sideways'` (default): those mostly
     *  sideways, and a vertical swipe scrolls the page. `'any'`: all of them, so the page scrolls only from outside the
     *  plot areas (the margins, tick labels, the legend, the page beside the plot). See `ScrubDirection`. */
    scrub?: ScrubDirection;
    /** With `touch: 'pan'` or `'scrub'`: while a long press (350ms) moves the hover, what's under the finger, magnified,
     *  in a circle above it (a heatmap's hovered cell outlined), as it would otherwise hide it. With `'scrub'`, a finger
     *  held still that long shows it, until it lifts; one that moves first scrubs without it. `true`: 96px across, at
     *  2.5×. `zoom: { x, y }` magnifies each axis its own, for cells thin across and tall (lines and dots stretch with
     *  them). Default off */
    loupe?: boolean | {
        size?: number;
        zoom?: LoupeZoom;
    };
    /** @deprecated `touch: 'drag'` (`true`) or `'scroll'`. */
    touchDrag?: boolean;
    /** plotly's `config.scrollZoom`: the wheel zooms the hovered panel's axes without `fixedrange`, about the pointer,
     *  whatever the `dragmode` (plotly's factor, `exp(deltaY / 200)` with `deltaY` clamped to ±20). Each step shows at
     *  once; `onRelayout` / `onXRangeChange` get the range 50ms after the last wheel event. Default `false`. Needs the
     *  `pan` module, as do drags (`layout.dragmode`), `touch: 'drag'`, `'pan'`, and `'scrub'`'s two fingers. */
    scrollZoom?: boolean;
    /** The plot failed to draw (e.g. `strict`'s `UnsupportedFeatureError`). Whether or not this is passed, the error
     *  doesn't throw: a box the plot's size (`data-pltly-error`) says so (`errorFallback`) until `data`, `layout`,
     *  `xRange`, `width`, `height`, `strict`, `measureText`, `legendItem` or `modules` changes, when it draws again, and React logs it
     *  (`console.error`, or a React 19 root's `onCaughtError`). This is called with each failure, but not one like the
     *  last until the plot draws. `false`: the error throws, as any component's (to the app's error boundary, or React
     *  unmounts the page). */
    onError?: ((error: Error) => void) | false;
    /** What a plot that failed to draw shows, centered in a box its size: content, or a function of the error.
     *  Default: a line saying the chart couldn't be drawn, and the error below it, in `layout.font`'s color; `null`:
     *  nothing. */
    errorFallback?: ErrorFallback;
}
/** What `<SceneSvg>` draws heatmaps and colorbars with: the `heatmap` module's */
export type HeatmapDrawing = Pick<HeatmapModule, 'HeatmapNode' | 'ColorbarLayer' | 'activeHighlight' | 'HeatmapLoupe'>;
export declare function SvgPlot(props: SvgPlotProps): import("react/jsx-runtime").JSX.Element;
/**
 * Renders a precomputed `Scene` (exported for callers that run `layoutScene` themselves). `overlay`
 * draws on top (`<SvgPlot>`'s hover layer, which keeps its own pointer state so moves don't re-render
 * the marks). `standalone` makes it an SVG document of its own, for a file or a rasterizer (see `sceneToSvg`),
 * or to put inside another `<svg>`.
 */
export declare const SceneSvg: import("react").NamedExoticComponent<{
    scene: Scene;
    legend?: LegendRenderOpts;
    fadedAxis?: AxisId | null;
    annotations?: Omit<AnnotationLayerProps, "annotations">;
    overlay?: ReactNode;
    standalone?: boolean;
    glCanvas?: ScatterglModule["GlCanvas"];
    colorbar?: ColorbarRenderOpts;
    heatmap?: HeatmapDrawing; /** The marks' group's id (the loupe draws it) */
    marksId?: string;
}>;
