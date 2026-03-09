import type { Layout } from 'plotly.js';
export interface PlotTheme {
    bg: string;
    font: string;
    grid: string;
    annFont: string;
    annBg: string;
}
export declare const DARK_THEME: PlotTheme;
export declare const LIGHT_THEME: PlotTheme;
/** Returns Plotly layout properties for the given theme */
export declare function themedLayout(theme: PlotTheme): Partial<Layout>;
//# sourceMappingURL=theme.d.ts.map