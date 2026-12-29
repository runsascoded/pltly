/**
 * Text measurement for the SVG backend's legend, hover-label, tick-label and title layout, and for pies. plotly measures text with `Drawing.bBox` (the text's
 * `getBoundingClientRect` in a hidden tester `<svg>`, `components/drawing/index.ts#bBox`); we use a
 * canvas 2D context's `measureText` with the same font, which agrees with it to within sub-pixel
 * shaping/rounding differences.
 */
/** Text measurement: `width` of `text` (one line) in `font`. (`height` is informational; plotly
 *  sizes legend rows from the font size, not measured height.) Hover labels also need the font's
 *  `ascent`/`descent` (an SVG text box spans baseline − ascent to baseline + descent per line);
 *  without them, `0.8·size` / `0.2·size`. */
/** `ascent` / `descent`: the font's line, above and below the baseline. `inkAscent` / `inkDescent`: how far this
 *  text's glyphs reach (canvas `actualBoundingBox*`), where known. */
export type MeasureText = (text: string, font: {
    family: string;
    size: number;
    weight?: 'bold';
}) => {
    width: number;
    height: number;
    ascent?: number;
    descent?: number;
    inkAscent?: number;
    inkDescent?: number;
};
/** For `useSyncExternalStore`: fonts that finish loading (`fontsVersion` after each) */
export declare function subscribeFonts(listener: () => void): () => void;
export declare const getFontsVersion: () => number;
/** On a server: no fonts load */
export declare const serverFontsVersion: () => number;
/** Canvas `measureText` (browser only), cached by font + text. `height` is `size` (plotly sizes
 *  legend rows from the font size); `ascent`/`descent` are the font's (`fontBoundingBox*`), which is
 *  what an SVG `<text>`'s bounding box spans per line (plotly measures hover labels that way). */
export declare const canvasMeasureText: MeasureText;
/** `canvasMeasureText` in a browser; elsewhere, a function that throws (pass `measureText`). */
export declare function defaultMeasureText(): MeasureText;
