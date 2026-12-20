import type { LabelMode, PlotMode } from '../core/plot-modes.js';
import { type IconColors, type IconShow } from '../core/series-icons.js';
export interface SeriesIconProps {
    mode: PlotMode;
    /** `'all'` (default): the mode's icon. `'solo'` / `'highlight'`: what a legend click does in that mode. */
    show?: IconShow;
    colors?: IconColors;
    className?: string;
}
/** A small plot icon: stacked / grouped bars or lines. Decorative (`aria-hidden`): label its button. */
export declare function SeriesIcon({ mode, show, colors, className }: SeriesIconProps): import("react/jsx-runtime").JSX.Element;
/** Two bars with their value labels (dashes) inside or above them, or none. */
export declare function LabelIcon({ mode, className }: {
    mode: LabelMode;
    className?: string;
}): import("react/jsx-runtime").JSX.Element;
