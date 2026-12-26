import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import type { RangeNote } from '../core/notes'
import { PlotNotes } from './PlotNotes'
import type { NotesState } from './useNotes'

const NOTES: RangeNote[] = [
  { id: 'a', title: 'Strike', x0: '2024-03', x1: '2024-04', severity: 'caveat' },
  { id: 'b', title: 'Reroute', x0: '2024-06', x1: '2024-06' },
]

/** Both notes open, `pinned` of them pinned. */
function state(pinned: string[]): NotesState<RangeNote> {
  const nop = () => {}
  return {
    notes: NOTES, previewed: [], pinned,
    isOpen: () => true, isPinned: id => pinned.includes(id),
    preview: nop, endPreview: nop, togglePin: nop, pinAll: nop, handlers: {} as NotesState<RangeNote>['handlers'],
  }
}

/** Each note header's attributes (but its style), and its text, from the static markup (no DOM here). */
function headers(pinned: string[]) {
  const html = renderToStaticMarkup(<PlotNotes state={state(pinned)} dark={false} />)
  return [...html.matchAll(/<button ([^>]*class="pltly-note-header"[^>]*)>(.*?)<\/button>/g)].map(([, attrs, inner]) => ({
    attrs: Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].filter(([, k]) => k !== 'style').map(([, k, v]) => [k, v])),
    text: inner.replace(/<[^>]*>/g, '').replace(/&#x27;/g, "'"),
  }))
}

describe('`PlotNotes` headers', () => {
  test('a toggle button: pinned by `aria-pressed` and the ✕, no native `title` tooltip', () => {
    expect(headers(['a'])).toEqual([
      { attrs: { type: 'button', class: 'pltly-note-header', 'aria-pressed': 'true' }, text: "⚑Strike (Mar '24 – Apr '24)✕" },
      { attrs: { type: 'button', class: 'pltly-note-header', 'aria-pressed': 'false' }, text: "ⓘReroute (Jun '24)" },
    ])
  })
})
