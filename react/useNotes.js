/**
 * Which plot notes are open (`PlotNote`, `pltly/core`): previewed while hovered (a note's marker, a point it covers,
 * or its row below the plot), pinned when clicked. `<PlotNotes>` shows the open ones; `handlers` go on `<Plot>`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DATETIME_REGEXP } from '../core/dates.js';
import { noteIdOf, notesAt } from '../core/notes.js';
const isNoteX = (x) => typeof x === 'number' || (typeof x === 'string' && DATETIME_REGEXP.test(x));
export function useNotes(notes, opts = {}) {
    const { previewOnMarker = true, previewOnPoint = true, closeDelay = 150 } = opts;
    const [previewed, setPreviewed] = useState([]);
    const [pinned, setPinned] = useState([]);
    const timer = useRef(null);
    const cancel = useCallback(() => {
        if (timer.current !== null)
            clearTimeout(timer.current);
        timer.current = null;
    }, []);
    useEffect(() => cancel, [cancel]);
    const preview = useCallback((ids) => {
        cancel();
        setPreviewed(prev => prev.length === ids.length && prev.every((id, i) => id === ids[i]) ? prev : ids);
    }, [cancel]);
    const endPreview = useCallback(() => {
        cancel();
        timer.current = setTimeout(() => { timer.current = null; setPreviewed([]); }, closeDelay);
    }, [cancel, closeDelay]);
    // Unpinning previews: the pointer is on what was clicked (its marker or row), so the note stays open until it
    // leaves. (In the click's own update, too: a row's hover preview, a lower-priority update, would come after, and
    // the row would unmount in between, and miss its `mouseleave`.)
    const togglePin = useCallback((id) => {
        if (pinned.includes(id)) {
            preview([id]);
            setPinned(pinned.filter(p => p !== id));
        }
        else
            setPinned([...pinned, id]);
    }, [pinned, preview]);
    const pinAll = useCallback((pin) => setPinned(pin ? notes.map(n => n.id) : []), [notes]);
    const handlers = useMemo(() => ({
        onHoverAnnotation: e => {
            const id = noteIdOf(e.annotation?.name);
            if (id !== null && previewOnMarker)
                preview([id]);
        },
        onUnhoverAnnotation: e => {
            if (noteIdOf(e.annotation?.name) !== null && previewOnMarker)
                endPreview();
        },
        onClickAnnotation: e => {
            const id = noteIdOf(e.annotation?.name);
            if (id !== null)
                togglePin(id);
        },
        onHover: e => {
            if (!previewOnPoint)
                return;
            const x = e.points?.[0]?.x;
            const ids = isNoteX(x) ? notesAt(notes, x).map(n => n.id) : [];
            if (ids.length)
                preview(ids);
            else
                endPreview();
        },
        onUnhover: () => { if (previewOnPoint)
            endPreview(); },
    }), [notes, previewOnMarker, previewOnPoint, preview, endPreview, togglePin]);
    return useMemo(() => ({
        notes,
        previewed,
        pinned,
        isOpen: (id) => previewed.includes(id) || pinned.includes(id),
        isPinned: (id) => pinned.includes(id),
        preview,
        endPreview,
        togglePin,
        pinAll,
        handlers,
    }), [notes, previewed, pinned, preview, endPreview, togglePin, pinAll, handlers]);
}
