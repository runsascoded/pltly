import type { MeasureText } from './legend.js';
/** plotly: constants/alignment.ts */
export declare const LINE_SPACING = 1.3;
/** `<sup>` / `<sub>`: their size, their baseline's shift (em of their own size; down is positive), and the shift
 *  back after them (em of the text around them). plotly: svg_text_utils.ts `TAG_STYLES`, `SHIFT_DY`, `RESET_DY`. */
export declare const SHIFT_SIZE = 0.7;
export declare const SHIFT_DY: {
    sup: number;
    sub: number;
};
export declare const RESET_DY: {
    sup: number;
    sub: number;
};
/**
 * Split pseudo-HTML into lines. Each text piece is wrapped in the tags open around it, so every line is
 * balanced (`'a<b>b<br>c</b>'` → `['a<b>b</b>', '<b>c</b>']`); see `lineRuns`.
 */
export declare function splitLines(text: string): string[];
/** A run of one line, and the font changes its tags make (`<b>`; `<sup>` / `<sub>`; a span's `font-size` in px,
 *  `color`, `font-weight`, `font-family`). */
export interface TextRun {
    text: string;
    bold: boolean;
    size?: number;
    color?: string;
    family?: string;
    shift?: 'sup' | 'sub';
}
/** `<span style>`'s CSS declarations, by property. */
export declare function spanStyle(tag: string): Record<string, string>;
/** Text with plotly's entities decoded: `&lt;` `&gt;` `&amp;` `&nbsp;` `&mu;` `&times;` `&plusmn;` `&deg;`, and
 *  numeric ones (`&#946;`, `&#x3b2;`). Others stay as written. */
export declare function convertEntities(text: string): string;
/** The runs of one line from `splitLines`, with their fonts; entities decoded (`convertEntities`). */
export declare function lineRuns(line: string): TextRun[];
/** Measure one line from `splitLines`, each run in its font: as wide as its runs, as tall as the tallest (a
 *  `<sup>`'s reach above the baseline, and a `<sub>`'s below it, raised and lowered with them). */
export declare function measureLine(line: string, font: {
    family: string;
    size: number;
}, measure: MeasureText): ReturnType<MeasureText>;
export interface TextBox {
    width: number;
    height: number;
    ascent: number;
    lines: string[];
    /** How far the glyphs reach above the first baseline, and below the last one (when the measure tells). */
    ink?: {
        ascent: number;
        descent: number;
    };
}
/** SVG bounding box of `text` (lines at `LINE_SPACING` em), from the injected measurement. */
export declare function textBox(text: string, font: {
    family: string;
    size: number;
}, measure: MeasureText): TextBox;
/** plotly: lib/svg_text_utils.ts#plainText — truncate to `len` visible chars (tags don't count). */
export declare function plainText(str: string, len: number): string;
/** plotly: lib/index.ts#templateFormatString, as `hovertemplateString` / `texttemplateString` call it. */
export declare function templateString(template: string, data: Record<string, unknown>, labels: Record<string, unknown>): string;
/**
 * Where a scatter label sits around its point (plotly: drawing#textPointPosition): the offset of its first line's
 * baseline, and its anchor. `markerRadius`: the drawn marker's (0 without markers), which labels stay clear of.
 */
export declare function pointTextOffset(position: string, fontSize: number, markerRadius: number, nLines: number): {
    dx: number;
    dy: number;
    anchor: 'start' | 'middle' | 'end';
};
