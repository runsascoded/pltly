/**
 * What measuring text needs from a TTF / OTF file: each character's glyph, advance widths, kerning, and the
 * line's ascent and descent, all in font units. Reads the tables in place, as they're asked for.
 * Format: https://learn.microsoft.com/typography/opentype/spec/
 */
export interface SfntFont {
    unitsPerEm: number;
    /** Above and below the baseline (both positive). */
    ascent: number;
    descent: number;
    /** A code point's glyph; 0 (`.notdef`) if the font has none. */
    glyph: (codePoint: number) => number;
    advance: (glyph: number) => number;
    /** Added to `left`'s advance when `right` follows it. */
    kern: (left: number, right: number) => number;
    /** How far a glyph's outline reaches above and below the baseline (`null`: it has none, e.g. a space).
     *  TrueType outlines (`glyf`) only: absent for CFF fonts. */
    bounds?: (glyph: number) => {
        yMin: number;
        yMax: number;
    } | null;
}
/** Parses a TTF or OTF file (not WOFF / WOFF2, nor a collection). */
export declare function parseSfnt(data: ArrayBuffer | Uint8Array): SfntFont;
