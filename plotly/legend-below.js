const { ceil, floor, max } = Math;
/** Px per character of the 11px legend font (Open Sans, mixed case). */
const LEGEND_CHAR_PX = 5.7;
/** A horizontal legend item's symbol and padding, before its text (`itemwidth` 30 + 2 × item gap 5). */
const ITEM_PAD_PX = 40;
const ITEM_GAP_PX = 5;
const ROW_PX = 19;
/** Around a legend's rows (2 × 5), and what plotly's automargin keeps below it (up to 12). */
const LEGEND_PAD_PX = 22;
/** Rows plotly's horizontal legend takes for `names` across `width` px (the plot area's, for a centered legend):
 *  one if every item fits, else equal columns as wide as the widest item. */
export function legendRows(names, width, { measure = n => n.length * LEGEND_CHAR_PX } = {}) {
    if (!names.length)
        return 0;
    const widths = names.map(n => ITEM_PAD_PX + measure(n));
    const total = widths.reduce((a, b) => a + b, 0) + (names.length - 1) * ITEM_GAP_PX;
    if (total < width)
        return 1;
    const perRow = max(1, floor((width + ITEM_GAP_PX) / (max(...widths) + ITEM_GAP_PX)));
    return ceil(names.length / perRow);
}
export function legendBelow({ names, plotWidth, plotHeight, below = 26, measure }) {
    const rows = legendRows(names, plotWidth, { measure });
    return {
        legend: {
            orientation: 'h',
            // left to right in trace order (plotly reverses a stacked-bar legend, to mirror the stack)
            traceorder: 'normal',
            x: 0.5, xanchor: 'center',
            y: -below / plotHeight, yanchor: 'top',
            font: { size: 11 },
        },
        marginB: below + (rows && rows * ROW_PX + LEGEND_PAD_PX),
    };
}
