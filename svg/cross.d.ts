/**
 * A heatmap's `hovercross` (pltly's), resolved from its input: which of a cell's row and column it shows, and how
 * (`HoverCrossStyle`). Apart from `hover.ts`, which draws it (`hoverCross`), so the scene resolves it without it.
 */
import type { HoverCrossShow, HoverCrossStyle } from './schema.js';
/** A heatmap's `hovercross`, resolved: which of a cell's row and column it shows, each style's strength (0: off;
 *  `HoverCrossStyle`), the heatmap's gaps (px, along x and y), and a cell's color, by its z */
export interface CrossStyle {
    row: boolean;
    column: boolean;
    fade: number;
    brighten: number;
    widen: number;
    outline: number;
    gap: [number, number];
    color: (z: number) => string;
}
/** `hovercross`'s defaults: `fade` (on unless `false`), and the strength `true` gives `brighten`, `widen`, `outline` */
export declare const CROSS_FADE = 0.25;
export declare const CROSS_BRIGHTEN = 0.15;
export declare const CROSS_WIDEN = 4;
export declare const CROSS_OUTLINE = 1;
/** A heatmap's `hovercross`, resolved (`undefined`: none) */
export declare function crossStyle(input: HoverCrossShow | HoverCrossStyle | undefined, color: (z: number) => string, gap: [number, number]): CrossStyle | undefined;
