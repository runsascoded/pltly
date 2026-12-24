import { type PointNote, type RangeNote } from '../core/notes.js';
export interface UseNotesOpts {
    /** Hovering a note's marker opens it (default `true`); `false`: only its hover text shows. */
    previewOnMarker?: boolean;
    /** Hovering a point a note covers opens it (default `true`; `handlers.onHover`). */
    previewOnPoint?: boolean;
    /** Ms an unhovered note stays open (default 150): moving between a stacked bar's segments unhovers, then hovers. */
    closeDelay?: number;
}
/** A marker event (either backend's `onHoverAnnotation` etc.): the marker's `name` holds its note's id. */
export interface NoteMarkerEvent {
    annotation?: {
        name?: unknown;
    };
}
/** A hover event (either backend's `onHover`): its first point's `x`. */
export interface NotePointEvent {
    points?: readonly {
        x?: unknown;
    }[];
}
export interface NotesHandlers {
    onHoverAnnotation: (e: NoteMarkerEvent) => void;
    onUnhoverAnnotation: (e: NoteMarkerEvent) => void;
    onClickAnnotation: (e: NoteMarkerEvent) => void;
    onHover: (e: NotePointEvent) => void;
    onUnhover: () => void;
}
export interface NotesState<N> {
    notes: readonly N[];
    /** Ids of the notes hovered (marker, point or row). */
    previewed: readonly string[];
    /** Ids of the notes clicked open. */
    pinned: readonly string[];
    isOpen: (id: string) => boolean;
    isPinned: (id: string) => boolean;
    /** Open these notes while hovered (from the app's own hover targets, e.g. a table's rows). */
    preview: (ids: readonly string[]) => void;
    /** The hover ended: close the previewed notes (after `closeDelay`). */
    endPreview: () => void;
    togglePin: (id: string) => void;
    /** Pin every note, or (`false`) none. */
    pinAll: (pin: boolean) => void;
    /** For `<Plot>`: spread them, or call them from your own (`onHover`, `onUnhover`). Events for other annotations
     *  (no note's `name`) are ignored. */
    handlers: NotesHandlers;
}
export declare function useNotes<N extends RangeNote | PointNote>(notes: readonly N[], opts?: UseNotesOpts): NotesState<N>;
