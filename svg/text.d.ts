import type { MeasureText } from './legend.js';
/** plotly: constants/alignment.ts */
export declare const LINE_SPACING = 1.3;
/**
 * Split pseudo-HTML into lines. Bold runs stay marked up, balanced within each line
 * (`'a<b>b<br>c</b>'` → `['a<b>b</b>', '<b>c</b>']`); see `lineRuns`.
 */
export declare function splitLines(text: string): string[];
export interface TextRun {
    text: string;
    bold: boolean;
}
/** The bold / regular runs of one line from `splitLines`. */
export declare function lineRuns(line: string): TextRun[];
/** Measure one line from `splitLines`, bold runs included. */
export declare function measureLine(line: string, font: {
    family: string;
    size: number;
}, measure: MeasureText): ReturnType<MeasureText>;
export interface TextBox {
    width: number;
    height: number;
    ascent: number;
    lines: string[];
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
