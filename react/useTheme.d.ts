import type { PlotTheme } from '../plotly/theme';
export interface UseThemeOptions {
    /** Map PlotTheme property names to CSS custom property names */
    cssVars?: Partial<Record<keyof PlotTheme, string>>;
    /** Static overrides applied on top of the resolved theme */
    overrides?: Partial<PlotTheme>;
    /** Full theme override for dark mode */
    dark?: PlotTheme;
    /** Full theme override for light mode */
    light?: PlotTheme;
}
/**
 * Detect dark/light theme from `data-theme` attribute on `<html>` or
 * `prefers-color-scheme` media query. Re-renders on changes.
 *
 * Optionally accepts CSS variable mappings and/or theme overrides.
 */
export declare function useTheme(opts?: UseThemeOptions): {
    isDark: boolean;
    theme: PlotTheme;
};
//# sourceMappingURL=useTheme.d.ts.map