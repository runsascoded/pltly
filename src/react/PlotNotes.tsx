/**
 * `<PlotNotes>`: the open plot notes' text, below the plot (`useNotes` says which are open). Inline styles, and class
 * names (`pltly-notes`, `pltly-note`, `pltly-note-<severity>`, `pltly-note-pinned`, …) to restyle them by. No native
 * `title` tooltips (slow, unstyled): a note's header says it's pinned by `aria-pressed` and its ✕, and apps add their
 * own tooltips if they want them.
 */
import type { CSSProperties, ReactNode } from 'react'
import {
  NOTE_GLYPHS, noteColors, noteDates,
  type NoteColorOverrides, type PointNote, type RangeNote,
} from '../core/notes'
import type { NotesState } from './useNotes'
import { useTheme } from './useTheme'

export interface PlotNotesProps<N extends RangeNote | PointNote> {
  state: NotesState<N>
  /** Each note's number, as its marker shows it (`noteLayers`' `marker: 'number'`: pass the same `number`). Default:
   *  its severity's glyph. */
  number?: (note: N, i: number) => number
  /** A line above the notes that opens (pins) them all, or closes them; `false`: none (notes open from their markers,
   *  or the app's own trigger). Default `'Notes (<n>)'`. It keeps a line's height while no note is open. */
  summary?: ReactNode | false
  /** Shown when there are no notes (default nothing). */
  empty?: ReactNode
  /** A note's text; default its `body`'s paragraphs, then its `refs`' links. */
  renderBody?: (note: N) => ReactNode
  /** Colors for a dark page; default `useTheme`'s. */
  dark?: boolean
  colors?: NoteColorOverrides
  className?: string
  style?: CSSProperties
}

const RESET: CSSProperties = { background: 'none', border: 0, padding: 0, font: 'inherit', color: 'inherit', cursor: 'pointer' }

/** A note's `body` (a blank line starts a paragraph) and `refs`. Links take `<PlotNotes>`' ink for the note's severity
 *  (`--pltly-note-ink`), else the text's color: the browser's own blue is unreadable on a dark note. */
export function NoteBody({ note }: { note: RangeNote | PointNote }) {
  return (
    <>
      {note.body?.split(/\n\s*\n/).map((p, i) => <p key={i} style={{ margin: '0.3em 0' }}>{p}</p>)}
      {note.refs?.length ? (
        <ul className="pltly-note-refs" style={{ margin: '0.3em 0', paddingLeft: '1.2em' }}>
          {note.refs.map(r => <li key={r.url}><a href={r.url} target="_blank" rel="noreferrer" style={{ color: 'var(--pltly-note-ink, inherit)' }}>{r.label}</a></li>)}
        </ul>
      ) : null}
    </>
  )
}

export function PlotNotes<N extends RangeNote | PointNote>({ state, number, summary, empty, renderBody, dark: darkProp, colors, className, style }: PlotNotesProps<N>) {
  const { isDark } = useTheme()
  const dark = darkProp ?? isDark
  const { notes, isOpen, isPinned, preview, endPreview, togglePin, pinAll } = state
  if (!notes.length) return empty ? <div className={['pltly-notes', className].filter(Boolean).join(' ')} style={style}>{empty}</div> : null
  const allPinned = notes.every(n => isPinned(n.id))
  return (
    <div className={['pltly-notes', className].filter(Boolean).join(' ')} style={{ fontSize: '0.85em', ...style }}>
      {summary !== false && (
        <button type="button" className="pltly-notes-summary" aria-expanded={allPinned} onClick={() => pinAll(!allPinned)} style={{ ...RESET, opacity: 0.8 }}>
          <span aria-hidden>{allPinned ? '▾' : '▸'}</span> {summary ?? `Notes (${notes.length})`}
        </button>
      )}
      {notes.map((n, i) => {
        if (!isOpen(n.id)) return null
        const severity = n.severity ?? 'info'
        const c = noteColors(severity, dark, colors)
        const pinned = isPinned(n.id)
        return (
          <section
            key={n.id}
            className={`pltly-note pltly-note-${severity}${pinned ? ' pltly-note-pinned' : ''}`}
            data-note={n.id}
            style={{ border: `1px solid ${c.line}`, background: c.fill, borderRadius: 4, margin: '0.4em 0', padding: '0.4em 0.75em', ['--pltly-note-ink' as string]: c.ink }}
            onMouseEnter={() => preview([n.id])}
            onMouseLeave={endPreview}
          >
            <button
              type="button"
              className="pltly-note-header"
              aria-pressed={pinned}
              onClick={() => togglePin(n.id)}
              style={{ ...RESET, display: 'flex', alignItems: 'baseline', gap: '0.5em', width: '100%', textAlign: 'left', fontWeight: 600 }}
            >
              <span className="pltly-note-marker" style={{ color: c.ink }}>{number ? number(n, i) : NOTE_GLYPHS[severity]}</span>
              <span className="pltly-note-title" style={{ flex: 1 }}>
                {n.title} <span className="pltly-note-dates" style={{ fontWeight: 400, opacity: 0.7 }}>({noteDates(n)})</span>
              </span>
              {pinned && <span className="pltly-note-unpin" aria-hidden style={{ opacity: 0.6 }}>✕</span>}
            </button>
            <div className="pltly-note-body" style={{ lineHeight: 1.5 }}>{renderBody ? renderBody(n) : <NoteBody note={n} />}</div>
          </section>
        )
      })}
    </div>
  )
}
