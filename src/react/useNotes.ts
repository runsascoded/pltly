/**
 * Which plot notes are open (`PlotNote`, `pltly/core`): previewed while hovered (a note's marker, a point it covers,
 * or its row below the plot), pinned when clicked. `<PlotNotes>` shows the open ones; `handlers` go on `<Plot>`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DATETIME_REGEXP } from '../core/dates'
import { noteIdOf, notesAt, type PointNote, type RangeNote } from '../core/notes'

export interface UseNotesOpts {
  /** Hovering a note's marker opens it (default `true`); `false`: only its hover text shows. */
  previewOnMarker?: boolean
  /** Hovering a point a note covers opens it (default `true`; `handlers.onHover`). */
  previewOnPoint?: boolean
  /** Ms an unhovered note stays open (default 150): moving between a stacked bar's segments unhovers, then hovers. */
  closeDelay?: number
}

/** A marker event (either backend's `onHoverAnnotation` etc.): the marker's `name` holds its note's id. */
export interface NoteMarkerEvent { annotation?: { name?: unknown } }
/** A hover event (either backend's `onHover`): its first point's `x`. */
export interface NotePointEvent { points?: readonly { x?: unknown }[] }

export interface NotesHandlers {
  onHoverAnnotation: (e: NoteMarkerEvent) => void
  onUnhoverAnnotation: (e: NoteMarkerEvent) => void
  onClickAnnotation: (e: NoteMarkerEvent) => void
  onHover: (e: NotePointEvent) => void
  onUnhover: () => void
}

export interface NotesState<N> {
  notes: readonly N[]
  /** Ids of the notes hovered (marker, point or row). */
  previewed: readonly string[]
  /** Ids of the notes clicked open. */
  pinned: readonly string[]
  isOpen: (id: string) => boolean
  isPinned: (id: string) => boolean
  /** Open these notes while hovered (from the app's own hover targets, e.g. a table's rows). */
  preview: (ids: readonly string[]) => void
  /** The hover ended: close the previewed notes (after `closeDelay`). */
  endPreview: () => void
  togglePin: (id: string) => void
  /** Pin every note, or (`false`) none. */
  pinAll: (pin: boolean) => void
  /** For `<Plot>`: spread them, or call them from your own (`onHover`, `onUnhover`). Events for other annotations
   *  (no note's `name`) are ignored. */
  handlers: NotesHandlers
}

const isNoteX = (x: unknown): x is number | string =>
  typeof x === 'number' || (typeof x === 'string' && DATETIME_REGEXP.test(x))

export function useNotes<N extends RangeNote | PointNote>(notes: readonly N[], opts: UseNotesOpts = {}): NotesState<N> {
  const { previewOnMarker = true, previewOnPoint = true, closeDelay = 150 } = opts
  const [previewed, setPreviewed] = useState<readonly string[]>([])
  const [pinned, setPinned] = useState<readonly string[]>([])
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cancel = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
  }, [])
  useEffect(() => cancel, [cancel])

  const preview = useCallback((ids: readonly string[]) => {
    cancel()
    setPreviewed(prev => prev.length === ids.length && prev.every((id, i) => id === ids[i]) ? prev : ids)
  }, [cancel])
  const endPreview = useCallback(() => {
    cancel()
    timer.current = setTimeout(() => { timer.current = null; setPreviewed([]) }, closeDelay)
  }, [cancel, closeDelay])
  // Unpinning previews: the pointer is on what was clicked (its marker or row), so the note stays open until it
  // leaves. (In the click's own update, too: a row's hover preview, a lower-priority update, would come after, and
  // the row would unmount in between, and miss its `mouseleave`.)
  const togglePin = useCallback((id: string) => {
    if (pinned.includes(id)) {
      preview([id])
      setPinned(pinned.filter(p => p !== id))
    } else setPinned([...pinned, id])
  }, [pinned, preview])
  const pinAll = useCallback((pin: boolean) => setPinned(pin ? notes.map(n => n.id) : []), [notes])

  const handlers = useMemo<NotesHandlers>(() => ({
    onHoverAnnotation: e => {
      const id = noteIdOf(e.annotation?.name)
      if (id !== null && previewOnMarker) preview([id])
    },
    onUnhoverAnnotation: e => {
      if (noteIdOf(e.annotation?.name) !== null && previewOnMarker) endPreview()
    },
    onClickAnnotation: e => {
      const id = noteIdOf(e.annotation?.name)
      if (id !== null) togglePin(id)
    },
    onHover: e => {
      if (!previewOnPoint) return
      const x = e.points?.[0]?.x
      const ids = isNoteX(x) ? notesAt(notes, x).map(n => n.id) : []
      if (ids.length) preview(ids)
      else endPreview()
    },
    onUnhover: () => { if (previewOnPoint) endPreview() },
  }), [notes, previewOnMarker, previewOnPoint, preview, endPreview, togglePin])

  return useMemo(() => ({
    notes,
    previewed,
    pinned,
    isOpen: (id: string) => previewed.includes(id) || pinned.includes(id),
    isPinned: (id: string) => pinned.includes(id),
    preview,
    endPreview,
    togglePin,
    pinAll,
    handlers,
  }), [notes, previewed, pinned, preview, endPreview, togglePin, pinAll, handlers])
}
