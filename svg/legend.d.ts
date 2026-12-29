/**
 * Legend layout (pure): which traces get entries, their order, item geometry and symbols, the
 * legend box position, and the margin push that shrinks the plot area (plotly's legend automargin).
 *
 * Provenance (tripwire rule; paths in the `runsascoded/plotly.js` fork's `src/`):
 * - `components/legend/defaults.ts#groupDefaults`: `showlegend` default (≥2 legend traces, an explicit
 *   `showlegend: true` counts twice), default `traceorder` (`reversed` for stacked bars, `grouped`
 *   with any `legendgroup`), orientation-dependent `x`/`y`/`xanchor`/`yanchor` defaults.
 * - `components/legend/get_legend_data.ts`: grouping, `legendrank` sort, reversal.
 * - `components/legend/draw.ts`: `computeTextDimensions` (item height `max(lines·1.3·size, 16) + 3`,
 *   text position), `computeLegendDimensions` (vertical stacking, horizontal rows/wrapping, grouped
 *   columns, `entrywidth`, final `ceil`s, `_maxHeight`), `drawOne` (anchoring, `autoexpand`
 *   constraint, bg rect, scrollbar), `expandMargin`, `setupTraceToggle` rect.
 * - `components/legend/style.ts`: symbol geometry (`M5,0h30` line, marker at `(itemwidth +
 *   textgap) / 2`, `M6,6H-6V-6H6Z` bar square) and width/size bounds.
 * - `components/legend/constants.ts` (`itemGap` 5), `attributes.ts` (`itemwidth` 30,
 *   `tracegroupgap` 10, `bordercolor`, `borderwidth`), `constants/alignment.ts` (`FROM_TL`/`FROM_BR`).
 * - The push feeds `margins.ts` (plotly `autoMargin` / `doAutoMargin`); `scene.ts#layoutPasses` runs
 *   `_doPlot`'s draw/push sequence.
 */
import type { MeasureText } from '../core/measure.js';
import type { MarginPush, Margins, PlotSize } from './margins.js';
import { type PatternLayout, type PatternScene } from './pattern.js';
import type { Layout, LegendLayout, ShapeLayout, Trace, XAxisId } from './schema.js';
import type { MarkerSymbol } from './symbols.js';
export type { MeasureText };
/** px between an item's buttons (`legendButtons`) */
export declare const LEGEND_BUTTON_GAP = 4;
/** `<SvgPlot legendButtons>`, as the layout sees it: how many buttons each item has, in place of its symbol, their
 *  size, and whether one toggles its item (so `legend.showall` offers "Hide all") */
export interface LegendButtonsLayout {
    count: number;
    size: number;
    toggles: boolean;
}
/** `legend.overflow: 'shrink'` takes the font down to this (or the legend's own size, if smaller). */
export declare const LEGEND_SHRINK_MIN_FONT = 9;
/** A trace's legend-relevant, already-resolved attributes. */
export interface LegendTraceInput {
    index: number;
    name: string;
    /** `true`, or `'legendonly'` (drawn at half opacity); `visible: false` traces aren't passed. */
    visible: true | 'legendonly';
    showlegend: boolean;
    legendgroup: string;
    legendrank: number;
    opacity: number;
    kind: 'scatter' | 'bar';
    hasLines: boolean;
    hasMarkers: boolean;
    lineColor: string;
    lineWidth: number;
    dash: string;
    markerColor: string;
    markerSize: number;
    markerOpacity: number;
    markerLineColor: string;
    markerLineWidth: number;
    markerSymbol: MarkerSymbol;
    /** A scatter with labels and nothing else: its first label's position and font (plotly's "Aa" sample). */
    /** The first point's `textposition` and `textfont`. */
    textSample: {
        position: string;
        color: string;
        family: string;
        shadow?: string;
    } | null;
    /** `fillcolor`, for a scatter with a `fill`. */
    fill: string | null;
    /** `fill: 'tonextx'` or `'tonexty'` (reverses the legend by default). */
    fillsToNext: boolean;
    barColor: string;
    barPattern: PatternScene | null;
    barLineColor: string;
    barLineWidth: number;
    /** `legendx` (with `legend.placement: 'x'`): the x it stands over, on its axis (a trace's `xaxis`, a shape's `xref`) */
    at: {
        axis: XAxisId | 'paper';
        x: unknown;
    } | null;
}
/** What a legend item's symbol shows (plotly's layers): a scatter's `'fill'`, `'line'` and `'marker'`, a bar's
 *  `'bar'` square, or `'text'` (plotly's "Aa", for a scatter with only labels). */
export type LegendSymbolKind = 'fill' | 'line' | 'bar' | 'marker' | 'text';
/** A legend entry, as a custom item renderer gets it (`<SvgPlot legendItem>`). Colors and `opacity` are the drawn
 *  trace's, so a faded trace's entry has them faded (the default fade lowers `opacity`). */
export interface LegendEntry {
    /** Index into the plot's traces. */
    trace: number;
    name: string;
    legendgroup: string;
    /** What plotly's symbol would show, bottom layer first. */
    kinds: LegendSymbolKind[];
    /** The symbol's main color: a bar's fill, else the line's, the marker's, or the fill's. */
    color: string;
    colors: {
        fill?: string;
        line?: string;
        bar?: string;
        marker?: string;
    };
    /** The line's `line.dash` (a plotly dash name or px list), when it has one other than `'solid'`. */
    dash: string | null;
    /** The trace's `opacity`. */
    opacity: number;
    /** `visible: 'legendonly'` (plotly draws the item at half opacity, which pltly applies around it too). */
    hidden: boolean;
}
/** A custom legend item's size, px: its box in the legend's rows or column, in place of plotly's symbol and text.
 *  Items keep plotly's `itemGap` (5px) between them, and the box gets no other padding. */
export type LegendItemSize = (entry: LegendEntry) => {
    width: number;
    height: number;
};
export declare function legendEntry(t: LegendTraceInput): LegendEntry;
export interface LegendItemScene {
    /** Index into `data`. */
    trace: number;
    name: string;
    /** Item origin (plotly's `g.traces` translate, absolute): the row's vertical center, left edge. */
    x: number;
    y: number;
    /** Row height (plotly `d[0].height`). */
    height: number;
    /** `0.5` for `visible: 'legendonly'` entries, else `1` (plotly `g.traces` opacity). */
    opacity: number;
    /** The trace's `opacity`, applied to the symbol (plotly `g.layers` opacity). */
    symbolOpacity: number;
    /** Text anchor point (`text-anchor: start`), absolute. */
    text: {
        x: number;
        y: number;
        lines: string[];
    };
    /** A scatter's fill, under its line. */
    fill: {
        x: number;
        y: number;
        width: number;
        height: number;
        color: string;
    } | null;
    line: {
        x1: number;
        x2: number;
        y: number;
        color: string;
        width: number;
        dasharray: string;
    } | null;
    /** `lineWidth` 0: no outline. */
    marker: {
        x: number;
        y: number;
        r: number;
        symbol: MarkerSymbol;
        color: string;
        opacity: number;
        lineColor: string;
        lineWidth: number;
    } | null;
    bar: {
        x: number;
        y: number;
        width: number;
        height: number;
        fill: string;
        pattern: PatternScene | null;
        stroke: string | null;
        strokeWidth: number;
    } | null;
    /** plotly's "Aa", for a scatter with labels and nothing else. */
    sample: {
        x: number;
        y: number;
        anchor: 'start' | 'middle' | 'end';
        lines: string[];
        font: {
            family: string;
            size: number;
            color: string;
            shadow?: string;
        };
    } | null;
    /** Hover/click target (plotly's `legendtoggle` rect), absolute. */
    hit: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
    /** A custom item (`legendItemSize`): its entry, and its box (absolute), drawn in place of the symbol and text
     *  (which are then empty). */
    custom: {
        entry: LegendEntry;
        x: number;
        y: number;
        width: number;
        height: number;
    } | null;
    /** `legend.placement: 'x'`: the line from its symbol (`y1`) down to the plot (`y2`), at its x */
    pole: {
        x: number;
        y1: number;
        y2: number;
        color: string;
    } | null;
    /** `legendButtons`, in place of the symbol (which is then empty): each button's left edge (flipped, mirrored: the first
     *  rightmost), their top (absolute), size, and the item's color (its symbol's) */
    buttons: {
        xs: number[];
        y: number;
        size: number;
        color: string;
    } | null;
    /** `legend.placement: 'x'`, near the right end: its text first, its symbol after; `edge`, the x between them (where
     *  its label's hit region ends and its swatch's starts) */
    flipped: {
        edge: number;
    } | null;
}
export interface LegendScene {
    /** Legend box: plotly `legend` translate + `_width` / `_effHeight`. */
    x: number;
    y: number;
    width: number;
    height: number;
    bg: {
        x: number;
        y: number;
        width: number;
        height: number;
        fill: string;
        stroke: string;
        strokeWidth: number;
    };
    font: {
        family: string;
        size: number;
        color: string;
    };
    items: LegendItemScene[];
    /** When the items don't all fit (`maxheight`). */
    scroll: LegendScroll | null;
    /** `placement: 'x'`: each item's tier and flip, for the next layout (`LayoutSceneOpts.legendStrip`) */
    strip?: StripTier[];
    /** `placement: 'x'`: how many tiers it's tall (`LayoutSceneOpts.legendStripTiers`, zoomed) */
    tiers?: number;
}
interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}
export interface LegendScroll {
    /** How far the items scroll, px. */
    max: number;
    /** The visible part. */
    clip: Rect;
    /** The scrollbar at the top, and how far it moves. */
    bar: Rect;
    barMax: number;
    /** `legend.scrollstart: 'end'` (pltly's): scrolled to the end until scrolled by hand. */
    startAtEnd: boolean;
}
type XAnchor = 'left' | 'center' | 'right';
type YAnchor = 'top' | 'middle' | 'bottom';
export interface ResolvedLegend {
    /** pltly's `'x'`: a strip over the plot, each item over its x (`legendx`) */
    placement: 'box' | 'x';
    orientation: 'v' | 'h';
    x: number;
    y: number;
    /** `'paper'`: `x` / `y` are plot-area fractions; `'container'`: figure fractions. */
    xref: 'paper' | 'container';
    yref: 'paper' | 'container';
    xanchor: XAnchor;
    yanchor: YAnchor;
    grouped: boolean;
    font: {
        family: string;
        size: number;
        color: string;
    };
    bgcolor: string;
    bordercolor: string;
    borderwidth: number;
    maxheight: number | undefined;
    overflow: 'scroll' | 'shrink';
    scrollstart: 'start' | 'end';
    entrywidth: number | undefined;
    entrywidthmode: 'pixels' | 'fraction';
    /** The symbols' slot (plotly's, at least 30; pltly's, down to `MIN_LEGEND_ITEM_WIDTH`). */
    itemwidth: number;
    /** `legendButtons`, in the symbols' slot (which is then as wide as they are) */
    buttons: LegendButtonsLayout | null;
    /** pltly's: px from each entry's drawn symbol to its text; `undefined`: plotly's text position. */
    itemtextgap: number | undefined;
    /** pltly's, for horizontal legends: `'balanced'` spreads entries evenly over the rows, `'fill'` also spreads
     *  each row across the legend's width; `undefined`: plotly's rows. */
    rows: 'balanced' | 'fill' | undefined;
    tracegroupgap: number;
    /** Entries in draw order, grouped (plotly `legendData`). */
    groups: LegendTraceInput[][];
}
/** plotly: plots.ts `supplyDataDefaults` — unnamed traces are called `trace <index>`. */
export declare function traceName(name: string | undefined, index: number): string;
/** Whether plotly draws a legend (defaults.ts#groupDefaults: `legend.visible`, and the `showlegend` default). */
export declare function showsLegend(data: readonly Trace[], layout: Layout): boolean;
/** plotly: defaults.ts#groupDefaults — `traceorder`, defaulting to `reversed` for stacked bars and
 *  `grouped` with any legendgroup. */
export declare function legendTraceorder(inputs: readonly LegendTraceInput[], legend: LegendLayout, barmode: string): string;
/**
 * plotly: get_legend_data.ts — entries grouped by legendgroup (when `grouped`), groups sorted by
 * their min `legendrank`, entries by `legendrank`; `reversed` reverses each group's entries, not the groups' order
 * (all entries, when they make one group: not `grouped`, or no legendgroups).
 */
export declare function legendGroups<T extends {
    legendgroup: string;
    legendrank: number;
}>(entries: readonly T[], traceorder: string): T[][];
/** plotly: defaults.ts#groupDefaults + get_legend_data.ts. */
export declare function resolveLegend(inputs: readonly LegendTraceInput[], legend: LegendLayout, opts: {
    font: {
        family: string;
        size: number;
        color: string;
    };
    paperBg: string;
    borderDefault: string;
    barmode: string;
    buttons?: LegendButtonsLayout;
}): ResolvedLegend;
export interface LegendLayoutResult {
    scene: LegendScene;
    /** A paper-referenced legend's margin push. */
    push: MarginPush | null;
    /** A container-referenced one's reserved margin, on one side. */
    reserved: Partial<Margins> | null;
}
/**
 * Lay the legend out against plot size `gs` (plotly draws it with the margins current at draw time;
 * see `layoutWithLegend`).
 */
export declare function layoutLegend(L: ResolvedLegend, gs: PlotSize, size: {
    width: number;
    height: number;
}, autoexpand: boolean, measure: MeasureText, itemSize?: LegendItemSize, 
/** `placement: 'x'`: an item's x, in px (absolute); `null`, none; `'off'`, off its axis's range (it's left out) */
at?: (t: LegendTraceInput) => number | null | 'off', 
/** `placement: 'x'`: the last layout's tiers and flips (`scene.legend.strip`), kept while they still work */
prior?: readonly StripTier[], 
/** `placement: 'x'`: at least this many tiers tall (the unzoomed strip's, while zoomed: the plot doesn't move) */
minTiers?: number): LegendLayoutResult;
/** Where an item's pole meets it, from its origin: `at` (x), `drawn` and `end` (where its symbol starts and ends:
 *  nothing left of it is drawn, and a pole moved along it still meets it), `top` (y, from its row's middle), and its
 *  color (the symbol's) */
export interface PoleGeometry {
    at: number;
    drawn: number;
    end: number;
    top: number;
    color: string;
}
export declare function poleGeometry(t: LegendTraceInput, custom: {
    width: number;
    height: number;
} | null, iw: number): PoleGeometry;
/** An item in the strip: its box (`left`–`right`), what's drawn of it (`drawn`: nothing outside), its pole's x (`null`:
 *  none), its tier (0: nearest the plot), and whether it's `flip`ped (its text first, its symbol after, the pole at the
 *  symbol's right end) */
export interface StripSlot {
    left: number;
    right: number;
    drawn: [number, number];
    pole: number | null;
    poleTop: number;
    poleColor: string;
    tier: number;
    flip: boolean;
}
type StripItem = {
    width: number;
    x: number | null;
    pole: PoleGeometry;
};
type StripBounds = {
    lo: number;
    hi: number;
    gap: number;
    start: number;
    fromRight: boolean;
};
/** An item's tier and flip in the strip, by its name: `LegendScene.strip`, for the next layout */
export interface StripTier {
    name: string;
    tier: number;
    flip: boolean;
}
/**
 * `legend.placement: 'x'`: each item's tier and box, in `items`' order.
 *
 * An item with an x stands over it, its symbol's left end at it (or, flipped, its right end), its pole down from
 * there. Each goes in the lowest tier where (a) it overlaps no item (within `gap`), (b) no pole from a higher tier
 * passes through what's drawn of it, and (c) its own pole passes through nothing drawn below it; where no tier has
 * all three (a crossing), the lowest with (a) and (b). Unflipped items go right to left, then flipped ones left to
 * right: each drawn from its pole away from those placed, the poles placed later clear them, so crossings come only
 * where items meet head on, or where one doesn't fit and moves to.
 *
 * An item that doesn't fit on its side of its x moves in from the end; where its pole then misses its symbol (through
 * its text, or off its end), that's a crossing too.
 *
 * Which items flip: with up to `STRIP_SEARCH` items, every choice; with more, each split, those left of it unflipped
 * and the rest flipped. The layout kept has the fewest crossings, then tiers, then flips. Items without an x then go
 * from `start` (or, `fromRight`, up to it), each in the lowest tier where (a) and (b) leave room.
 *
 * `prior`: each item's tier and flip in the last layout. Where every item with an x has one, and they still give a
 * layout with (a) (an empty tier closed up), with no more crossings or tiers than the search's, it stands: an x that
 * moves a little doesn't swap items' tiers.
 */
export declare function stripTiers(items: readonly StripItem[], b: StripBounds, prior?: readonly ({
    tier: number;
    flip: boolean;
} | undefined)[]): StripSlot[];
export declare function legendSymbol(t: LegendTraceInput, ox: number, oy: number, barColor?: string, iw?: number): Pick<LegendItemScene, 'fill' | 'line' | 'marker' | 'bar' | 'sample'>;
/** The `trace` of the legend's "Hide all" / "Show all" entry (`legend.showall`) */
export declare const SHOW_ALL_TRACE = -1;
/** A shape's legend item's `trace` (`layout.shapes[i].showlegend`): below `SHOW_ALL_TRACE`, so never a trace's */
export declare const shapeItemTrace: (i: number) => number;
/** The shape an item is (its index in `layout.shapes`), if it's a shape's */
export declare const itemShape: (trace: number) => number | null;
/** A shape's legend item (plotly's): a line shape's line, else a square in its fill, outlined in its line (plotly
 *  draws a path's as a hexagon) */
export declare function shapeLegendInput(s: ShapeLayout, i: number, dfltLineColor: string): LegendTraceInput | null;
/** The legend items of `layout.shapes` */
export declare const shapeLegendInputs: (shapes: readonly ShapeLayout[] | undefined, dfltLineColor: string) => LegendTraceInput[];
/** The legend symbol/visibility inputs for a trace (plotly `supplyDefaults` subset). */
export declare function legendInput(t: Trace, index: number, r: {
    kind: 'scatter' | 'bar';
    hasLines?: boolean;
    hasMarkers?: boolean;
    lineColor?: string;
    lineWidth?: number;
    dash?: string;
    markerColor?: string;
    markerSize?: number;
    markerOpacity?: number;
    markerLineColor?: string;
    markerLineWidth?: number;
    markerSymbol?: MarkerSymbol;
    textSample?: LegendTraceInput['textSample'];
    fill?: string | null;
    fillsToNext?: boolean;
    color?: string | string[];
    pattern?: PatternLayout;
    barLineColor?: string;
    barLineWidth?: number;
}): LegendTraceInput | null;
