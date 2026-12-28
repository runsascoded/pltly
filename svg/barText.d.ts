import type { MeasureText } from './legend.js';
import type { BarTrace, UniformText } from './schema.js';
export interface BarTextFont {
    family: string;
    size: number;
    color: string;
    /** CSS `text-shadow` (`textfont.shadow`). */
    shadow?: string;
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
    /** From the point the label keeps at any `scale` (by its bar's edge, or center) to its center, per unit of `scale`. */
    dx: number;
    dy: number;
    /** Its box before the transform, as fitted (glyphs' height, with `bartextpad: 'scaled'`): `barTextBox`. */
    width: number;
    height: number;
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
    /** `layout.bartextpad: 'scaled'`: a tenth of a thin bar's thickness for padding, and labels fitted by their
     *  glyphs' height (where the measure gives it), not their line's. */
    scaledPad?: boolean;
    /** `layout.barautoangle`: the turn `textangle: 'auto'` gives an inside label that fits better turned (default
     *  `90`, plotly's). */
    autoAngle?: 90 | -90;
}
/** Whether `t` can have labels at all (plotly's default `textposition` is `'auto'`). */
export declare const hasBarText: (t: BarTrace) => boolean;
export declare function barText(t: BarTrace, args: BarTextArgs, layoutFont: BarTextFont, measure: MeasureText, minSize?: number): BarText | null;
/** Where a label shows, in pixels: its box, scaled and turned as drawn (`BarLabel`'s transform), for overlap checks. */
export declare function barTextBox({ x, y, scale, angle, cy, width, height }: BarText): {
    left: number;
    right: number;
    top: number;
    bottom: number;
};
/**
 * `layout.uniformtext`: labels at the size of the smallest in their `scope` (all bar traces', their trace's, or
 * their own). Labels that had to shrink below `minsize` to fit don't count; they're dropped (`'hide'`), or drawn
 * at their scope's size anyway (`'show'`; `minsize` when no label of it fits).
 */
export declare function uniformBarTexts(traces: readonly BarText[][], { mode, minsize, scope }: UniformText): BarText[][];
/** A label drawn at another `scale`, keeping the point it keeps at any (by its bar's edge, or center). */
export declare function rescaled(t: BarText, scale: number): BarText;
/** `layout.bartextminsize`: a label's smaller sizes, from its own down to `minsize` px, in 0.5px steps. */
export declare function shrunkBarTexts(t: BarText, minsize: number): BarText[];
