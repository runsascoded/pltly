/**
 * Pure layout pass: plotly-subset `{ data, layout }` + pixel size → `Scene` (plain data: plot area,
 * positioned ticks/labels, gridlines, axis lines, and mark geometry in SVG pixels, colors resolved).
 * No DOM, no React; `SvgPlot` renders a `Scene` 1:1.
 *
 * Provenance (tripwire rule; plotly paths are in the `runsascoded/plotly.js` fork's `src/`):
 * - defaults: `plots/layout_attributes.ts` (margins, font), `plots/cartesian/{axis,line_grid,
 *   tick_mark}_defaults.ts`, `plots/cartesian/layout_defaults.ts` (`noGrids` for bar position axes, `outerTicks`
 *   for heatmaps' axes, grid color from `bgColor`), `traces/scatter/{defaults,line_defaults,marker_defaults}.ts`,
 *   `traces/bar/{defaults,style_defaults,layout_defaults}.ts`, `plots/plots.ts` (`colorCnt`).
 * - calc / autorange: `traces/scatter/calc.ts#calcAxisExpansion` + `#calcMarkerSize` (→ `ppad`),
 *   `bars.ts` (bar `cross_trace_calc`), `autorange.ts`.
 * - pixels: `plots/cartesian/set_convert.ts` (`setScale`, `l2p` rounded to 2 dp),
 *   `plot_api/subroutines.ts#lsInner` (`getLinePosition`, axis line paths),
 *   `plots/cartesian/axes.ts` (`drawOne`: `clipEnds`, `makeTickPath`, `makeLabelFns`,
 *   `drawLabels#positionLabels`, `drawGrid`, `shouldShowZeroLine`, `drawTitle`),
 *   `traces/bar/plot.ts` (`roundWithLine` / `expandToVisible` pixel snapping),
 *   `traces/scatter/line_points.ts` (gap splitting; simplification is not reproduced),
 *   `components/drawing/index.ts#dashStyle`.
 * - axis types + categories: `plots/cartesian/axis_autotype.ts`, `type_defaults.ts`
 *   (`getFirstNonEmptyTrace`), `set_convert.ts#setCategoryIndex` / `makeCalcdata` over the
 *   `visible: true` traces (`plots.ts#doCalcdata`), `categoryorder: 'trace'` only.
 * - margins: `plot_api/plot_api.ts#_doPlot`'s draw → push → `doAutoMargin` → redraw sequence
 *   (`layoutPasses`); tick labels / automargin / axis-title nudge in `axisLabels.ts`; `layout.title`
 *   from `plot_api/subroutines.ts#drawMainTitle`.
 * - `yaxis2`: `plots/plots.ts#linkSubplots` (an overlaying axis has the main one's `domain`),
 *   `plots/cartesian/index.ts#drawFramework` (paint order), `plots/cartesian/position_defaults.ts`. Without
 *   `overlaying`, a panel of its own (subplot `xy2`): `plot_api/subroutines.ts#lsInner` (a background per
 *   subplot), `axes.ts#drawOne` (an axis's grid and zeroline in each subplot it crosses, `finishedGrids`).
 */
import { DEFAULT_COLORWAY } from '../core/colorway.js';
export { DEFAULT_COLORWAY };
import { type AxisId, type AxisInput, type Layout, type Report, type Trace, type XAxisId, type YAxisId } from './schema.js';
import { type LegendButtonsLayout, type LegendItemSize, type LegendScene, type MeasureText, type StripTier } from './legend.js';
import { type AxisSide, type Box, type LabelRotation } from './axisLabels.js';
import { type PatternScene } from './pattern.js';
import { type BarText } from './barText.js';
import { type AnnotationScene } from './annotations.js';
import { type FigureGroupMeans } from './groupMeans.js';
import { type StackTotalScene } from './stackTotals.js';
import { type ShapeScene } from './shapes.js';
import type { ImageLayers } from './images.js';
import { type AxisType } from './ticks.js';
import type { HeatmapImage } from './heatmap.js';
import type { ColorbarScene } from './colorbar.js';
import type { ConstraintGroup } from './constraints.js';
import type { SvgModule, SvgModuleName } from './modules.js';
import type { MarkerSymbol } from './symbols.js';
import type { HoverModel } from './hover.js';
/** plotly: src/plots/font_attributes.ts / layout_attributes.ts */
export declare const DEFAULT_FONT: {
    family: string;
    size: number;
    color: string;
};
/** plotly: src/plots/layout_attributes.ts `margin` */
export declare const DEFAULT_MARGIN: {
    l: number;
    r: number;
    t: number;
    b: number;
};
/**
 * Theme hooks: colors the layout doesn't set explicitly render as `var(--pltly-*, <plotly default>)`,
 * so CSS can re-theme them (light/dark) without a relayout. Explicit layout colors win. Where there's no CSS, see
 * `LayoutSceneOpts`' `themeColors`.
 */
export declare const THEME_VARS: {
    readonly paper: "--pltly-paper-bg";
    readonly plot: "--pltly-plot-bg";
    readonly text: "--pltly-text";
    readonly grid: "--pltly-grid";
    readonly minorgrid: "--pltly-minor-grid";
    readonly line: "--pltly-line";
    readonly zeroline: "--pltly-zeroline";
};
/** Colors for what the layout leaves unset, by `THEME_VARS`' names. */
export type ThemeColors = Partial<Record<keyof typeof THEME_VARS, string>>;
export interface Segment {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
}
export interface Stroke {
    color: string;
    width: number;
}
/** Gridlines: `dasharray` is `griddash`'s `stroke-dasharray` (none when solid). */
export interface GridScene extends Stroke {
    segments: Segment[];
    dasharray?: string;
}
export interface TickLabel {
    /** Anchor point of the first line's baseline (SVG `x`/`y` of the `<text>`), before `rotate`. */
    x: number;
    y: number;
    anchor: 'start' | 'middle' | 'end';
    lines: string[];
    /** Its font size, when not the axis's (log axes' small digits, ¾ size). */
    size?: number;
    /** SVG `rotate(angle, cx, cy)` on the text (`tickangle`, or plotly's auto angle), or `null`. */
    rotate: LabelRotation | null;
    /** The drawn text's axis-aligned bounding box. */
    box: Box;
}
export interface SceneTick {
    /** Tick value, linear space (ms for dates). */
    value: number;
    /** Pixel position along the axis (absolute SVG coordinate). */
    pos: number;
    /** Raw label (plotly `<br>` line breaks). */
    text: string;
    label: TickLabel | null;
}
export interface AxisScene {
    id: AxisId;
    letter: 'x' | 'y';
    side: AxisSide;
    type: AxisType;
    range: [number, number];
    /** `minallowed` / `maxallowed`, in `range`'s units (`null`: none): what a pan or zoom stays within */
    bounds?: [number | null, number | null];
    /** Category axes: category names by index (plotly `ax._categories`). */
    categories: string[] | null;
    /** Tick label angle as drawn (plotly `ax._tickAngles`; 0 when unrotated). */
    tickAngle: number;
    ticks: SceneTick[];
    /** Tick label font (`null` when `showticklabels: false`). */
    font: {
        size: number;
        color: string;
        family: string;
    } | null;
    tickMarks: {
        segments: Segment[];
    } & Stroke | null;
    /** Drawn first, under the major ones (plotly `minor.ticks`). */
    minorTickMarks: {
        segments: Segment[];
    } & Stroke | null;
    /** Across each panel the axis crosses (`x` both, with a stacked `yaxis2`). */
    grid: GridScene | null;
    /** Under the major gridlines (plotly `minor.showgrid`). */
    minorGrid: GridScene | null;
    /** One per panel that draws it. */
    zeroline: {
        segments: Segment[];
    } & Stroke | null;
    line: {
        segment: Segment;
    } & Stroke | null;
    /** Axis title; `x`/`y` include plotly's nudge away from overlapping tick labels. */
    title: {
        text: string;
        lines: string[];
        x: number;
        y: number;
        rotate: number;
        font: {
            size: number;
            color: string;
            family: string;
        };
    } | null;
}
/** `layout.title` (plotly `drawMainTitle`): `<text x y dy text-anchor>`, lines as `<tspan>`s. */
export interface MainTitleScene {
    text: string;
    lines: string[];
    x: number;
    y: number;
    /** SVG `dy` of the `<text>` (em units; plotly's multi-line tspans override it on the first line). */
    dy: number;
    anchor: 'start' | 'middle' | 'end';
    font: {
        size: number;
        color: string;
        family: string;
    };
}
export interface BarRect {
    /** Index into the trace's data arrays. */
    i: number;
    x: number;
    y: number;
    width: number;
    height: number;
    fill: string;
    /** `marker.pattern`, in place of `fill`. */
    pattern: PatternScene | null;
    /** `marker.opacity` (plotly applies it to the bar, outline and pattern too). */
    opacity: number;
}
export interface BarMark {
    kind: 'bar';
    /** Index into `data`. */
    trace: number;
    rects: BarRect[];
    /** Labels, by `i` (a zero-size bar can have an outside label without a rect). Each is drawn right
     *  after its bar, so later bars can cover it. */
    texts: BarText[];
    /** `cliponaxis`: whether the labels are clipped to the plot area (the bars always are). */
    clipTexts: boolean;
    line: Stroke;
    /** Trace `opacity` (plotly applies it to the trace group). */
    opacity: number;
    /** `shape-rendering: crispEdges` on the trace group: no antialiasing, so neighboring bars show no seam (and a
     *  sliver under its outline shows nothing). */
    crisp: boolean;
    zorder: number;
    xaxis: XAxisId;
    yaxis: YAxisId;
}
/** One style's part of a scatter line (`line.segments`): its polylines, and how they're stroked. */
export interface LineRun extends Stroke {
    segments: [number, number][][];
    dasharray: string;
}
export interface ScatterMark {
    kind: 'scatter';
    trace: number;
    /** Fills drawn under this trace's line, in its opacity: its own (`toself`, `tozero*`, or `tonext*` with no
     *  trace before it), then the `tonext*` fill of the trace linked to it, in that trace's color (plotly's `g.fills`).
     *  `d`: SVG path data, built as plotly builds it (`scatter/plot.ts`). */
    fills: {
        trace: number;
        d: string;
        color: string;
    }[];
    /** Polyline segments (split at gaps unless `connectgaps`), pixel `[x, y]` points, with a
     *  `line.shape`'s corners. With `line.segments` (pltly), `runs` are what's drawn: the line cut where its style
     *  changes, in the line's own style first, then each segment's (`segments` is still the whole line). */
    line: {
        segments: [number, number][][];
        dasharray: string;
        runs?: LineRun[];
    } & Stroke | null;
    /** `line`: the outline (`width` 0: none). */
    /** `r`: the markers' radius; a bubble trace's points each have their own. */
    markers: {
        points: {
            i: number;
            x: number;
            y: number;
            r?: number;
            color?: string;
        }[];
        r: number;
        symbol: MarkerSymbol;
        color: string;
        opacity: number;
        line: Stroke;
    } | null;
    /** Labels (`text` mode), over the markers. */
    texts: ScatterText[];
    /** Whether markers and labels are clipped to the plot area (`cliponaxis`); lines and fills always are. */
    clip: boolean;
    /** Trace `opacity` (plotly applies it to the trace group). */
    opacity: number;
    zorder: number;
    xaxis: XAxisId;
    yaxis: YAxisId;
    /** `scattergl`: `<SvgPlot>` draws it on a canvas over its subplot, above every SVG trace and the axes, as plotly's
     *  WebGL layer is (`sceneToSvg`, as SVG there); markers' opacity is theirs times the trace's (plotly's), lines'
     *  the trace's. Always clipped. */
    gl?: true;
}
/**
 * A `heatmap` (plotly `g.hm`): its cells painted into an image, as plotly's (`HeatmapImage`; `x` / `y` here are
 * absolute). `<SvgPlot>` draws it on a canvas, in an `<image>`; `sceneToSvg`, its cells as rects. Under the bars and
 * scatters of its `zorder`, clipped to its plot area.
 */
export interface HeatmapMark {
    kind: 'heatmap';
    trace: number;
    image: HeatmapImage;
    /** Trace `opacity` (plotly sets it on the image). */
    opacity: number;
    zorder: number;
    xaxis: XAxisId;
    yaxis: YAxisId;
    /** Its color range (`zmin`, `zmax`): a cell's color's value is its z clamped to it. */
    zrange: [number, number];
    /** Its cells' values, rows of columns (`undefined` where there's no number), in view or not (`image` has those in
     *  view): what a colorbar highlight counts */
    z: readonly (readonly (number | undefined)[])[];
}
/** A scatter label (plotly `g.textpoint`): a `<text>` at `(x, y)`, its first line's baseline. */
export interface ScatterText {
    /** Index into the trace's data arrays. */
    i: number;
    x: number;
    y: number;
    anchor: 'start' | 'middle' | 'end';
    lines: string[];
    /** `shadow`: CSS `text-shadow`. */
    font: {
        family: string;
        size: number;
        color: string;
        shadow?: string;
    };
}
/** A plot area (plotly subplot): what an x axis and its y axes span, with a background, clipping their traces. */
export interface Subplot {
    /** plotly's subplot id. */
    id: SubplotId;
    xaxis: XAxisId;
    /** The y axes drawn in it: `y2` with `y` when it's `overlaying`, else in a panel of its own. */
    yaxes: YAxisId[];
    x: number;
    y: number;
    width: number;
    height: number;
}
export interface Scene {
    width: number;
    height: number;
    paperBg: string;
    plotBg: string;
    /** The main plot area (`subplots[0]`'s): what its axes span. */
    plot: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
    /** Every plot area, in plotly's order (`xy`, `xy2`, `x2y`, `x2y2`; an `overlaying` `yaxis2` shares `y`'s). */
    subplots: Subplot[];
    font: {
        family: string;
        size: number;
        color: string;
    };
    /** Without labels or lines when everything is on `xaxis2`. */
    xaxis: AxisScene;
    /** `null` when nothing is on it. */
    xaxis2: AxisScene | null;
    /** Without labels or lines when everything is on `yaxis2`. */
    yaxis: AxisScene;
    /** `null` when nothing is on it. */
    yaxis2: AxisScene | null;
    /** Painted in `marksInOrder`. */
    heatmaps: HeatmapMark[];
    bars: BarMark[];
    /** `layout.bartextlayer: 'above'` (pltly): bar labels draw over `layer: 'above'` shapes and images, not each with
     *  its bar. */
    barTextAbove?: true;
    scatters: ScatterMark[];
    /** Heatmaps' colorbars (`showscale`), over the legend. */
    colorbars: ColorbarScene[];
    /** `layout.shapes`: under the gridlines, and over the traces and axes. */
    shapes: {
        below: ShapeScene[];
        above: ShapeScene[];
    };
    /** `layout.groupmeans` (pltly): the lines (underlays first), over the shapes above, and under bar labels with
     *  `bartextlayer: 'above'`; and what they were drawn from, for `LayoutSceneOpts.groupMeans`. */
    groupMeans?: {
        lines: ShapeScene[];
        calc: FigureGroupMeans;
    };
    /** `layout.stacktotals` (pltly): each stack's total past its end (those that give way to an overlap left out), over
     *  the bar labels. */
    stackTotals?: StackTotalScene[];
    /** `layout.images`, around the shapes of their layer (they don't widen the axes). */
    images: ImageLayers;
    /** `layout.annotations`, over everything but the hover labels. */
    annotations: AnnotationScene[];
    /** `null` when plotly wouldn't draw a legend. */
    legend: LegendScene | null;
    /** `layout.title`, `null` without text. */
    title: MainTitleScene | null;
    /** Axes whose scales keep a ratio (`scaleanchor`), for drags to carry along. */
    constraints: ConstraintGroup[];
    /** Everything hover needs (`hover.ts#hoverPoints`, `hoverLabels.ts`), so a pointer move never
     *  recomputes the scene. */
    hover: HoverModel;
}
/** The plot area at `(x, y)` (SVG px), if any. */
export declare function subplotAt(scene: Pick<Scene, 'subplots'>, x: number, y: number): Subplot | null;
export interface LayoutSceneOpts {
    width: number;
    height: number;
    /** Default `true`: unsupported attributes throw. `false`: warn and ignore them. */
    strict?: boolean;
    /** Receives warnings when `strict: false` (default `console.warn`). */
    warn?: (msg: string) => void;
    /** Text measurement for legend layout (default: canvas `measureText` in a browser). Injected so
     *  `layoutScene` stays pure; tests pass a deterministic stub. */
    measureText?: MeasureText;
    /** Custom legend items: each entry's box, in place of plotly's symbol and text (`<SvgPlot legendItem>`). */
    legendItemSize?: LegendItemSize;
    /** Buttons on each legend item, in place of its symbol (`<SvgPlot legendButtons>`): how many, their size, and
     *  whether one toggles its item */
    legendButtons?: LegendButtonsLayout;
    /** Colors the layout leaves unset come from here, else plotly's defaults, instead of the CSS hooks (`THEME_VARS`).
     *  For drawing where there's no CSS, e.g. `{ paper: '#111', plot: '#111', text: '#ddd' }`, or `{}`. */
    themeColors?: ThemeColors;
    /** What the figure needs beyond scatter and bar traces (`pltly/svg/modules`): `histogram`, `heatmap`, `scattergl`,
     *  `scaleanchor`, `images`. */
    modules?: readonly SvgModule[];
    /** `layout.groupmeans`' lines and hover means, from another layout of the figure (`scene.groupMeans.calc`), in place
     *  of this one's bars: `<SvgPlot>` passes the unstyled layout's, so restyling or hiding traces for a hovered or
     *  pinned legend item leaves them alone. */
    groupMeans?: FigureGroupMeans;
    /** `legend.placement: 'x'`: the last layout's tiers and flips (`scene.legend.strip`), which stand while they still
     *  give a layout with no more crossings or tiers than a fresh one (bent poles': or a height within the strip's,
     *  `legendStripTiers` and `legendStripBand`): `<SvgPlot>` passes its last scene's, so items don't swap tiers when
     *  their x's move a little. */
    legendStrip?: readonly StripTier[];
    /** `legend.placement: 'x'`: the strip's least height, in tiers: `<SvgPlot>` passes its last unzoomed layout's
     *  (`scene.legend.tiers`) while the strip has the same items at the same width, so the plot doesn't move as their x's
     *  do, or (zoomed or panned) as items leave the range */
    legendStripTiers?: number;
    /** `legend.poles: 'bent'`: with `legendStripTiers`, the strip's least height, its rows and the band its poles run
     *  across in (px; the band takes what the rows don't): `<SvgPlot>` passes its last unzoomed layout's
     *  (`scene.legend.band`), as `legendStripTiers` */
    legendStripBand?: number;
}
/** The module named `name`, if `modules` has it. */
export declare function moduleOf<N extends SvgModuleName>(modules: readonly SvgModule[] | undefined, name: N): Extract<SvgModule, {
    name: N;
}> | undefined;
/** An axis's range as `layout` input: on date axes plotly's date strings (`msToDate`), since a number there reads as
 *  local time (plotly's `dt2ms`), not ms since the epoch; on others, the numbers. */
export declare function layoutRange({ range, type }: Pick<AxisScene, 'range' | 'type'>): [AxisInput, AxisInput];
/** What isn't drawn: with `strict` (the default), an `UnsupportedFeatureError`; otherwise a warning. */
export declare function reporter(strict?: boolean, warn?: (msg: string) => void): Report;
/** How a figure that needs a module it wasn't given is reported. */
export declare const needsModule: (name: SvgModuleName) => string;
export declare function layoutScene(data: readonly Trace[], layout: Layout, opts: LayoutSceneOpts): Scene;
/** plotly: type_defaults.ts#getFirstNonEmptyTrace (over the axis's traces: not `visible: false`; a heatmap's `x0` /
 *  `y0` counts). */
/** A plot area's id (plotly's subplot id): its x axis, then the first y axis drawn in it. */
export type SubplotId = `${XAxisId}${YAxisId}`;
/** plotly `isValidRange`: two values an axis can read (strings and dates are checked as they're read). A `range`
 *  that isn't (e.g. `[Infinity, -Infinity]`, from an empty `Math.min` / `max`) autoranges, unless `autorange: false`. */
export declare function isValidRange(range: readonly unknown[] | undefined): boolean;
/** The marks in paint order: by `zorder`, within one by axis (`yaxis2`'s on top), then bars before
 *  scatters. */
export type Mark = HeatmapMark | BarMark | ScatterMark;
/** plotly: by `zorder`, then subplot (an overlaying `yaxis2`'s above), then trace type (`traceLayerClasses`: heatmaps,
 *  bars, scatters), then data order. */
export declare function marksInOrder(scene: Pick<Scene, 'heatmaps' | 'bars' | 'scatters'>): Mark[];
