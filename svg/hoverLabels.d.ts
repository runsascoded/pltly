import { type LegendItemScene, type MeasureText } from './legend';
import { type HoverModel, type HoverPoint, type HoverResult } from './hover';
export interface HoverFont {
    family: string;
    size: number;
    color: string;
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
    index: number;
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
        symbol: Pick<LegendItemScene, 'line' | 'marker' | 'bar'>;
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
export declare function splitLines(text: string): string[];
/** plotly: lib/svg_text_utils.ts#plainText — truncate to `len` visible chars (tags don't count). */
export declare function plainText(str: string, len: number): string;
/** plotly: lib/index.ts#templateFormatString, as `hovertemplateString` calls it. */
export declare function hovertemplateString(template: string, data: Record<string, unknown>, labels: Record<string, unknown>): string;
/**
 * plotly: fx/hover.ts#getHoverLabelText. `removeIfEmpty` is plotly's `g` argument (per-point
 * labels): an empty text and name drop the label.
 */
export declare function labelTexts(d: HoverPoint, showCommonLabel: boolean, mode: string, t0: string | undefined, removeIfEmpty: boolean): {
    text: string;
    name: string;
    removed: boolean;
};
/**
 * Hover label layout for `result`. `measure` supplies text widths and font metrics (see
 * `measure.ts`).
 */
export declare function hoverLabels(result: HoverResult, model: HoverModel, measure: MeasureText): HoverScene;
