import { opacity } from '../core/color.js';
export { DARK_THEME, LIGHT_THEME } from '../core/theme.js';
/** Returns Plotly layout properties for the given theme.
 *  Uses transparent backgrounds by default — the host app's background shows through. */
export function themedLayout(theme) {
    return {
        paper_bgcolor: 'transparent',
        plot_bgcolor: 'transparent',
        font: { color: theme.font },
        xaxis: {
            gridcolor: theme.grid,
            linecolor: theme.grid,
            zerolinecolor: theme.grid,
        },
        yaxis: {
            gridcolor: theme.grid,
            linecolor: theme.grid,
            zerolinecolor: theme.grid,
        },
    };
}
/**
 * A layout's unified hover box on the theme's background, where it would otherwise be white: plotly draws the box on
 * `hoverlabel.bgcolor`, else the legend's background over the paper's over white, so on `themedLayout`'s transparent
 * paper it's white, under the dark theme's light text. A layout with its own `hoverlabel.bgcolor`, an opaque paper
 * or legend, or no unified hover keeps its box. Both backends' `<Plot>` apply it after the app's layout.
 */
export function themedHoverLabel(layout, theme) {
    const { hovermode, hoverlabel, paper_bgcolor, legend } = layout;
    if (hovermode !== 'x unified' && hovermode !== 'y unified')
        return layout;
    if (hoverlabel?.bgcolor || paper_bgcolor === undefined || opacity(paper_bgcolor) > 0 || opacity(legend?.bgcolor) > 0)
        return layout;
    return { ...layout, hoverlabel: { ...hoverlabel, bgcolor: theme.bg } };
}
