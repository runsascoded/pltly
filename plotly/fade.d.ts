/**
 * HSL-based color fading for inactive traces.
 * Reduces saturation and shifts lightness toward a neutral midpoint.
 */
export interface FadeOptions {
    /** When provided, return rgba(r, g, b, opacity) instead of HSL-desaturated hex */
    opacity?: number;
}
/** Desaturate + fade color for inactive traces: saturation → 30%, lightness → 50% */
export declare function fadeColor(hex: string, opts?: FadeOptions): string;
//# sourceMappingURL=fade.d.ts.map