import { describe, expect, it } from 'vitest'
import { contrast, contrastRatio, readableText } from '../core/color'
import { DEFAULT_COLORWAY } from '../core/colorway'
import { DARK_THEME, LIGHT_THEME } from '../core/theme'
import { defaultHovermode, traceColors, withHoverColors, withHoverLabelDefaults } from './hover-defaults'

const x = [1, 2, 3]
const bar = (name: string, more: object = {}) => ({ type: 'bar', name, x, y: x, ...more })
const line = (name: string, more: object = {}) => ({ type: 'scatter', name, x, y: x, ...more })
/** `<Plot>`'s themed layout: transparent paper */
const paper = { paper_bgcolor: 'transparent' }

describe('defaultHovermode', () => {
  it("'x unified' for bars and lines, 'y unified' for horizontal bars, 'closest' for markers or other types", () => {
    expect([
      defaultHovermode([bar('a'), bar('b')]),
      defaultHovermode([line('a'), line('b', { mode: 'lines+markers' })]),
      defaultHovermode([bar('a'), line('dots', { mode: 'markers' })]),
      defaultHovermode([bar('a', { orientation: 'h' }), bar('b', { orientation: 'h' })]),
      defaultHovermode([bar('a', { orientation: 'h' }), line('b')]),
      defaultHovermode([line('a', { mode: 'markers' }), line('b', { mode: 'markers+text' })]),
      defaultHovermode([{ type: 'heatmap', z: [[1]] }, line('a')]),
      defaultHovermode([{ type: 'histogram', x }]),
    ]).toEqual(['x unified', 'x unified', 'x unified', 'y unified', 'x unified', 'closest', 'closest', 'x unified'])
  })

  it('hidden traces count for nothing; none drawn, none', () => {
    expect([
      defaultHovermode([line('a', { mode: 'markers' }), bar('b', { visible: false })]),
      defaultHovermode([bar('a', { visible: false })]),
      defaultHovermode([]),
    ]).toEqual(['closest', undefined, undefined])
  })
})

describe('withHoverLabelDefaults', () => {
  const themed = { themed: true }

  it("sets `hovermode` only where the layout has none; a unified box on the theme's background", () => {
    expect(withHoverLabelDefaults(paper, DARK_THEME, { hovermode: 'x unified', ...themed }))
      .toEqual({ ...paper, hovermode: 'x unified', hoverlabel: { bgcolor: DARK_THEME.bg } })
    expect(withHoverLabelDefaults({ ...paper, hovermode: false }, DARK_THEME, { hovermode: 'x unified', ...themed }))
      .toEqual({ ...paper, hovermode: false })
  })

  it("per-point boxes on the theme's background and text (an opaque paper's background), both themes", () => {
    for (const theme of [DARK_THEME, LIGHT_THEME]) {
      expect(withHoverLabelDefaults({ ...paper, hovermode: 'closest' }, theme, themed))
        .toEqual({ ...paper, hovermode: 'closest', hoverlabel: { bgcolor: theme.bg, font: { color: theme.font } } })
    }
    expect(withHoverLabelDefaults({ paper_bgcolor: '#102030', font: { color: '#eee' }, hovermode: 'x' }, DARK_THEME, themed))
      .toEqual({ paper_bgcolor: '#102030', font: { color: '#eee' }, hovermode: 'x', hoverlabel: { bgcolor: '#102030', font: { color: '#eee' } } })
  })

  it("an app's background gets text that reads on it; its own text color stays", () => {
    const at = (hoverlabel: object) => withHoverLabelDefaults({ ...paper, hovermode: 'closest', hoverlabel }, LIGHT_THEME, { themed: false }).hoverlabel
    expect([
      at({ bgcolor: '#e76624' }),
      at({ bgcolor: '#1a1a2e' }),
      at({ bgcolor: '#e76624', font: { color: 'white', size: 11 } }),
    ]).toEqual([
      // plotly's `contrast` would give #444 (2.9:1)
      { bgcolor: '#e76624', font: { color: '#000' } },
      { bgcolor: '#1a1a2e', font: { color: '#fff' } },
      { bgcolor: '#e76624', font: { color: 'white', size: 11 } },
    ])
  })

  it("`bgcolor: 'trace'`: plotly's boxes in their trace's color, in any mode; unthemed, no background of its own", () => {
    expect(withHoverLabelDefaults({ ...paper, hovermode: 'x', hoverlabel: { bgcolor: 'trace', namelength: -1 } }, DARK_THEME, themed))
      .toEqual({ ...paper, hovermode: 'x', hoverlabel: { namelength: -1 } })
    expect(withHoverLabelDefaults({ ...paper, hoverlabel: { bgcolor: 'trace' } }, DARK_THEME, { hovermode: 'x unified', ...themed }))
      .toEqual({ ...paper, hovermode: 'x unified', hoverlabel: { bgcolor: DARK_THEME.bg } })
    expect(withHoverLabelDefaults({ ...paper, hovermode: 'closest' }, DARK_THEME, { themed: false }))
      .toEqual({ ...paper, hovermode: 'closest' })
  })
})

describe('traceColors', () => {
  it("own colors (a line's line, a bar's marker), else the colorway's, skipping hidden traces; per-point colors, null", () => {
    expect(traceColors([
      line('a'),
      bar('b', { visible: false }),
      bar('c', { marker: { color: '#123456' } }),
      line('d', { line: { color: 'red' }, marker: { color: 'blue' } }),
      line('e', { mode: 'markers', line: { color: 'red' }, marker: { color: 'blue' } }),
      bar('f', { marker: { color: ['red', 'blue', 'green'] } }),
      bar('g'),
    ])).toEqual([DEFAULT_COLORWAY[0], DEFAULT_COLORWAY[1], '#123456', 'red', 'blue', null, DEFAULT_COLORWAY[5]])
  })
})

describe('withHoverColors', () => {
  it("on the layout's background, each trace's color as its border (its own, or the layout's, stays)", () => {
    const layout = { hovermode: 'closest', hoverlabel: { bgcolor: '#fff', font: { color: '#212529' } } }
    expect(withHoverColors([line('a'), line('b', { hoverlabel: { bordercolor: 'black' } }), bar('c', { marker: { color: ['red'] } })], layout))
      .toEqual([line('a', { hoverlabel: { bordercolor: DEFAULT_COLORWAY[0] } }), line('b', { hoverlabel: { bordercolor: 'black' } }), bar('c', { marker: { color: ['red'] } })])
    const data = [line('a')]
    expect(withHoverColors(data, { ...layout, hoverlabel: { ...layout.hoverlabel, bordercolor: 'gray' } })).toEqual(data)
  })

  it("on the trace's color, text that reads on it where plotly's pick doesn't; unified hover, the same traces", () => {
    const data = [bar('blue'), bar('orange'), bar('own', { marker: { color: '#e76624' }, hoverlabel: { font: { size: 10 } } })]
    expect(withHoverColors(data, { hovermode: 'x' })).toEqual([
      bar('blue'),
      bar('orange', { hoverlabel: { font: { color: '#000' } } }),
      bar('own', { marker: { color: '#e76624' }, hoverlabel: { font: { size: 10, color: '#000' } } }),
    ])
    expect(withHoverColors(data, { hovermode: 'x unified' })).toBe(data)
  })

  it('per-point text reads (4.5:1) on every colorway color and crash orange, in both themes, themed or on the trace', () => {
    const colors = [...DEFAULT_COLORWAY, '#e76624']
    const ratios = (theme: typeof DARK_THEME, bgcolor?: string) => {
      const layout: { hovermode?: unknown, hoverlabel?: { bgcolor?: string, font?: { color?: string } } } =
        withHoverLabelDefaults({ ...paper, hovermode: 'closest', ...bgcolor && { hoverlabel: { bgcolor } } }, theme, { themed: true })
      const traces = withHoverColors(colors.map(c => bar(c, { marker: { color: c } })), layout)
      return traces.map((t, i) => {
        const box = layout.hoverlabel?.bgcolor ?? colors[i]
        const text = (t as { hoverlabel?: { font?: { color?: string } } }).hoverlabel?.font?.color ?? layout.hoverlabel?.font?.color ?? contrast(box)
        return contrastRatio(text, box) >= 4.5
      })
    }
    for (const theme of [DARK_THEME, LIGHT_THEME]) {
      expect([ratios(theme), ratios(theme, 'trace')]).toEqual([colors.map(() => true), colors.map(() => true)])
    }
  })
})

describe('readableText', () => {
  it("the first preferred color that reads, else plotly's pick if it reads, else black or white", () => {
    expect([
      readableText('#ffffff', ['#bbb', '#212529']),
      readableText('#ffffff'),
      readableText('#ff7f0e'),
      readableText('#1f77b4'),
      readableText('rgba(0, 0, 0, 0.9)'),
    ]).toEqual(['#212529', '#444', '#000', '#fff', '#fff'])
  })
})
