import { describe, expect, it } from 'vitest'
import { barLabels } from './bar-labels'

const years = [
  { name: "'21", values: [80, 3, null, 0] },
  { name: "'22", values: [82, 5, 4, 0] },
  { name: "'23", values: [82, 1500, null, 0] },
]
const across = { textposition: 'outside', textangle: 0, constraintext: 'none', cliponaxis: false, textfont: { size: 11 } }
const turned = { textposition: 'outside', textangle: -90, constraintext: 'none', cliponaxis: false, textfont: { size: 9, shadow: 'auto' } }

describe('barLabels', () => {
  it('highs: each x\'s highest bar (ties: the later series), its value and series; room for two lines', () => {
    expect(barLabels(years, 'highs')).toEqual({
      traces: [
        { ...across, text: ['', '', '', ''] },
        { ...across, text: ['', '', "4<br>'22", ''] },
        { ...across, text: ["82<br>'23", "1.5k<br>'23", '', ''] },
      ],
      layout: { bartextlayer: 'above' },
      room: 32,
    })
  })
  it('highs: its own text, format and size; one line, less room', () => {
    expect(barLabels(years.slice(0, 2), 'highs', { highText: (t, name) => `${t} (${name})`, format: v => v.toFixed(1), highSize: 10 })).toEqual({
      traces: [
        { ...across, textfont: { size: 10 }, text: ['', '', '', ''] },
        { ...across, textfont: { size: 10 }, text: ["82.0 ('22)", "5.0 ('22)", "4.0 ('22)", ''] },
      ],
      layout: { bartextlayer: 'above' },
      room: 16,
    })
  })
  it('all: every bar\'s value but zeros, turned; overlapping ones give way (SVG); room for the widest', () => {
    expect(barLabels(years, 'all')).toEqual({
      traces: [
        { ...turned, text: ['80', '3', '', ''] },
        { ...turned, text: ['82', '5', '4', ''] },
        { ...turned, text: ['82', '1.5k', '', ''] },
      ],
      layout: { bartextlayer: 'above', annotationoverlap: 'hide', bartextpriority: 0 },
      // "1.5k" at 9px: (7 + 4 + 7 + 6.5) · 9/11, and 3px of pad
      room: 24,
    })
    expect(barLabels(years, 'all', { minSize: 7 }).layout).toEqual({ bartextlayer: 'above', annotationoverlap: 'hide', bartextpriority: 0, bartextminsize: 7 })
  })
  it('shadow: `all`\'s halo, changed or turned off; one for `highs` on request', () => {
    expect([
      barLabels(years, 'all', { shadow: '0 0 2px #fff' }).traces[0].textfont,
      barLabels(years, 'all', { shadow: 'none' }).traces[0].textfont,
      barLabels(years, 'highs', { shadow: 'auto' }).traces[0].textfont,
    ]).toEqual([{ size: 9, shadow: '0 0 2px #fff' }, { size: 9 }, { size: 11, shadow: 'auto' }])
  })
  it('none: no text, placed as highs\' (for any an app adds); no room', () => {
    expect(barLabels(years, 'none')).toEqual({ traces: [across, across, across], layout: { bartextlayer: 'above' }, room: 0 })
  })
})
