/**
 * Color scale utilities for multi-trace plots.
 * Includes built-in dark-mode-adjusted scales.
 */
export type ColorStop = [number, string];
export type ColorScale = ColorStop[];
/** Linearly interpolate between two hex colors */
export declare function lerpColor(a: string, b: string, t: number): string;
/** Get a color at position t ∈ [0, 1] from a color scale */
export declare function getColorAt(scale: ColorScale, t: number): string;
/** Get n evenly-spaced colors from a color scale */
export declare function getColors(scale: ColorScale, n: number): string[];
export declare const INFERNO: ColorScale;
export declare const VIRIDIS: ColorScale;
export declare const PLASMA: ColorScale;
export declare const GRAYSCALE: ColorScale;
export declare const BLUE_ORANGE: ColorScale;
//# sourceMappingURL=colorscale.d.ts.map