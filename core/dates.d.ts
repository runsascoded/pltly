/**
 * Date string → timezone-naive ms. Regex from plotly: src/lib/dates.ts `DATETIME_REGEXP` /
 * `dateTime2ms` (:21, :140), gregorian only, 4-digit years only. Like plotly, a trailing TZ suffix
 * is matched but ignored.
 */
export declare const DATETIME_REGEXP: RegExp;
export declare function dateToMs(s: string): number;
/**
 * A date as axis inputs give it → timezone-naive ms. Strings are wall-clock already; a `Date` or
 * epoch ms becomes its *local* wall-clock, so `new Date(2024, 0, 1)` is Jan 1 in every timezone.
 * Numbers that read as a date string (a bare year, `2012`) are taken as one.
 * plotly: set_convert.ts#dt2ms, lib/dates.ts#dateTime2ms.
 */
export declare function dateInputToMs(v: number | string | Date): number;
/** Wall-clock ms → a date string axes read back as the same ms: `2024-01-01 03:30:08.400`. */
export declare function msToDateString(ms: number): string;
/** plotly's `Lib.ms2DateTime(ms)` (full precision, Gregorian): `'YYYY-MM-DD'`, then ` HH:MM`, `:SS` and up to 4
 *  fraction digits (tenths of ms), each only when it or a later part isn't zero. */
export declare function ms2DateTime(ms: number): string;
