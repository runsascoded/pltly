/**
 * A hovered point's row in a chart's table (`figureTable`, `pltly/core/table`): its x value (`pointX`) and that
 * value's key (`cellKey`), apart from the table, so the hover dock reads events without loading `figureTable`.
 */
import { dateInputToMs, ms2DateTime } from './dates.js';
/** An array or typed array, else `null` */
export const arr = (v) => (Array.isArray(v) || ArrayBuffer.isView(v) ? v : null);
/** A row's identity, from its x value as plotted (`rows[i][0]`) */
export const cellKey = (x) => typeof x === 'number' ? `n${x}` : `s${x}`;
/** The x value (a horizontal bar's y) of a trace's point, as its row in `figureTable` has it; `null` for none */
export function pointX(trace, index) {
    const horizontal = trace.type === 'bar' && trace.orientation === 'h';
    const cats = arr(horizontal ? trace.y : trace.x);
    return cats ? category(cats[index]) : index;
}
/** An x value as a cell: a `Date` as its local date (plotly's reading of it), others as given */
export function category(v) {
    if (v === undefined || v === null || v === '')
        return null;
    if (v instanceof Date)
        return Number.isNaN(v.getTime()) ? null : ms2DateTime(dateInputToMs(v));
    return typeof v === 'number' || typeof v === 'string' ? v : String(v);
}
