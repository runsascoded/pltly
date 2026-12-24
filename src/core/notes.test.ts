import { describe, expect, it } from 'vitest'
import { inAnyNote, noteColors, noteDates, noteIdOf, noteName, notesAt, type PlotNote } from './notes'

const ids = (ns: readonly { id: string }[]) => ns.map(n => n.id)

describe('notesAt', () => {
  it('years: numbers, inclusive', () => {
    const notes: PlotNote[] = [{ id: 'gap', title: 'Gap', x0: 2013, x1: 2018 }, { id: 'pt', title: 'Point', x: 2020 }]
    expect([2012, 2013, 2015, 2018, 2019, 2020].map(x => ids(notesAt(notes, x)))).toEqual([[], ['gap'], ['gap'], ['gap'], [], ['pt']])
  })

  it('months, and an x of any precision they overlap', () => {
    const notes: PlotNote[] = [{ id: 'e', title: 'Closed weekends', x0: '2014-02', x1: '2014-12' }]
    const xs = ['2014-01', '2014-02', '2014-12', '2014-12-31', '2014-12-31 23:00', '2015-01', '2015-01-01', '2014']
    expect(xs.map(x => ids(notesAt(notes, x)))).toEqual([[], ['e'], ['e'], ['e'], ['e'], [], [], ['e']])
  })

  it('days: a month they touch is covered', () => {
    const notes: PlotNote[] = [{ id: 'c', title: 'Inactive', x0: '2023-08-31', x1: '2023-10-29' }]
    expect(['2023-07', '2023-08', '2023-09', '2023-10', '2023-11'].map(x => inAnyNote(notes, x))).toEqual([false, true, true, true, false])
  })

  it('years (numbers) against dates', () => {
    const notes: PlotNote[] = [{ id: 'gap', title: 'Gap', x0: 2013, x1: 2018 }]
    expect(['2012-12', '2013-01', '2018-12-31', '2019-01'].map(x => inAnyNote(notes, x))).toEqual([false, true, true, false])
  })

  it('an instant point note', () => {
    const notes: PlotNote[] = [{ id: 'm', title: 'Method change', x: '2020-03-15 12:00' }]
    expect(['2020-03', '2020-03-15', '2020-03-16', '2020-03-15 12:00', '2020-03-15 13:00'].map(x => inAnyNote(notes, x))).toEqual([true, true, false, true, false])
  })
})

describe('noteDates', () => {
  it('by precision', () => {
    const notes: PlotNote[] = [
      { id: 'a', title: '', x0: 2013, x1: 2018 },
      { id: 'b', title: '', x0: 2020, x1: 2020 },
      { id: 'c', title: '', x0: '2014-02', x1: '2014-12' },
      { id: 'd', title: '', x0: '2014-02', x1: '2014-02' },
      { id: 'e', title: '', x0: '2023-08-31', x1: '2023-10-29' },
      { id: 'f', title: '', x0: '2024-01-13', x1: '2025-02-02' },
      { id: 'g', title: '', x: '2020-03' },
      { id: 'h', title: '', x0: 2013, x1: '2014-06' },
      { id: 'i', title: '', x0: '2013', x1: '2015' },
      { id: 'j', title: '', x: '2020-03-15 12:00' },
    ]
    expect(notes.map(noteDates)).toEqual([
      '2013–2018',
      '2020',
      "Feb '14 – Dec '14",
      "Feb '14",
      'Aug 31 – Oct 29, 2023',
      'Jan 13, 2024 – Feb 2, 2025',
      "Mar '20",
      "2013 – Jun '14",
      '2013–2015',
      'Mar 15, 2020',
    ])
  })
})

describe('colors and names', () => {
  it('a severity\'s colors, on a dark page, with overrides', () => {
    expect([noteColors(), noteColors('warning', true), noteColors('caveat', false, { caveat: { ink: '#000' } })]).toEqual([
      { fill: 'rgba(96, 144, 216, 0.13)', line: 'rgba(96, 144, 216, 0.45)', ink: '#4a78c0' },
      { fill: 'rgba(216, 96, 96, 0.13)', line: 'rgba(216, 96, 96, 0.45)', ink: '#f0a0a0' },
      { fill: 'rgba(216, 176, 96, 0.13)', line: 'rgba(216, 176, 96, 0.45)', ink: '#000' },
    ])
  })

  it('a band\'s or marker\'s `name` holds its note\'s id', () => {
    expect([noteName('a:b'), noteIdOf(noteName('a:b')), noteIdOf('other'), noteIdOf(undefined)]).toEqual(['pltly-note:a:b', 'a:b', null, null])
  })
})
