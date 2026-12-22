import type { Layout } from 'plotly.js';
import type { PlotTheme } from '../core/theme.js';
export { DARK_THEME, LIGHT_THEME, type PlotTheme } from '../core/theme.js';
/** Returns Plotly layout properties for the given theme.
 *  Uses transparent backgrounds by default — the host app's background shows through. */
export declare function themedLayout(theme: PlotTheme): Partial<Layout>;
