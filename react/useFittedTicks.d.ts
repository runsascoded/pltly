import { type RefObject } from 'react';
import { type FitTicksAxis, type FitTicksTrace } from '../plotly/fit-ticks.js';
/** The layout fields `useFittedTicks` reads (plotly's or the SVG schema's). */
export interface FittedTicksLayout {
    xaxis?: FitTicksAxis & {
        domain?: readonly number[];
        uirevision?: unknown;
    };
    margin?: {
        l?: number;
        r?: number;
    };
    uirevision?: unknown;
}
export interface UseFittedTicksReturn {
    /** Sets the fitted ticks on `layout.xaxis`, where the app hasn't set them. `layout` as is if there are none. */
    apply<L extends {
        xaxis?: object;
    }>(layout: L): L;
    /** Call with each `plotly_relayout` update: a zoom or pan re-fits the ticks to the range shown. */
    onRelayout(update: Readonly<Record<string, unknown>>): void;
}
/**
 * `<Plot>`'s default x ticks, on both backends: on a year axis (integer x values in 1800–2200) or a date axis of two
 * months or more whose ticks the app hasn't set, as many labels as fit the plot area, unrotated, and dates' hover
 * format (`xAxisFit`, `fitXTicks`). Fields the app set on the axis (`tickangle`, `hoverformat`) stay. The width is the
 * plot area inside `container`, guessed from the container's width less the margins before the plot first draws. A
 * zoom or pan re-fits them to the range shown (zoomed to under two months, the dates' own ticks, by day or week): the
 * axis gets a `uirevision` (unless the app set one) so plotly keeps the range when the new ticks redraw it.
 */
export declare function useFittedTicks(enabled: boolean, data: readonly FitTicksTrace[], layout: FittedTicksLayout | undefined, container: RefObject<HTMLElement | null>): UseFittedTicksReturn;
