/**
 * Which of a series' points most deserve a label, when not all fit: for `layout.annotationoverlap: 'hide'`'s
 * `priority` (SVG backend), or any "label what fits" rule.
 */
type Value = number | null | undefined;
/**
 * The points' indices, most interesting first: the last point, the maximum, the minimum (the latest, on ties),
 * the first point; then the other peaks and troughs, most prominent first; then the rest, from the last back.
 * Missing values (`null`, `undefined`, `NaN`) are left out.
 *
 * A peak's prominence is how far it stands above the higher of its two bases, each the lowest point between it
 * and the nearest higher point on that side (or the series' end): scipy's `peak_prominences`. A trough's is the
 * same, upside down. A plateau counts once, at its first point.
 */
export declare function interestOrder(ys: readonly Value[]): number[];
/**
 * Each point's priority (higher: more interesting), from `interestOrder`; `-1` for missing values. E.g. as
 * annotations' `priority`, one per point, with `layout.annotationoverlap: 'hide'`.
 */
export declare function interestPriority(ys: readonly Value[]): number[];
export {};
