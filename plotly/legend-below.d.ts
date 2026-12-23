export interface LegendRowsOpts {
    /** Names' px widths in the legend's font; default 5.7px per character (11px Open Sans). */
    measure?: (name: string) => number;
}
/** Rows plotly's horizontal legend takes for `names` across `width` px (the plot area's, for a centered legend):
 *  one if every item fits, else equal columns as wide as the widest item. */
export declare function legendRows(names: readonly string[], width: number, { measure }?: LegendRowsOpts): number;
export interface LegendBelowOpts extends LegendRowsOpts {
    /** The legend's items. */
    names: readonly string[];
    /** The plot area's px size (`usePlotAreaWidth`). */
    plotWidth: number;
    plotHeight: number;
    /** Px from the plot area to the legend, past the x tick labels. */
    below?: number;
}
/**
 * A centered horizontal legend a fixed `below` px under the plot area, and the bottom margin that holds it.
 * With `layout.height = margin.t + plotHeight + marginB`, the plot area keeps its height however many rows
 * the legend takes. (plotly places legends by fractions of the plot's height, so a fixed `y` drifts away
 * from the tick labels as the plot grows.)
 */
/** `legendBelow`'s legend: a `layout.legend` either backend takes. */
export interface LegendBelowLegend {
    orientation: 'h';
    traceorder: 'normal';
    x: number;
    xanchor: 'center';
    y: number;
    yanchor: 'top';
    font: {
        size: number;
    };
}
export declare function legendBelow({ names, plotWidth, plotHeight, below, measure }: LegendBelowOpts): {
    legend: LegendBelowLegend;
    marginB: number;
};
