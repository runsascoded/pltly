import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { LegendItem } from './LegendItem'

/** The item's `role`, `aria-pressed` and `aria-label` (null: none) */
function aria(el: React.ReactElement) {
  const tag = renderToStaticMarkup(el).match(/^<span[^>]*>/)![0]
  const attr = (name: string) => tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1] ?? null
  return { role: attr('role'), pressed: attr('aria-pressed'), label: attr('aria-label') }
}

describe('LegendItem: what it says', () => {
  const nop = () => {}
  it('pressed when pinned, with `pinned`; a hidden one\'s name says so', () => {
    expect(aria(<LegendItem label="A" color="red" pinned onTarget={nop} />)).toEqual({ role: 'button', pressed: 'true', label: null })
    expect(aria(<LegendItem label="A" color="red" pinned={false} hidden onTarget={nop} />)).toEqual({ role: 'button', pressed: 'false', label: 'A, hidden' })
  })
  it('pressed when shown, with `hidden` and no `pinned`', () => {
    expect(aria(<LegendItem label="A" color="red" hidden={false} onTarget={nop} />)).toEqual({ role: 'button', pressed: 'true', label: null })
    expect(aria(<LegendItem label="A" color="red" hidden onTarget={nop} />)).toEqual({ role: 'button', pressed: 'false', label: null })
  })
  it('neither: no pressed state; not focusable, none of it', () => {
    expect(aria(<LegendItem label="A" color="red" onClick={nop} />)).toEqual({ role: 'button', pressed: null, label: null })
    expect(aria(<LegendItem label="A" color="red" hidden />)).toEqual({ role: null, pressed: null, label: null })
  })
})
