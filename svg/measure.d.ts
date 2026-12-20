/**
 * Text measurement for legend, hover-label, tick-label and title layout. plotly measures text with `Drawing.bBox` (the text's
 * `getBoundingClientRect` in a hidden tester `<svg>`, `components/drawing/index.ts#bBox`); we use a
 * canvas 2D context's `measureText` with the same font, which agrees with it to within sub-pixel
 * shaping/rounding differences.
 */
import type { MeasureText } from './legend.js';
/** Canvas `measureText` (browser only), cached by font + text. `height` is `size` (plotly sizes
 *  legend rows from the font size); `ascent`/`descent` are the font's (`fontBoundingBox*`), which is
 *  what an SVG `<text>`'s bounding box spans per line (plotly measures hover labels that way). */
export declare const canvasMeasureText: MeasureText;
/** `canvasMeasureText` in a browser; elsewhere, a function that throws (pass `measureText`). */
export declare function defaultMeasureText(): MeasureText;
