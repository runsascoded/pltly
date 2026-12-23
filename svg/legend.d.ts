import type { MarginPush, PlotSize } from './margins.js';
import { type PatternLayout, type PatternScene } from './pattern.js';
import type { Layout, LegendLayout, Trace } from './schema.js';
import type { MarkerSymbol } from './symbols.js';
/** Text measurement: `width` of `text` (one line) in `font`. (`height` is informational; plotly
 *  sizes legend rows from the font size, not measured height.) Hover labels also need the font's
 *  `ascent`/`descent` (an SVG text box spans baseline − ascent to baseline + descent per line);
 *  without them, `0.8·size` / `0.2·size`. */
/** `ascent` / `descent`: the font's line, above and below the baseline. `inkAscent` / `inkDescent`: how far this
 *  text's glyphs reach (canvas `actualBoundingBox*`), where known. */
export type MeasureText = (text: string, font: {
    family: string;
    size: number;
    weight?: 'bold';
}) => {
    width: number;
    height: number;
    ascent?: number;
    descent?: number;
    inkAscent?: number;
    inkDescent?: number;
};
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
}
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
    orientation: 'v' | 'h';
    x: number;
    y: number;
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
    /** pltly's: px from each entry's drawn symbol to its text; `undefined`: plotly's text position. */
    itemtextgap: number | undefined;
    tracegroupgap: number;
    /** Entries in draw order, grouped (plotly `legendData`). */
    groups: LegendTraceInput[][];
}
/** plotly: plots.ts `supplyDataDefaults` — unnamed traces are called `trace <index>`. */
export declare function traceName(name: string | undefined, index: number): string;
/** Whether plotly draws a legend (defaults.ts#groupDefaults `showlegend` default). */
export declare function showsLegend(data: readonly Trace[], layout: Layout): boolean;
/** plotly: defaults.ts#groupDefaults — `traceorder`, defaulting to `reversed` for stacked bars and
 *  `grouped` with any legendgroup. */
export declare function legendTraceorder(inputs: readonly LegendTraceInput[], legend: LegendLayout, barmode: string): string;
/**
 * plotly: get_legend_data.ts — entries grouped by legendgroup (when `grouped`), groups sorted by
 * their min `legendrank`, entries by `legendrank`, both reversed for `reversed`.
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
}): ResolvedLegend;
export interface LegendLayoutResult {
    scene: LegendScene;
    push: MarginPush;
}
/**
 * Lay the legend out against plot size `gs` (plotly draws it with the margins current at draw time;
 * see `layoutWithLegend`).
 */
export declare function layoutLegend(L: ResolvedLegend, gs: PlotSize, size: {
    width: number;
    height: number;
}, autoexpand: boolean, measure: MeasureText): LegendLayoutResult;
export declare function legendSymbol(t: LegendTraceInput, ox: number, oy: number, barColor?: string, iw?: number): Pick<LegendItemScene, 'fill' | 'line' | 'marker' | 'bar' | 'sample'>;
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
export {};
