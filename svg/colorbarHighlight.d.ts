/**
 * `colorbar.highlight` (pltly's): a value v on a heatmap's colorbar picks out its cells: those near v, at or above it,
 * or at or below it. Cells match by their color's value (z clamped to the color range), as they're colored. Outside
 * the `heatmap` module: `<SvgPlot>` draws the highlight.
 */
export type ColorbarHighlightMode = 'near' | 'above' | 'below';
/** A colorbar's highlight: which cells a value picks, and `'near'`'s half-width (a fraction of the color range) */
export interface ColorbarHighlight {
    mode: ColorbarHighlightMode;
    band: number;
}
export declare const DEFAULT_HIGHLIGHT_BAND = 0.05;
/** `onColorbarHover`'s event: trace `curveNumber`'s colorbar at value `z`, the values it picks (`range`), and how many
 *  of its cells match (all of them, in view or not) */
export interface ColorbarHoverEvent {
    curveNumber: number;
    z: number;
    range: [number, number];
    cells: number;
}
/** A trace's `colorbar.highlight` / `highlightband`, resolved (`null`: off) */
export declare function colorbarHighlight(opts: {
    highlight?: ColorbarHighlightMode | false;
    highlightband?: number;
}): ColorbarHighlight | null;
/** The values `v` picks, `[lo, hi]`, within the color range `zrange` (`v` clamped to it) */
export declare function highlightRange(v: number, { mode, band }: ColorbarHighlight, zrange: readonly [number, number]): [number, number];
/** Whether a cell of value `z` matches `range`: by its color's value (clamped to `zrange`) */
export declare const highlightMatch: (z: number, [lo, hi]: readonly [number, number], zrange: readonly [number, number]) => boolean;
/** How many of a heatmap's cells match `range`: its `z`, rows of columns (`undefined` where there's no number) */
export declare function highlightCount(z: readonly (readonly (number | undefined)[])[], range: readonly [number, number], zrange: readonly [number, number]): number;
/** The bar's value at pixel `y` (clamped to the bar): `zrange[0]` at its bottom, `zrange[1]` at its top */
export declare function zAtY({ y: top, height }: {
    y: number;
    height: number;
}, [z0, z1]: readonly [number, number], y: number): number;
/** The bar's pixel y of value `z` */
export declare function yOfZ({ y: top, height }: {
    y: number;
    height: number;
}, [z0, z1]: readonly [number, number], z: number): number;
/** A horizontal bar's value at pixel `x` (clamped to the bar): `zrange[0]` at its left end, `zrange[1]` at its right */
export declare function zAtX({ x: left, width }: {
    x: number;
    width: number;
}, [z0, z1]: readonly [number, number], x: number): number;
/** A horizontal bar's pixel x of value `z` */
export declare function xOfZ({ x: left, width }: {
    x: number;
    width: number;
}, [z0, z1]: readonly [number, number], z: number): number;
type Bar = {
    orientation: 'v' | 'h';
    fill: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
    zrange: readonly [number, number];
};
/** A bar's value at a point (its x along a horizontal bar, its y up a vertical one) */
export declare const zAtPoint: (cb: Bar, x: number, y: number) => number;
/** Where value `z` is along a bar: its x (horizontal) or y (vertical) */
export declare const posOfZ: (cb: Bar, z: number) => number;
export {};
