export const DARK_THEME = {
    bg: '#1a1a2e',
    font: '#e4e4e4',
    grid: '#3a3a5a',
    annFont: '#e4e4e4',
    annBg: 'rgba(26, 26, 46, 0.8)',
};
export const LIGHT_THEME = {
    bg: '#ffffff',
    font: '#212529',
    grid: '#e9ecef',
    annFont: '#212529',
    annBg: 'rgba(255, 255, 255, 0.8)',
};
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
