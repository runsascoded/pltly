/** Text measurement from font files, for laying out charts outside a browser (`layoutScene`'s `measureText`). */
import type { MeasureText } from './legend.js';
/** One font file: a family at one weight. */
export interface FontFile {
    family: string;
    /** CSS weight (default 400). */
    weight?: number;
    /** TTF or OTF (not WOFF). */
    data: ArrayBuffer | Uint8Array;
}
/**
 * A `MeasureText` from the font files the chart will be drawn with, so layout and drawing agree. Text is set in the
 * first of its CSS families that has a file here (else the first file's), at the closest weight, with kerning. No
 * ligatures or other substitutions, which numbers and Latin labels seldom have. A character the font lacks is as
 * wide as its "missing" glyph, though the rasterizer may draw it from another font: give it fonts that cover the text.
 */
export declare function fontMeasureText(files: readonly FontFile[]): MeasureText;
