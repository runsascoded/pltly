/**
 * Plot icons, as shapes: a mode's (every series drawn), and solo / highlight's in each mode (series `a`
 * alone, or with the others faded). Plain data; `SeriesIcon` (`pltly/react`) draws them, `iconSvg` gives
 * markup for pages without React.
 */
import type { PlotMode } from './plot-modes.js';
/** What it shows: every series (the mode's icon), series `a` alone, or `a` with the others faded. */
export type IconShow = 'all' | 'solo' | 'highlight';
/** `a` is the clicked series; `b`, `c` the others. */
export type IconSeries = 'a' | 'b' | 'c';
export type IconShape = {
    kind: 'rect';
    s: IconSeries;
    x: number;
    y: number;
    w: number;
    h: number;
    faded: boolean;
} | {
    kind: 'line';
    s: IconSeries;
    points: [number, number][];
    width: number;
    faded: boolean;
};
export declare const ICON_W = 20;
export declare const ICON_H = 16;
/** Faded series' opacity in icons (lighter than `FADE_OPACITY` would vanish at this size). */
export declare const ICON_FADE = 0.5;
/** Default series colors: the first three of plotly's `plotly` template. */
export declare const ICON_COLORS: Record<IconSeries, string>;
/** How icons are colored: as series (these colors, or `ICON_COLORS`), or `'mono'`: the text color, the clicked series
 *  solid and the others lighter. */
export type IconColors = Record<IconSeries, string> | 'mono';
/** `'mono'`'s opacities per series (before the fade). */
export declare const MONO_OPACITY: Record<IconSeries, number>;
export declare function iconShapes(mode: PlotMode, show: IconShow): IconShape[];
/** `shapes` as SVG markup (for pages outside the app); `fill(s)` colors each series. */
export declare function iconSvg(shapes: IconShape[], fill: (s: IconSeries) => string, scale?: number): string;
