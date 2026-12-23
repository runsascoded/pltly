/**
 * Hover label text and geometry (pure): a `HoverResult` → positioned boxes, texts and spike lines,
 * in absolute SVG pixels. Text widths come from the injected `measureText` (plus the font's
 * ascent/descent: plotly measures hover text with `getBoundingClientRect`, which spans
 * `baseline − ascent … baseline + descent` per line).
 *
 * Provenance (tripwire rule; paths in the `runsascoded/plotly.js` fork's `src/`):
 * - `components/fx/hover.ts#getHoverLabelText`: common-label elision, `(x, y)` pairs, text lines,
 *   name truncation (`plainText` + `namelength`), `hovertemplate` + `<extra>` extraction.
 * - `components/fx/hover.ts#createHoverText`: unified box = the legend drawn as a hover (a mock
 *   legend: title = the common x/y label, font/bg/border from `hoverlabel`, `borderwidth` 1,
 *   `tracegroupgap` 7, the main legend's `traceorder`, entries sorted by trace index), its
 *   placement (`pointWon`, right/left/top/bottom flips, paper clamping); per-point labels (colors via
 *   `Color.combine`/`contrast`, name box, `anchor` start/end/middle flips, `txTotalWidth`); the `x`
 *   common axis label (arrow path, `tooltipMidX` clamping).
 * - `components/legend/draw.ts#computeTextDimensions` / `#computeLegendDimensions` (vertical,
 *   grouped, with a top title) and `legend/style.ts` (symbols, via `legend.ts#legendSymbol`), as the
 *   unified box uses them.
 * - `components/fx/hover.ts#hoverAvoidOverlaps` (verbatim group/push/constrain loop, axis-label
 *   avoidance), `#getHoverLabelOffsets`, `#getTextShiftX`, `#alignHoverText` (paths, text and name
 *   positions, `hoverlabel.align`).
 * - `components/fx/hover.ts#createSpikelines`, `plots/cartesian/axes.ts#getPxPosition`,
 *   `components/color/index.ts` (`combine`, `contrast`, `addOpacity`), tinycolor2 `readability`.
 * - constants: `components/fx/constants.ts` (`HOVERARROWSIZE` 6, `HOVERTEXTPAD` 3, font 13px Arial),
 *   `components/legend/constants.ts` (`itemGap` 5, `titlePad` 2), `constants/alignment.ts`
 *   (`LINE_SPACING` 1.3).
 */
import { type LegendItemScene, type MeasureText } from './legend.js';
import { type HoverModel, type HoverPoint, type HoverResult } from './hover.js';
export interface HoverFont {
    family: string;
    size: number;
    color: string;
    /** CSS `text-shadow` (scatter labels' `textfont.shadow`). */
    shadow?: string;
}
export interface HoverText {
    /** `<text>` x/y (first line's baseline), relative to the containing group. */
    x: number;
    y: number;
    anchor: 'start' | 'middle' | 'end';
    lines: string[];
    font: HoverFont;
}
/** A per-point label (plotly `g.hovertext`). Coordinates relative to `(x, y)`. */
export interface PointLabel {
    trace: number;
    index: number | null;
    /** Group translate (absolute): the label's data anchor. */
    x: number;
    y: number;
    path: string;
    fill: string;
    stroke: string;
    nums: HoverText;
    name: HoverText | null;
    nameRect: {
        x: number;
        y: number;
        width: number;
        height: number;
        fill: string;
    } | null;
}
/** One label beside a box, not tied to a trace (annotation `hovertext`). */
export type LoneLabel = Pick<PointLabel, 'x' | 'y' | 'path' | 'fill' | 'stroke'> & {
    text: HoverText;
};
/** The `x` mode's common axis label (plotly `g.axistext`). Coordinates relative to `(x, y)`. */
export interface CommonLabel {
    x: number;
    y: number;
    path: string;
    fill: string;
    stroke: string;
    text: HoverText;
}
/** Unified hover box (plotly's `g.legend` in the hover layer). Coordinates relative to `(x, y)`. */
export interface UnifiedBox {
    x: number;
    y: number;
    bg: {
        x: number;
        y: number;
        width: number;
        height: number;
        fill: string;
        stroke: string;
        strokeWidth: number;
    };
    title: HoverText | null;
    items: {
        trace: number;
        /** Item origin (row's left edge, vertical center), relative. */
        x: number;
        y: number;
        text: HoverText;
        symbol: Pick<LegendItemScene, 'fill' | 'line' | 'marker' | 'bar' | 'sample'>;
        symbolOpacity: number;
    }[];
}
export type SpikeMark = {
    kind: 'line';
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    stroke: string;
    width: number;
    dasharray: string | null;
} | {
    kind: 'circle';
    cx: number;
    cy: number;
    r: number;
    fill: string;
};
export interface HoverScene {
    unified: UnifiedBox | null;
    labels: PointLabel[];
    common: CommonLabel | null;
    /** In plotly's DOM order (inserted as first children: last-drawn first). */
    spikes: SpikeMark[];
}
/**
 * plotly: fx/hover.ts#getHoverLabelText. `removeIfEmpty` is plotly's `g` argument (per-point
 * labels): an empty text and name drop the label.
 */
export declare function labelTexts(d: HoverPoint, showCommonLabel: boolean, mode: string, t0: string | undefined, removeIfEmpty: boolean): {
    text: string;
    name: string;
    removed: boolean;
};
export interface HoverLabelOpts {
    /** Top of the `'x unified'` box (not in plotly, which places it by the points). */
    unifiedHoverY?: number;
}
/**
 * Hover label layout for `result`. `measure` supplies text widths and font metrics (see
 * `measure.ts`).
 */
export declare function hoverLabels(result: HoverResult, model: HoverModel, measure: MeasureText, opts?: HoverLabelOpts): HoverScene;
/** plotly: fx/hover.ts#loneHover — a label for the box from `x0` to `x1`, centered on `y`. */
export declare function loneLabel({ x0, x1, y, text, fill, stroke, font }: {
    x0: number;
    x1: number;
    y: number;
    text: string;
    fill: string;
    stroke: string;
    font?: Partial<HoverFont>;
}, outerWidth: number, measure: MeasureText): LoneLabel;
