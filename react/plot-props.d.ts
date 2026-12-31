/**
 * The props both backends take, with no plotly types: `<Plot>`'s `PlotProps` adds plotly's `data` / `layout` /
 * `config` and the plotly-only props, and `<SvgBackend>`'s `SvgBackendProps` the SVG schema's. So `pltly/react/svg`'s
 * types never import plotly.js (`pnpm check-dist` checks).
 */
import type { CSSProperties, ReactNode } from 'react';
import type { StyleFn } from '../interaction/fade.js';
import type { XRange, XRangeInput } from '../core/x-range.js';
import type { TableCell } from '../core/table-row.js';
import type { DataTableOptions } from './PlotDataTable.js';
import type { HoverDockOptions, HoverPlacement } from './HoverDock.js';
import type { LegendTipFn, OnLegendItem } from '../interaction/legend-targets.js';
/** What `customHover` (`useCustomHover`'s return) wires into the plot. */
export interface CustomHoverHandlers {
    /** Call from plotly_hover event handler */
    handleHover: (event: any) => void;
    /** Call from plotly_unhover event handler */
    handleUnhover: () => void;
    /** Call from plotly_click. On touch, drives tooltip state (tap-to-toggle).
     *  On desktop, this is a no-op. */
    handleClick: (event: any) => void;
    /** Dismiss the tooltip unconditionally */
    dismiss: () => void;
    /** Touch-aware mouseleave handler: no-op on touch devices (avoids
     *  clearing tap-toggled tooltips from synthetic mouseleave events) */
    handleMouseLeave: () => void;
}
export interface PlotBaseProps {
    /** SVG backend only: `false` downgrades unsupported `data`/`layout` attributes from throwing
     *  `UnsupportedFeatureError` to warnings. Default `true`. */
    strict?: boolean;
    /** The plot failed to draw; called with each failure, but not one like the last (same name and message) until the
     *  plot draws. SVG backend (e.g. `strict`'s `UnsupportedFeatureError`): whether or not this is passed, the error
     *  doesn't throw: a box the plot's size (`data-pltly-error`) says so (`errorFallback`) until `data`, `layout`,
     *  `config` or `strict` changes, when it draws again, and React logs it (`console.error`, or a React 19 root's
     *  `onCaughtError`). Plotly backend: loading plotly.js or `Plotly.react` rejected (react-plotly.js's `onError`);
     *  without this, pltly `console.error`s it. `false`: the error throws (SVG: to the app's error boundary, or React
     *  unmounts the page; plotly: an unhandled rejection). */
    onError?: ((error: Error) => void) | false;
    /** SVG backend: what a plot that failed to draw shows, centered in a box its size: content, or a function of the
     *  error. Default: a line saying the chart couldn't be drawn, and the error below it, in `layout.font`'s color;
     *  `null`: nothing. (plotly draws what it can, so there's no box.) */
    errorFallback?: ReactNode | ((error: Error) => ReactNode);
    style?: CSSProperties;
    /** Under the chart, a "Table" toggle and a "CSV" download of the numbers it plots (`figureTable`: a row per x value,
     *  a column per legend item, a "Total" over stacked bars), or of a `table` of its own. `true`: with defaults;
     *  `{ name }`: what the chart shows, which names the file. See `<PlotDataTable>`. */
    datatable?: boolean | DataTableOptions;
    /** Disable automatic mobile touch fixes (default: false) */
    disableMobileFix?: boolean;
    /** Disable automatic theme detection (default: false) */
    disableTheme?: boolean;
    /** Fit the x axis' ticks to its width (default: true): on a year axis (integer x values in 1800–2200) or a date
     *  axis of two months or more whose `tickvals`, `tickmode`, `dtick` and `nticks` the app hasn't set, as many labels
     *  as fit, unrotated ('05 '10 …, or Jan '24 Apr …), re-fit after a zoom or pan. Hover labels keep the full value
     *  (2014, Feb 2024): on date axes, a `hoverformat` as coarse as the data unless the app set one. See
     *  `useFittedTicks`. */
    fitTicks?: boolean;
    /** Disable legend hover highlight (default: false) */
    disableLegendHover?: boolean;
    /** Disable click-to-solo (default: false) */
    disableSoloTrace?: boolean;
    /** Disable hover dismiss on outside click (default: false) */
    disableHoverDismiss?: boolean;
    /** With `hovermode: 'x unified'`: keep the hover box's top here, px from the figure's top. By default
     *  it moves up and down with the hovered points. */
    unifiedHoverY?: number;
    /** Disable solo/pin dismiss on outside click (default: false). When false, a document-level click or tap that
     *  doesn't keep the pin resets the soloed trace, as hover dismiss does. The plot's legend items, data points and
     *  annotations keep it, as do the page's controls (`keepsPin`: buttons, links, form fields, ARIA widgets; those in a
     *  `[data-pltly-unpin]` region don't) and `[data-pltly-keep-pin]` regions. */
    disableSoloDismiss?: boolean;
    /** Controlled x range. When provided (incl. `null`: autorange), the x axis shows it, over `layout.xaxis`'s `range`
     *  and `autorange`. A pan or zoom along x previews the move, then asks for the new range (`onXRangeChange`), and the
     *  axis shows `xRange` again: what the app passes back, so a range it snaps, clamps or keeps holds, with no
     *  `uirevision` bumps. On a date axis: `Date`s, plotly's date strings or epoch ms, read as local time (as plotly
     *  reads them); on others, numbers (category positions on a category axis; on a log axis, log10 of the ends, as
     *  in plotly's `range`). The x axis' `uirevision` is pltly's. */
    xRange?: XRangeInput | null;
    /** A pan, box zoom or double-click asks for an x range other than `xRange`, once the drag ends: `Date`s on a date
     *  axis, numbers on others, or `null` to autorange. A double-click resets x as it would an axis that isn't
     *  controlled, to `layout.xaxis.range` (its home, under `xRange`) or, with none, autorange (`null`): plotly's
     *  `'reset+autosize'`, which autoranges when every axis it moves is home already (`config.doubleClick: 'reset'`
     *  always goes home; `false` turns it off). `onRelayout` still gets plotly's update. */
    onXRangeChange?: (range: XRange | null) => void;
    /** Trace names for legend interaction (auto-detected from data if omitted) */
    traceNames?: string[];
    /** Called on Plotly `plotly_hover` event (raw trace hover, not legend hover), whatever shows it (the hover dock, a
     *  `customHover`, the box) */
    onHover?: (event: any) => void;
    /** Called on Plotly `plotly_unhover` event */
    onUnhover?: (event: any) => void;
    /** Called on Plotly `plotly_click` event: a click or tap on the plot area that hits a point (the hover dock pins it) */
    onClick?: (event: any) => void;
    /** How to handle non-solo traces: 'fade' (opacity/color) or 'hide' (visible: false).
     *  Use 'hide' for stacked bar charts where fading doesn't remove the trace from the stack.
     *  Default: 'fade' */
    soloMode?: 'fade' | 'hide';
    /** Replace Plotly's native hover with custom React hover. When provided,
     *  suppresses native tooltips and wires plotly_hover/unhover to the hook's handlers. */
    customHover?: CustomHoverHandlers;
    /** Where the hover readout goes: the box over the chart (`'box'`, the default), a dock under it (`'dock'`: the
     *  numbers at the hovered or pinned x, at a fixed height; see `useHoverDock`), the same in a panel over the chart's
     *  top or bottom edge, away from the pointer (`'float'`), or the box with a mouse and the dock on a device without
     *  hover (`'auto'`). An app's `customHover` replaces them.
     *
     *  The box sits nearest the data, and hides some of it; the dock hides nothing, keeps its place while pinned (so a
     *  reader can compare it with other x's), and suits phones, where a box would sit under the thumb. `'float'` takes
     *  no room under the chart, and shows on a chart taller than the screen, where a dock under it would be out of view. */
    hover?: HoverPlacement;
    /** The dock's resting content, rows and style (`hover: 'dock'` / `'auto'`) */
    dock?: HoverDockOptions;
    /** Docked (`hover: 'dock'`, `'float'`, `'auto'` on a phone), in a chart without a heatmap: the pinned x (a horizontal
     *  bar chart's y), as the chart's table has it (`pointX`: a date as plotly's string, e.g. `'2024-03-01'`; a `Date`
     *  given here is read so), when the app keeps it. The dock shows it, and each pin, unpin or scrub asks for one
     *  (`onPinnedXChange`). `null`: none. Without it, the dock keeps its own pin, and `onPinnedXChange` follows it. (A
     *  heatmap's pins: `<SvgBackend pinnedCell pinnedPoints>`) */
    pinnedX?: TableCell | Date;
    onPinnedXChange?: (x: TableCell) => void;
    /** Enable drag-to-reorder legend items. Callback receives new trace name order. */
    onTraceReorder?: (newOrder: string[]) => void;
    /** Called when the active (highlighted) trace changes. null = no trace active. */
    onActiveTraceChange?: (name: string | null) => void;
    /** Called when the hovered legend trace changes (transient). null = not hovering. */
    onHoverTraceChange?: (name: string | null) => void;
    /** Controlled solo/pin. When provided (incl. `null`), pltly's internal solo
     *  state is ignored; the parent owns it. Pair with `onSoloTraceChange`.
     *  Useful for sharing a pin across multiple plots (bidirectional brushing). */
    soloTrace?: string | null;
    /** Fires when user interaction would change the solo value. In controlled
     *  mode, pass the new value back via `soloTrace` to complete the update. */
    onSoloTraceChange?: (name: string | null) => void;
    /** External active-trace signal (typically another plot's local active). Fills
     *  in the visual brush (fade + bold + linked traces) when there's no local
     *  hover/pin, enabling cross-plot hover brushing. `onActiveTraceChange` still
     *  fires only for local activity. */
    externalActiveTrace?: string | null;
    /** Called when solo/pin is reset (background click, double-click). For consumers
     *  with external solo state (custom legends). */
    onResetSolo?: () => void;
    /** Every legend item event: a click or hover, on its swatch or its label (`layout.legend.swatch` / `label` set
     *  what each does: pin, toggle, highlight the trace or its group). Return `false` to skip the built-in action. */
    onLegendItem?: OnLegendItem;
    /** Each legend part's tip, from its item and its state (e.g. "Mark %s" while hidden, "Hide %s" while shown): its
     *  text, or `null` for none. Over `layout.legend.swatch.tip` / `label.tip`; with it, every item has a hit region
     *  per part */
    legendTip?: LegendTipFn;
    /** Controlled hidden traces (toggled off in the legend: `legend.itemclick: 'toggle'`, or a target's
     *  `click: 'toggle'`); pair with `onHiddenTracesChange` */
    hiddenTraces?: readonly string[];
    /** Traces toggled off or on in the legend: every hidden trace's name */
    onHiddenTracesChange?: (names: string[]) => void;
    /** Opacity for faded (non-active) traces. 0–1. When set, overrides fadeColor's
     *  default HSL desaturation with a flat opacity. */
    fadeOpacity?: number;
    /** Font-weight for active legend items. Default: 600 (semi-bold).
     *  Overrides PlotlyProvider default. Set 'normal' to disable bolding. */
    boldWeight?: number | 'bold' | 'normal';
    /** Fade the non-associated Y-axis when a trace is highlighted on a dual-axis plot.
     *  When enabled, hovering/pinning a y2 trace fades y1 axis labels+gridlines, and vice versa.
     *  Default: false */
    fadeInactiveAxis?: boolean;
    /** Content rendered below the plot. Typically a `<LegendRow>` for custom legends
     *  with icons, buttons, or other toolbar content. */
    legendRow?: ReactNode;
    /** Called when a Plotly annotation with `captureevents: true` is clicked.
     *  Receives the annotation index and the annotation object. */
    onClickAnnotation?: (event: {
        index: number;
        annotation: any;
        fullAnnotation: any;
    }) => void;
    /** Called when a Plotly annotation with `captureevents: true` is hovered. */
    onHoverAnnotation?: (event: {
        index: number;
        annotation: any;
        fullAnnotation: any;
    }) => void;
    /** Called when a Plotly annotation with `captureevents: true` is unhovered. */
    onUnhoverAnnotation?: (event: {
        index: number;
        annotation: any;
        fullAnnotation: any;
    }) => void;
    /** Plotly attribute overrides applied to the active (hovered/pinned) trace.
     *  Receives the trace and its index; returns a Plotly attribute bag (nested
     *  objects ok — flattened to dot-paths internally) or null/undefined for no
     *  override. Applied via grouped scalar `Plotly.restyle` (no full re-plot).
     *  Reapplied in `afterplot` so a subsequent `Plotly.react` re-installs it. */
    activeStyle?: StyleFn;
    /** Plotly attribute overrides applied to inactive traces while *some* trace
     *  is active. When omitted but fade is enabled, defaults to `{ opacity:
     *  fadeOpacity ?? 1 }` (today's behavior). When `null`/undefined is returned
     *  for a trace, no override is applied. Same restyle/reapply semantics as
     *  `activeStyle`. Ignored under `soloMode: 'hide'`. */
    inactiveStyle?: StyleFn;
}
