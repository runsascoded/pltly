import type { PlotTheme } from '../core/theme.js';
export { DARK_THEME, LIGHT_THEME, type PlotTheme } from '../core/theme.js';
export interface ThemedAxis {
    gridcolor: string;
    linecolor: string;
    zerolinecolor: string;
}
/** `themedLayout`'s keys: a layout either backend takes. */
export interface ThemedLayout {
    paper_bgcolor: string;
    plot_bgcolor: string;
    font: {
        color: string;
    };
    xaxis: ThemedAxis;
    yaxis: ThemedAxis;
}
/** Returns Plotly layout properties for the given theme.
 *  Uses transparent backgrounds by default — the host app's background shows through. */
export declare function themedLayout(theme: PlotTheme): ThemedLayout;
