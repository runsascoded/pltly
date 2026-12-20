import type { MeasureText } from './legend';
import type { BarTrace } from './schema';
export interface BarTextFont {
    family: string;
    size: number;
    color: string;
}
/** A bar's label: drawn at `(0, 0)`, `text-anchor: middle`, under
 *  `translate(x, y) scale(scale) rotate(angle, cx, cy)`. */
export interface BarText {
    /** Index into the trace's data arrays. */
    i: number;
    position: 'inside' | 'outside';
    lines: string[];
    font: BarTextFont;
    x: number;
    y: number;
    scale: number;
    angle: number;
    /** The label's own center, before the transform. */
    cx: number;
    cy: number;
}
/** A bar in pixels, as drawn: position-axis edges and size-axis base → end (`y1 < y0` for a vertical
 *  bar pointing up). */
export interface BarBox {
    x0: number;
    x1: number;
    y0: number;
    y1: number;
}
export interface BarTextArgs {
    i: number;
    box: BarBox;
    isHorizontal: boolean;
    /** Zero-size or missing bars: `'inside'` / `'auto'` labels aren't drawn. */
    isBlank: boolean;
    /** Nothing is stacked beyond this bar. Other bars' `'outside'` labels go inside. */
    outmost: boolean;
    barColor: string;
    /** Position / size values formatted for their axes (`%{x}` / `%{y}` without a format). */
    labels: () => {
        pos: string;
        size: string;
    };
    pos: number | undefined;
    size: number | undefined;
}
/** Whether `t` can have labels at all (plotly's default `textposition` is `'auto'`). */
export declare const hasBarText: (t: BarTrace) => boolean;
export declare function barText(t: BarTrace, args: BarTextArgs, layoutFont: BarTextFont, measure: MeasureText): BarText | null;
