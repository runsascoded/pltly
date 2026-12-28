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
/**
 * A layout's unified hover box on the theme's background, where it would otherwise be white: plotly draws the box on
 * `hoverlabel.bgcolor`, else the legend's background over the paper's over white, so on `themedLayout`'s transparent
 * paper it's white, under the dark theme's light text. A layout with its own `hoverlabel.bgcolor`, an opaque paper
 * or legend, or no unified hover keeps its box. Both backends' `<Plot>` apply it after the app's layout.
 */
export declare function themedHoverLabel<L>(layout: L, theme: PlotTheme): L;
