import type { PlotTheme } from '../core/theme.js';
export type DefaultHovermode = 'x unified' | 'y unified' | 'closest';
/** `hoverlabel.bgcolor`'s value for boxes in their trace's color (plotly's per-point default) */
export declare const TRACE_BGCOLOR = "trace";
/** A figure's hover mode when its layout has none: `'x unified'` for bars and lines, `'y unified'` when every trace is
 *  a horizontal bar, `'closest'` for markers alone, or any trace but scatter, bar and histogram (heatmaps); `undefined`
 *  with no traces drawn */
export declare function defaultHovermode(data: readonly object[]): DefaultHovermode | undefined;
/**
 * A layout with its hover defaults: `hovermode` (when unset), and its boxes' colors. Per-point boxes take
 * `hoverlabel.bgcolor` (themed: an opaque paper's, else the theme's `bg`) and text that reads on it; `bgcolor: 'trace'`
 * is dropped (in any mode), for plotly's boxes in their trace's color. Unified boxes: `themedHoverLabel` (themed). Both backends'
 * `<Plot>` apply it after the app's layout; `withHoverColors` gives each trace its part.
 */
export declare function withHoverLabelDefaults<L>(layout: L, theme: PlotTheme, { hovermode, themed }: {
    hovermode?: DefaultHovermode;
    themed: boolean;
}): L;
/** Each trace's color, as its default hover box takes it (plotly's colorway skips `visible: false` traces); `null` for
 *  per-point colors (an array) */
export declare function traceColors(data: readonly object[], colorway?: readonly string[]): (string | null)[];
/**
 * Traces with their part of the hover defaults (after `withHoverLabelDefaults`), under per-point hover: on a box of
 * the layout's `hoverlabel.bgcolor`, the trace's color as its border; on a box in the trace's color, text that reads
 * on it. A trace's (or the layout's) own `bordercolor` / `font.color` stays.
 */
export declare function withHoverColors<T extends object>(data: readonly T[], layout: object): T[];
