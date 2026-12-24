import { describe, expect, it } from 'vitest'
import type { PlotNote } from '../core/notes'
import { noteHoverTrace, noteLayers, withNotes } from './notes'

const band = { type: 'rect', xref: 'x', yref: 'paper', y0: 0, y1: 1, layer: 'below', line: { width: 0 } } as const
const marker = { xref: 'x', yref: 'paper', yanchor: 'top', showarrow: false, captureevents: true } as const

describe('noteLayers', () => {
  it("years (crashes'): a band from half a year before to half after, its glyph at the top right; a point note's dotted line", () => {
    const notes: PlotNote[] = [
      { id: 'w', title: 'Under-reported', severity: 'warning', x0: 2013, x1: 2018 },
      { id: 'p', title: 'Method change', x: 2020 },
    ]
    expect(noteLayers(notes, { period: 'year' })).toEqual({
      shapes: [
        { ...band, name: 'pltly-note:w', x0: 2012.5, x1: 2018.5, fillcolor: 'rgba(216, 96, 96, 0.13)' },
        { type: 'line', name: 'pltly-note:p', xref: 'x', yref: 'paper', x0: 2020, x1: 2020, y0: 0, y1: 1, layer: 'below', line: { width: 1, color: '#4a78c0', dash: 'dot' } },
      ],
      annotations: [
        { ...marker, name: 'pltly-note:w', x: 2018.5, y: 1, xanchor: 'right', text: '⚠', font: { size: 16, color: '#b04040' }, hovertext: 'Under-reported (2013–2018)' },
        { ...marker, name: 'pltly-note:p', x: 2020, y: 1, xanchor: 'center', text: 'ⓘ', font: { size: 16, color: '#4a78c0' }, hovertext: 'Method change (2020)' },
      ],
    })
  })

  it("months (path's): mid-month to mid-month, numbered markers, clipped to the axis's range", () => {
    const notes: PlotNote[] = [
      { id: 'sandy', title: 'Sandy', severity: 'caveat', x0: '2012-11', x1: '2013-02' },
      { id: 'old', title: 'Before the range', x0: '2010-01', x1: '2010-03' },
      { id: 'e', title: 'Closed weekends', severity: 'caveat', x0: '2014-02', x1: '2014-12' },
    ]
    const { shapes, annotations } = noteLayers(notes, { period: 'month', marker: 'number', number: (_, i) => 10 + i, xRange: ['2013-01-01', '2020-01-01'], dark: true })
    const caveat = { fillcolor: 'rgba(216, 176, 96, 0.13)' }
    expect(shapes).toEqual([
      { ...band, ...caveat, name: 'pltly-note:sandy', x0: '2013-01-01', x1: '2013-02-15' },
      { ...band, ...caveat, name: 'pltly-note:e', x0: '2014-01-16 12:00', x1: '2014-12-16 12:00' },
    ])
    const boxed = { xanchor: 'center', y: 1, font: { size: 11, color: '#e8c880' }, bordercolor: '#e8c880', borderwidth: 1, borderpad: 2 }
    expect(annotations).toEqual([
      { ...marker, ...boxed, name: 'pltly-note:sandy', x: '2013-01-23 12:00', text: '10', hovertext: "Sandy (Nov '12 – Feb '13)" },
      { ...marker, ...boxed, name: 'pltly-note:e', x: '2014-07-02 12:00', text: '12', hovertext: "Closed weekends (Feb '14 – Dec '14)" },
    ])
  })

  it("days on monthly bars (ctbk's): each date falls proportionally in its month's slot", () => {
    const notes: PlotNote[] = [{ id: 'c', title: 'Station inactive', x0: '2023-09-16', x1: '2023-10-31' }]
    const { shapes, annotations } = noteLayers(notes, { period: 'month' })
    expect([shapes.map(s => [s.x0, s.x1]), annotations.map(a => [a.x, a.xanchor])]).toEqual([
      [['2023-08-31 18:00', '2023-10-16 12:00']],
      [['2023-10-16 12:00', 'right']],
    ])
  })

  it("point notes on months: a month's point, or a day within its slot", () => {
    const notes: PlotNote[] = [{ id: 'a', title: 'A', x: '2020-03' }, { id: 'b', title: 'B', x: '2020-04-16' }, { id: 'c', title: 'C', x: 2021 }]
    expect(noteLayers(notes, { period: 'month' }).shapes.map(s => [s.x0, s.x1])).toEqual([
      ['2020-03-01', '2020-03-01'],
      ['2020-03-31 18:00', '2020-03-31 18:00'],
      ['2021-01-01', '2021-01-01'],
    ])
  })

  it('no `period`: x\'s as they are; a note\'s own marker position', () => {
    const notes: PlotNote[] = [
      { id: 'n', title: 'N', x0: 5, x1: 3 },
      { id: 'm', title: 'M', x0: 7, x1: 8, marker: { xshift: 4, xanchor: 'left', y: 0.97 } },
    ]
    const { shapes, annotations } = noteLayers(notes, { hovertext: n => n.id })
    expect([shapes.map(s => [s.x0, s.x1]), annotations.map(({ x, y, xanchor, xshift, hovertext }) => ({ x, y, xanchor, xshift, hovertext }))]).toEqual([
      [[3, 5], [7, 8]],
      [{ x: 5, y: 1, xanchor: 'right', xshift: undefined, hovertext: 'n' }, { x: 8, y: 0.97, xanchor: 'left', xshift: 4, hovertext: 'm' }],
    ])
  })
})

describe('withNotes', () => {
  it("bands before the layout's shapes, markers after its annotations; clipped to its x range", () => {
    const own = { shape: { type: 'line' as const, x0: 0, x1: 1, y0: 0, y1: 1 }, annotation: { text: 'own', x: 1, y: 1 } }
    const layout = { xaxis: { range: ['2013-01-01', '2020-01-01'] }, shapes: [own.shape], annotations: [own.annotation] }
    const notes: PlotNote[] = [{ id: 'old', title: 'Old', x0: '2010-01', x1: '2010-03' }, { id: 'e', title: 'E', x0: '2014-02', x1: '2014-12' }]
    const out = withNotes(layout, notes, { period: 'month' })
    expect([out.xaxis, out.shapes.map(s => 'name' in s ? s.name : 'own'), out.annotations.map(a => 'name' in a ? a.name : a.text)]).toEqual([
      layout.xaxis,
      ['pltly-note:e', 'own'],
      ['own', 'pltly-note:e'],
    ])
    expect(withNotes(layout, [])).toBe(layout)
  })

  it('a layout with no layers or x range of its own (a literal: `L` is inferred from it, not its constraint)', () => {
    const notes: PlotNote[] = [{ id: 'g', title: 'G', x0: 2020, x1: 2021 }]
    const out: { height: number } = withNotes({ height: 200 }, notes, { period: 'year' })
    expect(out).toEqual({ height: 200, ...noteLayers(notes, { period: 'year' }) })
  })
})

describe('noteHoverTrace', () => {
  it("a line in the unified hover box at each x a note covers (ctbk's empty months)", () => {
    const notes: PlotNote[] = [{ id: 'c', title: 'Station inactive', x0: '2023-09-16', x1: '2023-10-31' }]
    expect(noteHoverTrace(notes, ['2023-08', '2023-09', '2023-10', '2023-11'])).toEqual({
      type: 'scatter',
      mode: 'markers',
      name: 'notes',
      x: ['2023-09', '2023-10'],
      y: [0, 0],
      text: ['ⓘ Station inactive (Sep 16 – Oct 31, 2023)', 'ⓘ Station inactive (Sep 16 – Oct 31, 2023)'],
      marker: { opacity: 0 },
      showlegend: false,
      hovertemplate: '%{text}<extra></extra>',
    })
    expect(noteHoverTrace(notes, ['2024-01'])).toBe(null)
  })
})
