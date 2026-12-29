import { describe, expect, it } from 'vitest'
import { cellKey, csvFileName, figureTable as figureTableOf, formatCell, pointX, roundCell, toCsv, type DataTable, type FigureTableOpts, type TableLayout } from './table'

/** Traces with the fields a figure has, beyond those `figureTable` reads */
const figureTable = (data: Record<string, unknown>[], layout?: TableLayout, opts?: FigureTableOpts) => figureTableOf(data, layout, opts)

/** A table's cells as it shows them (its `format`) */
const shown = ({ rows, format }: DataTable) => rows.map(r => r.map((c, i) => format!(c, i)))
const plain = ({ columns, rows }: DataTable) => ({ columns, rows })

describe('figureTable', () => {
  it('stacked bars: rows by year, a Total; helpers left out', () => {
    const table = figureTable([
      { type: 'bar', name: 'Fatal', x: [2024, 2023], y: [685, 606] },
      { type: 'bar', name: 'Injury', x: [2023, 2024, 2025], y: [53000, 59000, 58000] },
      { type: 'scatter', name: 'Total (12mo)', showlegend: false, x: [2023, 2024], y: [1, 2] },
      { type: 'scatter', name: 'Band', fill: 'toself', x: [2023, 2024, 2024, 2023], y: [1, 2, 3, 4] },
      { type: 'scatter', name: 'Note', meta: { table: false }, x: [2023], y: [5] },
      { type: 'bar', name: 'Hidden', visible: false, x: [2023], y: [6] },
      { type: 'bar', x: [2023], y: [7] },
    ], { barmode: 'stack' })
    expect(plain(table)).toEqual({
      columns: ['Year', 'Fatal', 'Injury', 'Total'],
      rows: [
        [2023, 606, 53000, 53606],
        [2024, 685, 59000, 59685],
        [2025, null, 58000, 58000],
      ],
    })
    expect(shown(table)).toEqual([
      ['2023', '606', '53,000', '53,606'],
      ['2024', '685', '59,000', '59,685'],
      ['2025', '', '58,000', '58,000'],
    ])
  })

  it("a Total sums bars, not a line over them; none for grouped bars, or one stacked series", () => {
    const data = [
      { type: 'bar', name: 'a', x: [1], y: [1] },
      { type: 'bar', name: 'b', x: [1], y: [2] },
      { type: 'scatter', name: '12-mo avg', x: [1], y: [1.5] },
    ]
    expect(plain(figureTable(data, { barmode: 'relative' }))).toEqual({ columns: ['x', 'a', 'b', '12-mo avg', 'Total'], rows: [[1, 1, 2, 1.5, 3]] })
    expect(plain(figureTable(data, { barmode: 'group' }))).toEqual({ columns: ['x', 'a', 'b', '12-mo avg'], rows: [[1, 1, 2, 1.5]] })
    expect(plain(figureTable(data.slice(0, 1), { barmode: 'stack' }))).toEqual({ columns: ['x', 'a'], rows: [[1, 1]] })
    expect(plain(figureTable(data.slice(2), {}, { total: true }))).toEqual({ columns: ['x', '12-mo avg', 'Total'], rows: [[1, 1.5, 1.5]] })
    expect(plain(figureTable(data, { barmode: 'stack' }, { total: false })).columns).toEqual(['x', 'a', 'b', '12-mo avg'])
  })

  it("bars of one name (and legendgroup) sum: a stack's parts; a y2 header carries its tick suffix", () => {
    // nj-crashes' "Traffic Deaths vs. Homicides": homicides counted, then estimated (`base`), both "Homicides"
    const table = figureTable([
      { type: 'bar', name: 'Car crash deaths', x: [2001, 2002], y: [747, 772], offsetgroup: 'deaths' },
      { type: 'bar', name: 'Homicides', x: [2001, 2002], y: [330.5, 0], offsetgroup: 'homicides' },
      { type: 'bar', name: 'Homicides', x: [2001, 2002], y: [0.1, 0.2], base: [330.5, 0], offsetgroup: 'homicides' },
      { type: 'scatter', mode: 'none', name: 'Ratio range', fill: 'toself', yaxis: 'y2', x: [2001, 2002, 2002, 2001], y: [3, 3, 2, 2] },
      { type: 'scatter', name: 'Ratio', yaxis: 'y2', x: [2001, 2002], y: [2.26, null], hovertemplate: '%{customdata}<extra></extra>' },
    ], { yaxis2: { overlaying: 'y', ticksuffix: '×' } })
    expect(plain(table)).toEqual({
      columns: ['Year', 'Car crash deaths', 'Homicides', 'Ratio (×)'],
      rows: [
        [2001, 747, 330.6, 2.26],
        [2002, 772, 0.2, null],
      ],
    })
    expect(shown(table)).toEqual([['2001', '747', '330.60', '2.26'], ['2002', '772', '0.20', '']])
  })

  it('a shown name in two legendgroups: two columns, named by group; a hidden part with a new name stays out', () => {
    expect(plain(figureTable([
      { type: 'bar', name: 'Drivers', legendgroup: 'NJ', x: [2024], y: [10] },
      { type: 'bar', name: 'Drivers', legendgroup: 'NY', x: [2024], y: [20] },
      { type: 'bar', name: 'Drivers (projected)', legendgroup: 'NJ', showlegend: false, x: [2024], y: [3] },
      { type: 'bar', name: 'Drivers', legendgroup: 'NJ', showlegend: false, x: [2024], y: [1] },
    ]))).toEqual({
      columns: ['Year', 'Drivers (NJ)', 'Drivers (NY)'],
      rows: [[2024, 11, 20]],
    })
  })

  it("a line's parts (one name and group): its first value at each x; σ bands and a smoothed line's raw one stay out", () => {
    // nj-crashes' YTD chart, past years: solid to today, faded after (sharing today)
    expect(plain(figureTable([
      { type: 'scatter', name: "'24", legendgroup: "'24", x: ['2026-01-01', '2026-01-02'], y: [1, 3] },
      { type: 'scatter', name: "'24", legendgroup: "'24", showlegend: false, x: ['2026-01-02', '2026-01-03'], y: [3, 4] },
      { type: 'scatter', name: 'loss -σ', legendgroup: 'loss', showlegend: false, x: ['2026-01-01'], y: [0.5] },
      { type: 'scatter', name: 'loss (raw)', legendgroup: 'loss', showlegend: false, x: ['2026-01-01'], y: [0.9] },
      { type: 'scatter', name: 'loss', legendgroup: 'loss', x: ['2026-01-01'], y: [0.8] },
    ]))).toEqual({
      columns: ['Date', "'24", 'loss'],
      rows: [['2026-01-01', 1, 0.8], ['2026-01-02', 3, null], ['2026-01-03', 4, null]],
    })
  })

  it("`visible: 'legendonly'`: left out, unless asked for", () => {
    const data = [
      { type: 'bar', name: 'a', x: ['2024-01', '2024-02'], y: [1, 2] },
      { type: 'bar', name: 'b', visible: 'legendonly', x: ['2024-01'], y: [3] },
    ]
    expect(plain(figureTable(data))).toEqual({ columns: ['Month', 'a'], rows: [['2024-01', 1], ['2024-02', 2]] })
    expect(plain(figureTable(data, {}, { legendonly: true }))).toEqual({ columns: ['Month', 'a', 'b'], rows: [['2024-01', 1, 3], ['2024-02', 2, null]] })
  })

  it('dates sort, then show as `formatX` gives them; `Date`s as their local dates', () => {
    expect(plain(figureTable([
      { type: 'scatter', name: "'26", x: ['2026-01-01', '2026-01-02'], y: [1, 2] },
      { type: 'scatter', name: "'25", x: [new Date(2025, 11, 31), new Date(2026, 0, 1)], y: [5, 6] },
    ], {}, { formatX: x => String(x).slice(5) }))).toEqual({
      columns: ['Date', "'26", "'25"],
      rows: [['12-31', null, 5], ['01-01', 1, 6], ['01-02', 2, null]],
    })
  })

  it("categories keep the traces' order (or `categoryarray`'s); numbers on a category axis too", () => {
    expect(plain(figureTable([
      { type: 'bar', name: '2024', x: ['Jan', 'Feb', 'Mar'], y: [1, 2, 3] },
      { type: 'bar', name: '2025', x: ['Apr', 'Jan'], y: [4, 5] },
    ]))).toEqual({
      columns: ['Month', '2024', '2025'],
      rows: [['Jan', 1, 5], ['Feb', 2, null], ['Mar', 3, null], ['Apr', null, 4]],
    })
    expect(plain(figureTable([
      { type: 'bar', name: 'n', x: ['b', 'a', 'z'], y: [1, 2, 3] },
    ], { xaxis: { categoryarray: ['a', 'b'] } })).rows).toEqual([['a', 2], ['b', 1], ['z', 3]])
    expect(plain(figureTable([
      { type: 'bar', name: 'n', x: [3, 1, 2], y: [1, 2, 3] },
    ], { xaxis: { type: 'category' } })).rows).toEqual([[3, 1], [1, 2], [2, 3]])
  })

  it("horizontal bars: rows by y, values from x; headers from the axes' titles", () => {
    const table = figureTable([
      { type: 'bar', orientation: 'h', name: 'Deaths', x: [12, 1500.5], y: ['Bergen', 'Essex'], xhoverformat: ',.1f' },
    ], { xaxis: { ticksuffix: ' people' }, yaxis: { title: { text: 'County' } } })
    expect(plain(table)).toEqual({ columns: ['County', 'Deaths (people)'], rows: [['Bergen', 12], ['Essex', 1500.5]] })
    expect(shown(table)).toEqual([['Bergen', '12.0'], ['Essex', '1,500.5']])
    expect(figureTable([{ type: 'bar', orientation: 'h', name: 'n', x: [1], y: ['a'] }]).columns).toEqual(['y', 'n'])
  })

  it("a column shows numbers as its hover does: `yhoverformat`, `%{y:…}`, or the axis' `hoverformat`", () => {
    const table = figureTable([
      { type: 'bar', name: 'pct', x: [1], y: [12.345], hovertemplate: 'Fatal: %{y:.1f}%<extra></extra>' },
      { type: 'bar', name: 'n', x: [1], y: [-12345.678], yhoverformat: ',.0f' },
      { type: 'scatter', name: 'r', yaxis: 'y2', x: [1], y: [0.5] },
      { type: 'scatter', name: 'd', x: [1], y: [-1234.5], yhoverformat: '%Y' },
    ], { xaxis: { title: 'Step' }, yaxis2: { hoverformat: '.0%' } })
    expect(table.columns).toEqual(['Step', 'pct', 'n', 'r', 'd'])
    expect(shown(table)).toEqual([['1', '12.3', '-12,346', '50%', '-1,234.50']])
  })

  it("a rounded CSV: numbers as the table shows them, without thousands separators, currency or SI prefixes", () => {
    const table = figureTable([
      { type: 'bar', name: 'pct', x: [2024], y: [12.345], hovertemplate: 'Fatal: %{y:.1f}%<extra></extra>' },
      { type: 'bar', name: 'n', x: [2024], y: [-12345.678], yhoverformat: ',.0f' },
      { type: 'bar', name: 'usd', x: [2024], y: [1234.5], yhoverformat: '$,.2f' },
      { type: 'bar', name: 'si', x: [2024], y: [123456], yhoverformat: '.3s' },
      { type: 'scatter', name: 'rate', yaxis: 'y2', x: [2024], y: [0.296187685369063] },
      { type: 'scatter', name: 'share', yaxis: 'y2', x: [2024], y: [0.5], yhoverformat: '.1%' },
      { type: 'scatter', name: 'big', x: [2024], y: [1234567] },
    ])
    expect(shown(table)).toEqual([['2024', '12.3', '-12,346', '$1,234.50', '123k', '0.30', '50.0%', '1,234,567']])
    expect(toCsv(table, { rounded: true })).toBe('Year,pct,n,usd,si,rate,share,big\n2024,12.3,-12346,1234.50,123000,0.30,50.0%,1234567\n')
    expect(toCsv(table)).toBe('Year,pct,n,usd,si,rate,share,big\n2024,12.345,-12345.678,1234.5,123456,0.296187685369063,0.5,1234567\n')
  })

  it("a stack's Total takes its parts' format when they share one", () => {
    const table = figureTable([
      { type: 'bar', name: 'a', x: [1], y: [1.26], yhoverformat: '.1f' },
      { type: 'bar', name: 'b', x: [1], y: [2.22], yhoverformat: '.1f' },
    ], { barmode: 'stack' })
    expect(shown(table)).toEqual([['1', '1.3', '2.2', '3.5']])
  })

  it("a part (`meta.table.part`): its series' column sums it, a column of its own follows; all-null cells blank", () => {
    // crashes' homicides chart: counted homicides, the estimated part on them (`base`), no bar in a year with no reports
    const years = [2021, 2022, 2023]
    const counted = [10, 8.5, null]
    const estimated = [0, 1.5, null]
    const table = figureTable([
      { type: 'bar', name: 'Car crash deaths', x: years, y: [30, 28, 31] },
      { type: 'bar', name: 'Homicides', x: years, y: counted },
      { type: 'bar', name: 'Homicides', x: years, y: estimated, base: counted, meta: { table: { part: 'estimated' } } },
      { type: 'scatter', name: 'Ratio range', x: [2021, 2022, 2022, 2021], y: [3, 3.3, 2.8, 3], yaxis: 'y2', fill: 'toself' },
      { type: 'scatter', name: 'Ratio', x: years, y: [3, 2.8, null], yaxis: 'y2' },
    ], { yaxis2: { ticksuffix: '×' } })
    expect(plain(table)).toEqual({
      columns: ['Year', 'Car crash deaths', 'Homicides', 'Homicides (estimated)', 'Ratio (×)'],
      rows: [[2021, 30, 10, 0, 3], [2022, 28, 10, 1.5, 2.8], [2023, 31, null, null, null]],
    })
    expect(shown(table)).toEqual([['2021', '30', '10', '0', '3'], ['2022', '28', '10', '1.50', '2.80'], ['2023', '31', '', '', '']])
    expect(toCsv(table)).toBe('Year,Car crash deaths,Homicides,Homicides (estimated),Ratio (×)\n2021,30,10,0,3\n2022,28,10,1.5,2.8\n2023,31,,,\n')
  })

  it('`meta.table.column` names a part; a Total leaves parts out; a part listed first still follows its series', () => {
    expect(plain(figureTable([
      { type: 'bar', name: 'Fatal', x: [1, 2], y: [1, 2], meta: { table: { column: 'Fatal, projected' } } },
      { type: 'bar', name: 'Fatal', x: [1, 2], y: [10, 20] },
      { type: 'bar', name: 'Injury', x: [1, 2], y: [100, 200] },
    ], { barmode: 'stack' }))).toEqual({
      columns: ['x', 'Fatal', 'Fatal, projected', 'Injury', 'Total'],
      rows: [[1, 11, 1, 100, 111], [2, 22, 2, 200, 222]],
    })
  })

  it("`columnTraces`: each column's traces in `data` (a part's in its own too), a Total's none; `pointX` finds a point's row", () => {
    const data = [
      { type: 'bar', name: 'skip', x: [1], y: [1], showlegend: false },
      { type: 'bar', name: 'Fatal', x: [1, 2], y: [1, 2] },
      { type: 'bar', name: 'Injury', x: [1, 2], y: [10, 20] },
      { type: 'bar', name: 'Fatal', x: [1, 2], y: [3, 4], meta: { table: { part: 'projected' } } },
    ]
    const table = figureTable(data, { barmode: 'stack' })
    expect([table.columns, table.columnTraces]).toEqual([['x', 'Fatal', 'Fatal (projected)', 'Injury', 'Total'], [[1, 3], [3], [2], []]])
    const keys = table.rows.map(r => cellKey(r[0]))
    expect([pointX(data[2], 1), keys.indexOf(cellKey(pointX(data[2], 1)))]).toEqual([2, 1])
    expect([pointX({ type: 'bar', orientation: 'h', x: [5], y: ['a'] }, 0), pointX({ y: [5, 6] }, 1), pointX({ x: [new Date(2024, 4, 1)] }, 0)])
      .toEqual(['a', 1, '2024-05-01'])
  })

  it('sums without float noise; numeric strings count; no traces, no rows', () => {
    expect(plain(figureTable([
      { type: 'bar', name: 'a', x: [1], y: [0.1] },
      { type: 'bar', name: 'a', x: [1], y: ['0.2'] },
      { type: 'bar', name: 'b', x: [1], y: ['n/a'] },
    ]))).toEqual({ columns: ['x', 'a', 'b'], rows: [[1, 0.3, null]] })
    expect(plain(figureTable([]))).toEqual({ columns: ['x'], rows: [] })
  })
})

describe('formatCell', () => {
  it('thousands separators, 2 decimals unless whole; x values as they are', () => {
    expect([formatCell(1234567, 1), formatCell(-0.5, 1), formatCell(2024, 0), formatCell(1234.5, 0), formatCell(null, 1), formatCell('Jan', 1)])
      .toEqual(['1,234,567', '-0.50', '2024', '1234.5', '', 'Jan'])
  })
})

describe('roundCell', () => {
  it('whole numbers as they are, others to 2 decimals; x values as they are', () => {
    expect([roundCell(1234567, 1), roundCell(-0.505, 1), roundCell(1234.5, 0), roundCell(null, 1), roundCell('Jan', 1)])
      .toEqual(['1234567', '-0.51', '1234.5', '', 'Jan'])
  })
})

describe('toCsv', () => {
  it('quotes cells with commas, quotes or line breaks; nulls blank; raw numbers', () => {
    expect(toCsv({ columns: ['County', 'n, total'], rows: [['Bergen, NJ', 1234.5678], ['"X"', null], ['a\nb', -1]] })).toBe(
      'County,"n, total"\n"Bergen, NJ",1234.5678\n"""X""",\n"a\nb",-1\n',
    )
  })
})

describe('csvFileName', () => {
  it('a slug of the name', () => {
    expect([csvFileName('NJ DOT Crash Data: People, by Victim Type'), csvFileName(''), csvFileName()])
      .toEqual(['nj-dot-crash-data-people-by-victim-type.csv', 'data.csv', 'data.csv'])
  })
})
