export interface Rgba {
    r: number;
    g: number;
    b: number;
    a: number;
}
/** plotly: src/components/color/attributes.ts */
export declare const DEFAULT_LINE = "#444";
/** plotly: components/shapes/defaults.ts sets no default `line.color`, which paints as black. */
export declare const SHAPE_LINE = "#000";
export declare const BACKGROUND = "#fff";
export declare const LIGHT_FRACTION: number;
export declare function parseColor(c: string): Rgba | null;
/** tinycolor2 `toRgbString`. */
export declare function toRgbString({ r, g, b, a }: Rgba): string;
/** tinycolor2 `mix(c1, c2, amount)`: `amount`% of the way from `c1` to `c2`, alpha included. */
export declare function mix(c1: Rgba, c2: Rgba, amount: number): Rgba;
/**
 * Apparent color of `front` over `back` (itself over white if translucent).
 * plotly: src/components/color/index.ts#combine.
 */
export declare function combine(front: Rgba, back?: Rgba): Rgba;
/** plotly: color/index.ts#opacity — alpha of a color string; unparseable (named) colors count as opaque. */
export declare function opacity(c: string | undefined): number;
/** plotly: color/index.ts#addOpacity (tinycolor's rounded RGB; unparseable colors count as black). */
export declare function addOpacity(c: string, op: number): string;
/** A color string's RGBA; unparseable (named) colors count as black. */
export declare function rgbOf(c: string): Rgba;
/** A `textfont.shadow` as CSS `text-shadow` (plotly drawing#font): `'auto'` is a 1px outline in the text color's
 *  `contrast` (svg_text_utils#makeTextShadow), `'none'` / unset none, else the CSS as given. */
export declare function textShadow(shadow: string | undefined, color: string): string | undefined;
/** plotly: color/index.ts#contrast (no lighten/darken amounts): white on dark (tinycolor `isDark`:
 *  perceived brightness < 128), `#444` on light. */
export declare function contrast(c: string): string;
/** tinycolor's `getLuminance` (WCAG relative luminance, alpha ignored), as plotly picks its zoom box's shade by.
 *  A CSS hook (`var(--x, fallback)`) reads its fallback; an unreadable color, 0. */
export declare function luminance(c: string): number;
/** WCAG contrast ratio (1–21) between two colors, each over white where translucent */
export declare function contrastRatio(a: string, b: string): number;
/** Text that reads on a background (WCAG AA, 4.5:1): the first of `prefer` that does, else plotly's `contrast` pick
 *  (`#444` or white) if it does, else black or white, whichever reads better */
export declare function readableText(bg: string, prefer?: readonly (string | undefined)[]): string;
