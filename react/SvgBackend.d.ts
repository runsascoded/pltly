import type { PlotBaseProps } from './plot-props.js';
import type { CellRef, CellsShown, PointRef } from '../interaction/cells.js';
import type { HeatmapBand, HeatmapPicks } from '../svg/picks.js';
import type { UseTraceHighlightReturn } from './useTraceHighlight.js';
import type { DoubleClick, ScrubDirection, TouchMode } from '../svg/pan.js';
import type { LoupeZoom } from '../svg/HoverLayer.js';
import { type SvgPlotProps } from '../svg/SvgPlot.js';
import { type Layout as SvgLayout, type Trace as SvgTrace } from '../svg/schema.js';
/** `<Plot>` props with no SVG-backend implementation yet (any value throws). */
export declare const SVG_UNSUPPORTED_PROPS: readonly ["brush", "onBrushChange", "onDoubleClick", "onLegendClick", "onLegendDoubleClick", "onInitialized", "onUpdate", "onAfterPlot"];
/** The `config` the SVG backend accepts: plotly's keys it ignores (no modebar, always responsive), `doubleClick`,
 *  `scrollZoom`, and `touch` (pltly's). */
export interface SvgConfig {
    /** On the plot area, after a pan or zoom: see `DoubleClick`. */
    doubleClick?: DoubleClick;
    /** Not plotly's: what touch does on the plot area (default `'scroll'`); see `<SvgPlot touch>`. With `'drag'`,
     *  `'scrub'` or `'pan'`, `<Plot>`'s mobile layout (`dragmode: false`, `fixedrange` axes on touch-primary devices) is left
     *  out: the app has opted into touch gestures, and that layout exists to keep touch scrolling. */
    touch?: TouchMode;
    /** Not plotly's: with `touch: 'scrub'`, which one-finger drags on a plot area move the hover (default
     *  `'sideways'`; `'any'`: the page scrolls only from outside the plot areas); see `<SvgPlot scrub>` */
    scrub?: ScrubDirection;
    /** @deprecated `touch: 'drag'` (`true`) or `'scroll'`. */
    touchDrag?: boolean;
    /** Not plotly's: with `touch: 'pan'` or `'scrub'`, what's under a long press's finger, magnified, above it (`zoom`: both
     *  axes', or `{ x, y }`); see `<SvgPlot loupe>` */
    loupe?: boolean | {
        size?: number;
        zoom?: LoupeZoom;
    };
    displayModeBar?: boolean | 'hover';
    displaylogo?: boolean;
    responsive?: boolean;
    showTips?: boolean;
    doubleClickDelay?: number;
    deferAutoMargin?: boolean;
    /** The wheel zooms the hovered panel's axes without `fixedrange`, about the pointer (see `<SvgPlot scrollZoom>`).
     *  Default `false`. */
    scrollZoom?: boolean;
}
/** `<SvgBackend>`'s props: `<Plot>`'s, with the SVG schema's `data` / `layout` (`pltly/svg`'s `Trace` / `Layout`) in
 *  place of plotly's, and without the props in `SVG_UNSUPPORTED_PROPS`. */
export interface SvgBackendProps extends PlotBaseProps {
    data: SvgTrace[];
    layout?: SvgLayout;
    /** A heatmap's cells the chart shows changed: the hovered one (a mouse's, the keyboard's, a scrub's; not a tap's) and
     *  the pinned one, each `null` with none; docked (`hover: 'dock'`, or `'auto'` on a phone), as the dock's readout
     *  shows them (`readout.cells`), else the plot's own (`<SvgPlot onCellsChange>`). Not called at first, with neither. */
    onCellsChange?: (cells: CellsShown) => void;
    /** The pinned heatmap cell, when the app keeps it (`null`: none), docked or not: the chart shows it (the dock's
     *  readout, the plot's outline), and a tap or click that pins or unpins (×, Escape, a tap elsewhere) asks for one
     *  (`onPinnedCellChange`), shown once the app passes it back. So an app can keep the same pin through a change of
     *  what its cells are, moving it to where that is now. Without it, the chart keeps its own, and
     *  `onPinnedCellChange` follows it. */
    pinnedCell?: CellRef | null;
    onPinnedCellChange?: (cell: CellRef | null) => void;
    /** Docked, in a figure with a heatmap, the same for the pinned points (another trace's: a line's), which a tap pins
     *  in place of a cell, and a scrub moves. Undocked, marks on them (`<SvgPlot pinnedPoints>`). */
    pinnedPoints?: readonly PointRef[] | null;
    onPinnedPointsChange?: (points: readonly PointRef[] | null) => void;
    /** A heatmap's picked rows and columns (one with `hovercross`, in its styles), when the app keeps them (`null`:
     *  none), docked or not: a row from its band of the y axis's labels, a column from a panel under the heatmap on its x
     *  axis (a line's); a click (Cmd / Ctrl: one more, Shift: a run), a mouse's drag (a run), a finger's tap on a row's
     *  band, or long press, then drag. Each pick or release (Escape, a tap off the chart, the dock's ×) asks for them
     *  (`onPicksChange`). Without them, the chart keeps its own, and `onPicksChange` follows them. See `<SvgPlot picks>`. */
    picks?: HeatmapPicks | null;
    onPicksChange?: (picks: HeatmapPicks | null) => void;
    /** A heatmap's row or column hovered on its own changed (`null`: none): a row's band of the y axis's labels (a
     *  mouse's), or the column at a hovered point of a panel under it (a line's) */
    onBandHover?: (band: HeatmapBand | null) => void;
    config?: SvgConfig;
    /** Only `0` (or `'auto'`, the same here): the SVG backend doesn't pre-reserve bold legend text's width. */
    legendLetterSpacing?: 0 | 'auto';
    /** Secondary traces that follow the active legend item (e.g. rolling averages, trendlines): called with the
     *  active trace (or null) and the data; the returned traces are drawn after the faded ones. */
    linkedTraces?: SvgPlotProps['linkedTraces'];
    /** Custom legend items (`size` + `render`), in place of plotly's symbol and text; see `<SvgPlot legendItem>`. */
    legendItem?: SvgPlotProps['legendItem'];
    /** Buttons on each legend item, in place of its swatch; see `<SvgPlot legendButtons>`. */
    legendButtons?: SvgPlotProps['legendButtons'];
    /** Called after a pan, with plotly's `plotly_relayout` update (`'xaxis.range[0]'`, …). */
    onRelayout?: SvgPlotProps['onRelayout'];
    /** A custom legend's state (`useTraceHighlight`), as on `<Plot>`: the plot's own legend no longer hovers, pins or
     *  solos, the traces take `highlight.fadeTraces`' styles, and `fadeInactiveAxis` and `linkedTraces` follow
     *  `highlight.activeTrace`. */
    highlight?: UseTraceHighlightReturn;
    /** What the figure needs beyond scatter and bar traces: `histogram`, `heatmap`, `scattergl`, `scaleanchor`, `images`,
     *  and `pan` for gestures that move the plot (drag, wheel, pinch), from `pltly/svg/modules`, so apps that don't use
     *  them don't bundle them. A figure that needs one it wasn't given throws `UnsupportedFeatureError` naming it
     *  (plotly's default `dragmode` asks for nothing: without `pan`, a drag just doesn't zoom, which a development build
     *  notes in the console, once per page; `dragmode: false` drops it), on every device (the
     *  mobile layout doesn't hide a request for gestures without `pan`). Keep the array stable (module-level or
     *  memoized). */
    modules?: SvgPlotProps['modules'];
    /** How the pinned trace's legend item shows it's pinned, beyond the bold: `'box'` (default) or `'none'`; see
     *  `<SvgPlot legendPinStyle>`. */
    legendPinStyle?: SvgPlotProps['legendPinStyle'];
    /** A heatmap's colorbar highlight (`colorbar.highlight`): the value on its bar, the values it picks, and how many
     *  cells match; `null` when it ends. See `<SvgPlot onColorbarHover>`. */
    onColorbarHover?: SvgPlotProps['onColorbarHover'];
    /** The colorbar highlight marker's text for a value; see `<SvgPlot colorbarLabel>`. */
    colorbarLabel?: SvgPlotProps['colorbarLabel'];
}
/** What `checkSvgProps` reads: `SvgBackendProps`, or `<Plot>`'s props on their way to it. */
export type SvgCheckedProps = Partial<Record<(typeof SVG_UNSUPPORTED_PROPS)[number], unknown>> & {
    config?: object;
    legendLetterSpacing?: number | 'auto';
};
/** Throw `UnsupportedFeatureError` for props the SVG backend can't honor. */
export declare function checkSvgProps(props: SvgCheckedProps, provider?: {
    legendLetterSpacing?: number | 'auto';
}): void;
export declare function SvgBackend(props: SvgBackendProps): import("react/jsx-runtime").JSX.Element;
