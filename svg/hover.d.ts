/**
 * Hover hit-testing (pure): which points a pointer position hovers, per plotly's rules, plus the
 * spike points. `layoutScene` builds the `HoverModel` (`scene.hover`); `hoverPoints` runs per
 * pointer move without touching the rest of the scene. Label text and geometry are
 * `hoverLabels.ts`.
 *
 * Provenance (tripwire rule; paths in the `runsascoded/plotly.js` fork's `src/`):
 * - `components/fx/hover.ts#_hover`: pointer → data values (`p2c`), trace search order
 *   (`zorder`-sorted calcdata minus `hoverinfo: 'skip'`), per-trace distance cap
 *   (`min(distance, hoverdistance)`), `closest` pruning, `sortHoverData` + `orderRangePoints` (bars
 *   last), compare mode for `x`/unified (winning point, re-search at its coordinates, the `insert`
 *   dedupe), spike point selection (`selectClosestPoint`, `fillSpikePoint`, `spikeOnWinning`), the
 *   spike-only search when nothing hovers, `hoverChanged`.
 * - `components/fx/hover.ts#cleanPoint`: per-point `hoverinfo`/`hoverlabel` fields, `posref`,
 *   clamping to the plot area, axis hover labels (`Axes.hoverLabelText` → `ticks.ts#hoverLabelText`),
 *   `hoverinfo` flag filtering.
 * - `components/fx/helpers.ts`: `getClosest` (last index wins ties: `<=`), `inbox`, `quadrature`,
 *   `getDistanceFunction`, `makeEventData`.
 * - `traces/scatter/hover.ts#hoverPoints` (points only; no fills), `get_trace_color.ts`.
 * - `traces/bar/hover.ts#hoverOnBars` + `getTraceColor`, `bar/event_data.ts`.
 * - `traces/heatmap/hover.ts` (the cell under the pointer, at the most distance any point may be, so a real point
 *   wins), `helpers.ts#appendArrayPointValue` (a cell's `[row, column]`).
 * - defaults: `components/fx/layout_attributes.ts` (`hoverdistance` 20, `spikedistance` -1),
 *   `lib/coerce.ts#coerceHoverinfo` (a lone trace's default drops `name`).
 *
 * Efficiency: plotly's `getClosest` scans every point on every move. For scatter traces whose
 * valid x values are non-decreasing, `x`/unified search is a binary search plus a scan over tied
 * distances, and `closest` expands outward from the insertion point until `|dx| - radius` exceeds
 * the best distance: same winner (including plotly's last-index tie-break), O(log n + k).
 */
import { type AxisType, type TickState } from './ticks.js';
import type { AxisSide } from './axisLabels.js';
import type { AxisId, Datum, Trace, XAxisId, YAxisId } from './schema.js';
import type { CrossStyle } from './cross.js';
import type { LegendTraceInput } from './legend.js';
import type { HeatmapCalc } from './heatmap.js';
import type { CellRef, PointRef } from '../interaction/cells.js';
export type HoverMode = 'x' | 'closest' | 'x unified' | 'y unified';
export interface SpikeSettings {
    /** `toaxis`, `across`, `marker`, `+`-joined. */
    mode: string;
    thickness: number;
    color?: string;
    dash: string;
    snap: 'data' | 'cursor' | 'hovered data';
}
/** One axis, as hover sees it (plotly `ax` fields `_offset`, `_length`, `_m`, `_b`, ...). */
export interface HoverAxis {
    letter: 'x' | 'y';
    side: AxisSide;
    /** The axis it's drawn along (plotly `anchor`). */
    anchor: AxisId;
    type: AxisType;
    offset: number;
    length: number;
    /** Where its `'across'` spikes run (plotly `_counterDomainMin` / `Max`, as px): over every panel `x` crosses, or
     *  `x`'s domain. */
    across: [number, number];
    /** plotly `setScale`: `l2p(v) = round2(b + m·v)`, `p2l(px) = (px - b) / m`. */
    m: number;
    b: number;
    range: [number, number];
    ticks: TickState;
    hoverformat?: string;
    /** `unifiedhovertitle.text`: the unified box's title template. */
    unifiedHoverTitle?: string;
    /** Absolute position of the axis line (plotly `_mainLinePosition`). */
    mainLinePosition: number;
    /** Axis-wide `color` (unified hover's default spike color). */
    color: string;
    spikes: SpikeSettings | null;
}
/** Trace-level `hoverlabel` (after plotly's defaults: layout `hoverlabel` inherited). */
export interface TraceHoverLabel {
    bgcolor?: string;
    bordercolor?: string;
    font: {
        family?: string;
        size?: number;
        color?: string;
    };
    namelength: number;
    align: 'left' | 'right' | 'auto';
}
interface HoverTraceBase {
    index: number;
    xaxis: XAxisId;
    yaxis: YAxisId;
    /** plotly `trace.name` (unnamed traces: `trace <i>`). */
    name: string;
    /** Resolved `hoverinfo` (`'all'`, `'none'`, or `+`-joined flags). */
    hoverinfo: string;
    /** The trace's, or its points' (plotly: `arrayOk`) */
    hovertemplate?: string | readonly string[];
    /** Per-point or scalar hover text: `hovertext`, else `text` (plotly `fillText`). */
    hovertext?: Datum | Datum[];
    text?: Datum | Datum[];
    customdata?: readonly unknown[];
    hoverlabel: TraceHoverLabel;
    xhoverformat?: string;
    yhoverformat?: string;
    /** The trace as passed in (event `data`). */
    input: Trace;
    /** Legend inputs (unified hover rows are a legend: symbol, group, rank). */
    legend: LegendTraceInput;
}
export interface HoverScatterTrace extends HoverTraceBase {
    kind: 'scatter';
    /** Linear-space values (ms on date axes); `undefined` where either coordinate is invalid. */
    x: (number | undefined)[];
    y: (number | undefined)[];
    hasMarkers: boolean;
    /** plotly `di.mrc` (drawn marker radius), `0` without markers; a bubble trace's, per point. */
    mrc: number | number[];
    /** `getTraceColor` result; per point (by index) with `line.segments`, each in its segment's color. */
    color: string | string[];
    /** Valid x values are non-decreasing in data order (enables binary search). */
    sortedX: boolean;
    /** Stacked: each point's index in the data (`x` / `y` are in x order, and the stack's tops; `null` for a point
     *  the stack added at another trace's x), and the value its label shows (the trace's own, plotly
     *  `di.sNorm || di.s`). */
    stack?: {
        i: (number | null)[];
        s: number[];
    };
    /** On a log axis, the data as given (`x` / `y` are its log10): events report it (plotly keeps log axes' calcdata
     *  in data units). */
    xData?: (number | undefined)[];
    yData?: (number | undefined)[];
    /** `scattergl`: hovered as plotly's WebGL scatter is (`glHover`); `tree`, past its `TOO_MANY_POINTS`. */
    gl?: {
        tree: boolean;
    };
}
export interface HoverBar {
    i: number;
    /** Position (plotly `di.p`), center (`di[posLetter]`), width (`w`), base (`b`), size (`s`). */
    p: number | undefined;
    center: number;
    w: number;
    b: number;
    s: number | undefined;
}
export interface HoverBarTrace extends HoverTraceBase {
    kind: 'bar';
    orientation: 'v' | 'h';
    bars: HoverBar[];
    /** plotly `t.bardelta`, `t.bargroupwidth`. */
    bardelta: number;
    bargroupwidth: number;
    /** plotly `t.extents`: position key → `[p0, p1]` over every bar trace at that position. */
    extents: Map<string, [number, number]>;
    extentKey: (p: number) => string;
    /** `marker.color` (per point for arrays), `marker.line`. */
    color: string | string[];
    lineColor: string;
    lineWidth: number;
    /** The trace sets a `base`: its hover value is where a bar ends, not its size. */
    hasBase: boolean;
    /** A histogram's bins, by bar: hover spans (plotly `ph0` / `ph1`; not for cumulative ones), and the data in each. */
    histogram?: {
        ph?: [number, number][];
        pts: number[][];
    };
    /** `layout.groupmeans` (pltly), by point: the mean at its position (`flat`: the unified title's), and its row's
     *  (`row`: its event's `groupmean`, `%{groupmean}` in its `hovertemplate`). */
    groupmean?: {
        flat: readonly (number | undefined)[];
        row: readonly (number | undefined)[];
    };
}
export interface HoverHeatmapTrace extends HoverTraceBase {
    kind: 'heatmap';
    /** The cells (calcdata units: the data on log axes, ms on date axes). */
    calc: HeatmapCalc;
    /** The cell at a point, `[row, column]` (the `heatmap` module's `heatmapCell`). */
    cell: (calc: HeatmapCalc, xval: number, yval: number) => [number, number] | null;
    /** `zsmooth` (`'fast'`): labels point at the cell's center, not its box. */
    zsmooth: boolean;
    hoverongaps: boolean;
    /** `hovercross` (pltly's), resolved (`crossStyle`) */
    cross?: CrossStyle;
    /** The color range: z labels are formatted as on an axis over it (plotly's dummy axis). */
    zrange: [number, number];
    zhoverformat?: string;
    /** Per cell, `[row][column]`. */
    cellText?: Datum[][];
    cellHovertext?: Datum[][];
    /** plotly's `Color.defaultLine`. */
    color: string;
}
export type HoverTrace = HoverScatterTrace | HoverBarTrace | HoverHeatmapTrace;
export interface HoverModel {
    hovermode: HoverMode | false;
    /** plotly `hoverdistance` / `spikedistance` (`-1` → `Infinity`). */
    hoverdistance: number;
    spikedistance: number;
    xaxis: HoverAxis;
    /** `null` when nothing is on it. */
    xaxis2: HoverAxis | null;
    yaxis: HoverAxis;
    /** `yaxis`'s `offset` and `length` when it's `overlaying`, else its own panel's. */
    yaxis2: HoverAxis | null;
    /** The axes in use, by panel (plotly subplot): its x axis, and its y axes, the first its main one. */
    subplots: {
        xaxis: XAxisId;
        yaxes: YAxisId[];
    }[];
    /** plotly `hoversubplots`: which panels a hover searches besides the one under the pointer. */
    hoversubplots: 'single' | 'overlaying' | 'axis';
    /** Visible, non-`skip` traces, in search order. */
    traces: HoverTrace[];
    /** Layout `hoverlabel` (after defaults; see `hoverLabels.ts`). */
    hoverlabel: {
        bgcolor?: string;
        bordercolor?: string;
        font: {
            family?: string;
            size?: number;
            color?: string;
        };
        namelength: number;
        align: 'left' | 'right' | 'auto';
    };
    /** `combine(plot_bgcolor, paper_bgcolor)`, concrete (plotly's `bgColor` for labels/spikes). */
    bgColor: string;
    /** Whether the page shows through the plot and paper (neither is opaque), so `bgColor` (white) is plotly's guess */
    seeThrough?: boolean;
    /** Paper size (plotly's `outerContainer` box). */
    width: number;
    height: number;
    /** Unified hover's mock legend: traceorder, font/bg/border defaults (see `hoverLabels.ts`). */
    legendTraceorder: string;
    legendFont: {
        family: string;
        size: number;
        color: string;
    };
    legendBgcolor: string;
    legendBordercolor: string;
    /** `layout.groupmeans.hovertemplate` (pltly): a unified box's title gets it where the position has a mean. */
    groupMeanHovertemplate?: string;
}
/** An axis by id. */
export declare const axisById: (model: HoverModel, id: AxisId) => HoverAxis;
/** A y axis by id. */
export declare const yAxisById: (model: HoverModel, id: YAxisId) => HoverAxis;
/** The x axis a trace is on. */
export declare const xAxisOf: (model: HoverModel, t: HoverTrace) => HoverAxis;
/** The y axis a trace is on. */
export declare const yAxisOf: (model: HoverModel, t: HoverTrace) => HoverAxis;
/** A hovered point (plotly's `hoverData` item after `cleanPoint`). */
export interface HoverPoint {
    trace: HoverTrace;
    /** Point index in the trace's data (plotly `index` / `pointNumber`); `null` for a point a stack added at another
     *  trace's x. */
    index: number | null;
    /** Label anchor box, pixels relative to the axes' offsets, clamped to the plot (plotly `x0`...). */
    x0: number;
    x1: number;
    y0: number;
    y1: number;
    /** Where the point is drawn (scatter: its center; bars: the position × the bar's end), pixels
     *  relative to the axes' offsets; unlike the box, not clamped. */
    xAnchor: number;
    yAnchor: number;
    distance: number;
    spikeDistance: number;
    /** Spike position overrides (bars: the position, not the bar center). */
    xSpike?: number;
    ySpike?: number;
    posref: number;
    color: string | string[];
    xLabelVal?: number;
    yLabelVal?: number;
    /** Axis hover texts; removed (`undefined`) when `hoverinfo` omits them. */
    xLabel?: string;
    yLabel?: string;
    /** A heatmap cell's value (`undefined` in a gap), and its text (removed when `hoverinfo` omits `z`). */
    zLabelVal?: number;
    zLabel?: string;
    /** A heatmap cell's `[row, column]` (plotly's `pointNumber`); `index` is then `row × columns + column`. */
    cell?: [number, number];
    /** Data values as events report them (plotly `xVal` / `yVal`: `c2d`, date strings on date axes). */
    xVal?: number | string;
    yVal?: number | string;
    name?: string;
    text?: string;
    hoverinfo: string;
    hovertemplate?: string;
    bgcolor?: string;
    borderColor?: string;
    fontFamily?: string;
    fontSize?: number;
    fontColor?: string;
    nameLength: number;
    textAlign: 'left' | 'right' | 'auto';
}
export interface SpikePoint {
    axes: 'x' | 'y';
    /** Pixel position relative to the axis offsets. */
    x: number;
    y: number;
    spikeDistance: number;
    curveNumber: number;
    xaxis: XAxisId;
    yaxis: YAxisId;
    pointNumber: number | null;
    color: string | string[];
}
export interface HoverResult {
    mode: HoverMode;
    /** Final `hoverData`, in plotly's order. Empty when only spikes show. */
    points: HoverPoint[];
    /** plotly `spikePoints`: `hLinePoint` (to the y axis) and `vLinePoint` (to the x axis). */
    hLinePoint: SpikePoint | null;
    vLinePoint: SpikePoint | null;
    /** Pointer, absolute SVG pixels (plotly `evt.pointerX/Y`, for `spikesnap: 'cursor'`). */
    pointer: {
        x: number;
        y: number;
    };
    /** The pointer on the x axis, plotly `xvals` (`p2c`: ms on date axes, the data on log axes). */
    xval: number;
    /** The same on `yaxis`. */
    yval: number;
}
/** plotly: set_convert.ts `_l2p` — rounded to 2 decimals. */
export declare function l2p(ax: HoverAxis, v: number): number;
/** plotly `ax.c2d`: linear values as numbers, dates as date strings, category indices as names (on log axes,
 *  events report the data itself: `xData` / `yData`). */
export declare function c2d(ax: HoverAxis, v: number): number | string;
export interface CellBox {
    x: number;
    y: number;
    width: number;
    height: number;
}
/** A heatmap cell's box on the figure (px), clipped to its panel; `null` out of view, or for a cell the trace doesn't
 *  have (`zsmooth`: none) */
export declare function cellBox(model: HoverModel, ref: CellRef): CellBox | null;
/** The panel of the first heatmap with cells: where the keyboard's tab stop goes */
export declare function cellsPanel(model: HoverModel): CellBox | null;
/** A heatmap's cross (`hovercross`), on the figure (px): the veil over its cells but the row and column (`fade`, its
 *  opacity); the row's and column's cells drawn over them (`widen`: grown across, over their neighbors; `brighten`:
 *  lightened); `outline`'s rails along their edges; the bands they carry to the other panels on its axes (the column
 *  down those on its x axis, the row along those on its y axis; widened as the cells are); and the points there
 *  (`points`: each other scatter trace's on those axes, nearest the column's (row's) middle) */
export interface HoverCross {
    veil: (CellBox & {
        opacity: number;
    })[];
    cells: (CellBox & {
        color: string;
        part: 'row' | 'column';
    })[];
    rails: {
        x1: number;
        y1: number;
        x2: number;
        y2: number;
        width: number;
    }[];
    bands: CellBox[];
    points: PointRef[];
}
/** Where a cross is: a heatmap cell, another trace's point (`x` / `y`: px from its axes' starts), or a heatmap's row
 *  and / or column (`heatmap`: its trace; a row's band on the y axis's labels) */
export type CrossAt = {
    cell: CellRef;
} | {
    trace: number;
    x: number;
    y: number;
} | {
    heatmap: number;
    row?: number;
    column?: number;
};
/** A hover's cross: at its heatmap cell, else at its first other point */
export declare function hoverCrossAt(result: HoverResult | null): CrossAt | null;
/** A pinned point's cross: at its mark (a scatter trace's; `null` out of view) */
export declare function pointCrossAt(model: HoverModel, ref: PointRef): CrossAt | null;
/** The band (index) of `edges` (a heatmap's cell bounds, calcdata) that `px` (along their axis) is in */
export declare function bandAt(ax: HoverAxis, edges: readonly number[], px: number): number | null;
/** A heatmap's band (`edges[i]` to `edges[i + 1]`, calcdata) on its axis (px from the axis's start), in view; `null`
 *  out of it */
export declare function bandSpan(ax: HoverAxis, edges: readonly number[], i: number): [number, number] | null;
/** How a cross is drawn: with its veil (default), and its rows' and columns' cells even with neither `widen` nor
 *  `brighten` (over another cross's veil, its own off) */
export interface CrossDraw {
    veil?: boolean;
    cells?: boolean;
}
/** A heatmap's (with `hovercross`) rows and columns crossed: `rows` / `cols` (z's first / second index), into `out`.
 *  Adjacent ones are a run, which widens as a whole (its outer edges out, by `widen`), its rails along those; the veil
 *  is over the cells in none of them. Returns the runs in view (px from the axes' starts), along x and along y */
export declare function crossBands(model: HoverModel, t: HoverHeatmapTrace, rows: readonly number[], cols: readonly number[], out: HoverCross, draw?: CrossDraw): {
    cols: [number, number][];
    rows: [number, number][];
};
/** The cross at a heatmap cell with `hovercross`, at a heatmap's row or column, or (at another trace's point) on the
 *  heatmaps with one on its axes, at the cells there (a line's under a heatmap: the column at its x). `null` with none,
 *  or out of view */
export declare function hoverCross(model: HoverModel, at: CrossAt | null, draw?: CrossDraw): HoverCross | null;
/** A scatter point's center on the figure (px), and its color; `null` out of view, or for a point that isn't a scatter
 *  trace's (a bar's, a cell) */
export declare function pointCenter(model: HoverModel, ref: PointRef): {
    x: number;
    y: number;
    color: string;
} | null;
export type CellStep = 'left' | 'right' | 'up' | 'down';
/** The cell an arrow key steps to from one in view: the next that hovers, that way on screen; `null` past the last in
 *  view */
export declare function stepCell(model: HoverModel, from: CellRef, step: CellStep): CellRef | null;
/** Where the keyboard starts with nothing hovered or pinned: the cell in the middle of the first heatmap's panel (or
 *  the next one that hovers) */
export declare function middleCell(model: HoverModel): CellRef | null;
/**
 * Hover at `pointer` (absolute SVG pixels). `null` when the pointer is off the plot area or hover
 * is disabled (plotly unhovers). Otherwise the hovered points (possibly none) and spike points.
 */
export declare function hoverPoints(model: HoverModel, pointer: {
    x: number;
    y: number;
}): HoverResult | null;
/** plotly: fx/hover.ts#hoverChanged — whether a new result should emit `onHover`. */
export declare function hoverChanged(prev: HoverResult | null, next: HoverResult | null): boolean;
/** Event data for a hovered point (plotly `makeEventData` + `appendArrayPointValue` subset). */
export interface HoverEventPoint {
    curveNumber: number;
    /** `null` for a point a stack added at another trace's x (as plotly's); absent for a histogram's bin (`binNumber`); a
     *  heatmap cell's `[row, column]`. */
    pointNumber?: number | [number, number] | null;
    pointIndex?: number | [number, number] | null;
    /** A histogram's: which bin (as plotly's, counted from the first nonempty one), and the indices of the data in it. */
    binNumber?: number;
    pointNumbers?: number[];
    pointIndices?: number[];
    x: number | string | undefined;
    y: number | string | undefined;
    data: Trace;
    fullData: {
        index: number;
        name: string;
        type: 'scatter' | 'scattergl' | 'bar' | 'histogram' | 'heatmap';
    };
    /** A heatmap cell's value. */
    z?: unknown;
    customdata?: unknown;
    text?: unknown;
    hovertext?: unknown;
    /** Bars: plotly's `label` (position) and `value` (size). */
    label?: number | string;
    value?: number | string;
    /** A bar's, with `layout.groupmeans` (pltly): its trailing mean (`window`), else its position's, where there is
     *  one. */
    groupmean?: number;
}
/** An emitted event's point: `HoverEventPoint` + where it's drawn. Not a plotly field: plotly events
 *  carry live axis objects (`xaxis.l2p`, `_offset`) to compute it from. */
export interface PlacedEventPoint extends HoverEventPoint {
    /** The point's pixel position, relative to the plot's top-left corner (bars: the bar's end). */
    xpx: number;
    ypx: number;
}
export declare function placedEventPoint(p: HoverPoint, model: HoverModel): PlacedEventPoint;
export declare function eventPoint(p: HoverPoint): HoverEventPoint;
export {};
