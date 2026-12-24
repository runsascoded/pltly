export type NoteSeverity = 'info' | 'caveat' | 'warning';
/**
 * An x on the plot: a number (a year, or any axis value), or an ISO date at year, month or day precision (`'2013'`,
 * `'2013-04'`, `'2013-04-05'`), which stands for the whole year, month or day.
 */
export type NoteX = number | string;
export interface NoteRef {
    url: string;
    label: string;
}
export interface NoteBase {
    id: string;
    title: string;
    /** Plain text; a blank line starts a paragraph. (`<PlotNotes renderBody>` renders it otherwise, e.g. as Markdown.) */
    body?: string;
    /** Default `'info'`. */
    severity?: NoteSeverity;
    refs?: readonly NoteRef[];
    /** Moves this note's marker (`noteLayers`): `xshift` px right, `y` (paper: 1 is the plot area's top), and which
     *  side of its x it sits on. */
    marker?: {
        xshift?: number;
        y?: number;
        xanchor?: 'left' | 'center' | 'right';
    };
}
/** A stretch, from `x0` to `x1`, inclusive: `[2013, 2018]` is six whole years, `['2014-02', '2014-12']` 11 months. */
export interface RangeNote extends NoteBase {
    x0: NoteX;
    x1: NoteX;
}
/** One x. */
export interface PointNote extends NoteBase {
    x: NoteX;
}
/** A range or point note, with the app's own fields (`T`: what it applies to, its source, …). */
export type PlotNote<T = object> = (RangeNote | PointNote) & T;
export declare const isRangeNote: (n: RangeNote | PointNote) => n is RangeNote;
/** A note's first and last x (a point note's twice). */
export declare const noteEnds: (n: RangeNote | PointNote) => [NoteX, NoteX];
/** Precision of a date-like x, coarsest first (`'time'`: an instant). */
export type NotePrecision = 'year' | 'month' | 'day' | 'time';
export declare const PRECISIONS: readonly NotePrecision[];
/** The time an x stands for, as wall-clock ms (`dateToMs`'s): `[lo, hi)`. A number is a year; a string with a time
 *  of day is an instant (`lo === hi`). */
export declare function noteSpan(v: NoteX): {
    lo: number;
    hi: number;
    precision: NotePrecision;
};
/** Whether note `n` covers `x`: numbers (any axis values) compare as numbers; otherwise, whether the times they
 *  stand for overlap (a month a note touches is covered). */
export declare function noteCovers(n: RangeNote | PointNote, x: NoteX): boolean;
/** The notes covering `x`: a hovered point's (to open them), or a month a baseline or rolling average should skip. */
export declare const notesAt: <N extends RangeNote | PointNote>(notes: readonly N[], x: NoteX) => N[];
/** Whether any of `notes` covers `x`. */
export declare const inAnyNote: (notes: readonly (RangeNote | PointNote)[], x: NoteX) => boolean;
/**
 * A note's dates, as text: `2013–2018`, `Feb '14 – Dec '14`, `Aug 31 – Oct 29, 2023`, `Jan 13, 2024 – Feb 2, 2025`,
 * `Mar '20`. (A time of day is left out.)
 */
export declare function noteDates(n: RangeNote | PointNote): string;
export declare const NOTE_GLYPHS: Record<NoteSeverity, string>;
export interface NoteColors {
    /** The band behind the data, and the note's panel below the plot. */
    fill: string;
    /** The panel's border. */
    line: string;
    /** The marker (glyph or number) and a point note's line. */
    ink: string;
}
/** Each severity's colors, on a light or dark page. */
export declare const NOTE_COLORS: Record<'light' | 'dark', Record<NoteSeverity, NoteColors>>;
export type NoteColorOverrides = Partial<Record<NoteSeverity, Partial<NoteColors>>>;
/** A note's colors: its severity's on a light or dark page, with `overrides`. */
export declare const noteColors: (severity?: NoteSeverity, dark?: boolean, overrides?: NoteColorOverrides) => NoteColors;
/** The `name` a note's band and marker carry (so marker events find the note). */
export declare const noteName: (id: string) => string;
/** The note id a band's or marker's `name` holds, if it's a note's. */
export declare const noteIdOf: (name: unknown) => string | null;
