/**
 * Plot notes: a note about a stretch of a plot's x (a data gap, a closure, a method change), or one x, drawn as a
 * faint band (or a dotted line) behind the data with a marker at its top (`noteLayers`, `pltly/plotly`), and its
 * text below the plot (`<PlotNotes>`, `pltly/react`). Framework-free: which notes cover an x, their dates as text,
 * their glyphs and colors.
 */
import { DATETIME_REGEXP, dateToMs } from './dates.js';
const { max, min } = Math;
export const isRangeNote = (n) => 'x0' in n;
/** A note's first and last x (a point note's twice). */
export const noteEnds = (n) => isRangeNote(n) ? [n.x0, n.x1] : [n.x, n.x];
export const PRECISIONS = ['year', 'month', 'day', 'time'];
/** The time an x stands for, as wall-clock ms (`dateToMs`'s): `[lo, hi)`. A number is a year; a string with a time
 *  of day is an instant (`lo === hi`). */
export function noteSpan(v) {
    if (typeof v === 'number')
        return { lo: Date.UTC(v, 0, 1), hi: Date.UTC(v + 1, 0, 1), precision: 'year' };
    const m = DATETIME_REGEXP.exec(v);
    if (!m)
        throw new Error(`pltly: unparseable note x ${JSON.stringify(v)}`);
    const lo = dateToMs(v);
    if (m[7])
        return { lo, hi: lo, precision: 'time' };
    const d = new Date(lo);
    const [y, mo, day] = [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()];
    if (m[5])
        return { lo, hi: Date.UTC(y, mo, day + 1), precision: 'day' };
    if (m[3])
        return { lo, hi: Date.UTC(y, mo + 1, 1), precision: 'month' };
    return { lo, hi: Date.UTC(y + 1, 0, 1), precision: 'year' };
}
/** Whether note `n` covers `x`: numbers (any axis values) compare as numbers; otherwise, whether the times they
 *  stand for overlap (a month a note touches is covered). */
export function noteCovers(n, x) {
    const [a, b] = noteEnds(n);
    if (typeof x === 'number' && typeof a === 'number' && typeof b === 'number')
        return min(a, b) <= x && x <= max(a, b);
    const s = noteSpan(x);
    const [sa, sb] = [noteSpan(a), noteSpan(b)];
    const [lo, hi] = [min(sa.lo, sb.lo), max(sa.hi, sb.hi)];
    // `[lo, hi)` and `[s.lo, s.hi)` overlap; an instant overlaps a span that holds it
    const holds = (l, h, t) => l === h ? t === l : l <= t && t < h;
    if (s.lo === s.hi)
        return holds(lo, hi, s.lo);
    if (lo === hi)
        return holds(s.lo, s.hi, lo);
    return s.lo < hi && lo < s.hi;
}
/** The notes covering `x`: a hovered point's (to open them), or a month a baseline or rolling average should skip. */
export const notesAt = (notes, x) => notes.filter(n => noteCovers(n, x));
/** Whether any of `notes` covers `x`. */
export const inAnyNote = (notes, x) => notes.some(n => noteCovers(n, x));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function parts(v) {
    if (typeof v === 'number')
        return { precision: 'year', y: v, m: 0, d: 1 };
    const { lo, precision } = noteSpan(v);
    const t = new Date(lo);
    return { precision, y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() };
}
const label = (v) => {
    if (typeof v === 'number')
        return String(v);
    const { precision, y, m, d } = parts(v);
    if (precision === 'year')
        return String(y);
    if (precision === 'month')
        return `${MONTHS[m]} '${String(y).slice(2)}`;
    return `${MONTHS[m]} ${d}, ${y}`;
};
/**
 * A note's dates, as text: `2013–2018`, `Feb '14 – Dec '14`, `Aug 31 – Oct 29, 2023`, `Jan 13, 2024 – Feb 2, 2025`,
 * `Mar '20`. (A time of day is left out.)
 */
export function noteDates(n) {
    const [a, b] = noteEnds(n);
    const [la, lb] = [label(a), label(b)];
    if (la === lb)
        return la;
    const [pa, pb] = [parts(a), parts(b)];
    if (pa.precision === 'year' && pb.precision === 'year')
        return `${la}–${lb}`;
    const days = (p) => p.precision === 'day' || p.precision === 'time';
    if (days(pa) && days(pb) && pa.y === pb.y)
        return `${MONTHS[pa.m]} ${pa.d} – ${MONTHS[pb.m]} ${pb.d}, ${pb.y}`;
    return `${la} – ${lb}`;
}
export const NOTE_GLYPHS = { info: 'ⓘ', caveat: '⚑', warning: '⚠' };
const rgba = ([r, g, b], a) => `rgba(${r}, ${g}, ${b}, ${a})`;
const RGB = { info: [96, 144, 216], caveat: [216, 176, 96], warning: [216, 96, 96] };
const INK = {
    light: { info: '#4a78c0', caveat: '#8a6410', warning: '#b04040' },
    dark: { info: '#a0c0f0', caveat: '#e8c880', warning: '#f0a0a0' },
};
/** Each severity's colors, on a light or dark page. */
export const NOTE_COLORS = Object.fromEntries(['light', 'dark'].map(theme => [theme, Object.fromEntries(Object.keys(RGB).map(s => [s, { fill: rgba(RGB[s], 0.13), line: rgba(RGB[s], 0.45), ink: INK[theme][s] }]))]));
/** A note's colors: its severity's on a light or dark page, with `overrides`. */
export const noteColors = (severity = 'info', dark = false, overrides) => ({ ...NOTE_COLORS[dark ? 'dark' : 'light'][severity], ...overrides?.[severity] });
const NAME_PREFIX = 'pltly-note:';
/** The `name` a note's band and marker carry (so marker events find the note). */
export const noteName = (id) => `${NAME_PREFIX}${id}`;
/** The note id a band's or marker's `name` holds, if it's a note's. */
export const noteIdOf = (name) => typeof name === 'string' && name.startsWith(NAME_PREFIX) ? name.slice(NAME_PREFIX.length) : null;
