/**
 * Dates as plotly reads axis values: timezone-naive ms ("wall-clock" ms, as if UTC). Shared by the SVG backend and
 * `fittedXTicks`, which picks ticks on date axes.
 */
const ONESEC = 1000;
/**
 * Date string → timezone-naive ms. Regex from plotly: src/lib/dates.ts `DATETIME_REGEXP` /
 * `dateTime2ms` (:21, :140), gregorian only, 4-digit years only. Like plotly, a trailing TZ suffix
 * is matched but ignored.
 */
export const DATETIME_REGEXP = /^\s*(-?\d\d\d\d)(-(\d?\d)(-(\d?\d)([ Tt]([01]?\d|2[0-3])(:([0-5]\d)(:([0-5]\d(\.\d+)?))?(Z|z|[+\-]\d\d(:?\d\d)?)?)?)?)?)?\s*$/;
export function dateToMs(s) {
    const m = DATETIME_REGEXP.exec(s);
    if (!m)
        throw new Error(`pltly/svg: unparseable date ${JSON.stringify(s)}`);
    const y = +m[1];
    const mo = m[3] ? +m[3] - 1 : 0;
    const d = m[5] ? +m[5] : 1;
    const H = m[7] ? +m[7] : 0;
    const M = m[9] ? +m[9] : 0;
    const S = m[11] ? +m[11] : 0;
    const date = new Date(Date.UTC(2000, mo, d, H, M));
    date.setUTCFullYear(y);
    if (date.getUTCMonth() !== mo || date.getUTCDate() !== d) {
        throw new Error(`pltly/svg: invalid date ${JSON.stringify(s)}`);
    }
    return date.getTime() + S * ONESEC;
}
/**
 * A date as axis inputs give it → timezone-naive ms. Strings are wall-clock already; a `Date` or
 * epoch ms becomes its *local* wall-clock, so `new Date(2024, 0, 1)` is Jan 1 in every timezone.
 * Numbers that read as a date string (a bare year, `2012`) are taken as one.
 * plotly: set_convert.ts#dt2ms, lib/dates.ts#dateTime2ms.
 */
export function dateInputToMs(v) {
    if (typeof v === 'string')
        return dateToMs(v);
    if (typeof v === 'number' && DATETIME_REGEXP.test(String(v)))
        return dateToMs(String(v));
    const d = new Date(v);
    const ms = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds());
    if (!isFinite(ms))
        throw new Error(`pltly/svg: invalid date ${String(v)}`);
    return ms;
}
/** Wall-clock ms → a date string axes read back as the same ms: `2024-01-01 03:30:08.400`. */
export function msToDateString(ms) {
    return new Date(ms).toISOString().slice(0, 23).replace('T', ' ');
}
