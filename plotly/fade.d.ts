/**
 * HSL-based color fading for inactive traces.
 * Reduces saturation and shifts lightness toward a neutral midpoint.
 */
export interface FadeOptions {
    /** When provided, return rgba(r, g, b, opacity) instead of HSL-desaturated hex */
    opacity?: number;
}
/** Desaturate + fade color for inactive traces.
 *  Dark/saturated colors: HSL desaturation (s→30, l→50).
 *  Light colors (L > 70): opacity fade to avoid HSL producing wrong tints. */
export declare function fadeColor(hex: string, opts?: FadeOptions): string;
/** Blend a hex color toward white. `factor` controls how far: 0 = original, 1 = white. Default 0.4. */
export declare function lightenColor(hex: string, factor?: number): string;
//# sourceMappingURL=fade.d.ts.map