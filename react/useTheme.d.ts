import type { PlotTheme } from '../plotly/theme';
/**
 * Detect dark/light theme from `data-theme` attribute on `<html>` or
 * `prefers-color-scheme` media query. Re-renders on changes.
 */
export declare function useTheme(): {
    isDark: boolean;
    theme: PlotTheme;
};
//# sourceMappingURL=useTheme.d.ts.map