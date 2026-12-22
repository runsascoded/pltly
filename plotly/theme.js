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
