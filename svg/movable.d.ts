/**
 * Which axes a drag, the wheel or a pinch could move (`dragmode`, `fixedrange`). Apart from `pan.ts` and `usePan.ts`
 * (the `pan` module, `pltly/svg/modules`), so `<SvgPlot>` can tell whether a plot asks for gestures without them.
 */
import { type AxisId, type Layout } from './schema.js';
export declare const AXIS_KEYS: {
    readonly x: "xaxis";
    readonly x2: "xaxis2";
    readonly y: "yaxis";
    readonly y2: "yaxis2";
};
/** What a drag on the plot area does: plotly's `dragmode`, `'zoom'` unless set (`'select'` / `'lasso'` do nothing). */
export declare function dragMode(layout: Layout): 'pan' | 'zoom' | null;
/** The axes a drag on the plot area pans or zooms: those the layout has, without `fixedrange`. */
export declare function dragAxes(layout: Layout): AxisId[];
/** The axes a wheel zooms (`config.scrollZoom`): those the layout has (`x` and `y` always), without `fixedrange`,
 *  whatever the `dragmode` (plotly attaches its wheel handler to every drag cover). */
export declare function zoomAxes(layout: Layout): AxisId[];
/** The gestures a plot asks for, on an axis they could move: an explicit `dragmode`, `scrollZoom`, `touch: 'drag'`
 *  or `'pan'` (what needs the `pan` module). plotly's default `'zoom'` asks for nothing. */
export declare function gestureAsks(layout: Layout, scrollZoom: boolean | undefined, touch: string): string[];
