/**
 * `<PlotNotes>`: the open plot notes' text, below the plot (`useNotes` says which are open). Inline styles, and class
 * names (`pltly-notes`, `pltly-note`, `pltly-note-<severity>`, `pltly-note-pinned`, …) to restyle them by. No native
 * `title` tooltips (slow, unstyled): a note's header says it's pinned by `aria-pressed` and its ✕, and apps add their
 * own tooltips if they want them.
 */
import type { CSSProperties, ReactNode } from 'react';
import { type NoteColorOverrides, type PointNote, type RangeNote } from '../core/notes.js';
import type { NotesState } from './useNotes.js';
export interface PlotNotesProps<N extends RangeNote | PointNote> {
    state: NotesState<N>;
    /** Each note's number, as its marker shows it (`noteLayers`' `marker: 'number'`: pass the same `number`). Default:
     *  its severity's glyph. */
    number?: (note: N, i: number) => number;
    /** A line above the notes that opens (pins) them all, or closes them; `false`: none (notes open from their markers,
     *  or the app's own trigger). Default `'Notes (<n>)'`. It keeps a line's height while no note is open. */
    summary?: ReactNode | false;
    /** Shown when there are no notes (default nothing). */
    empty?: ReactNode;
    /** A note's text; default its `body`'s paragraphs, then its `refs`' links. */
    renderBody?: (note: N) => ReactNode;
    /** Colors for a dark page; default `useTheme`'s. */
    dark?: boolean;
    colors?: NoteColorOverrides;
    className?: string;
    style?: CSSProperties;
}
/** A note's `body` (a blank line starts a paragraph) and `refs`. Links take `<PlotNotes>`' ink for the note's severity
 *  (`--pltly-note-ink`), else the text's color: the browser's own blue is unreadable on a dark note. */
export declare function NoteBody({ note }: {
    note: RangeNote | PointNote;
}): import("react/jsx-runtime").JSX.Element;
export declare function PlotNotes<N extends RangeNote | PointNote>({ state, number, summary, empty, renderBody, dark: darkProp, colors, className, style }: PlotNotesProps<N>): import("react/jsx-runtime").JSX.Element | null;
