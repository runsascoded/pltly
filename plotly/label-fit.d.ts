/** Where value labels fit on bars: across them, along them, or above the ones that stand clear. */
/** Value labels' font px, and the smallest plotly may shrink inside labels to before hiding them. */
export declare const LABEL_FONT = 11;
export declare const LABEL_MIN_FONT = 8;
/** Px plotly keeps between a bar's edges and its text. */
export declare const TEXTPAD = 3;
/** A label's px width at `LABEL_FONT`. */
export declare const labelPx: (text: string) => number;
/** How labels fit inside bars `barPx` wide, at the smallest size plotly may shrink them to: across the bar, along
 *  it (turned 90°), or not at all. */
export declare function insideFit(texts: readonly string[], barPx: number): 'across' | 'along' | null;
/** A bar, in px from the plot area's bottom left: its center, width and height. */
export interface LabeledBar {
    x: number;
    w: number;
    top: number;
}
/**
 * Which `bars` (ordered by `x`) get a label above them (`widths[i]` px wide, `h` tall, `pad` over the bar), tallest
 * bar first: each label must stay within `[xMin, xMax]`, and clear every other bar and every label already placed.
 */
export declare function placeAbove(bars: readonly LabeledBar[], widths: readonly number[], { h, pad, xMin, xMax }: {
    h?: number;
    pad: number;
    xMin: number;
    xMax: number;
}): boolean[];
