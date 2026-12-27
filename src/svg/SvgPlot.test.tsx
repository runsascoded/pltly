import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { SvgPlot, type SvgPlotProps } from './SvgPlot'
import { pan } from './modules'
import type { MeasureText } from './legend'

/** Deterministic text measurement: 6px per char, ascent 10, descent 3. */
const measureText: MeasureText = (text, font) => ({ width: text.length * 6, height: font.size, ascent: 10, descent: 3 })

/** `<tag attr="…">` occurrences → their attributes, for exact structural assertions. */
function elements(html: string, tag: string): Record<string, string>[] {
  return Array.from(html.matchAll(new RegExp(`<${tag}\\b([^>]*)>`, 'g')), m =>
    Object.fromEntries(Array.from(m[1].matchAll(/([\w:-]+)="([^"]*)"/g), a => [a[1], a[2]])))
}

describe('SvgPlot (static markup)', () => {
  const layout = { width: 300, height: 200, margin: { l: 40, r: 20, t: 10, b: 30 }, showlegend: false }

  it('renders scene marks as plain SVG', () => {
    const html = renderToStaticMarkup(
      <SvgPlot
        data={[
          { type: 'bar', x: [1, 2], y: [2, 4], marker: { color: '#123456' } },
          { type: 'scatter', mode: 'lines+markers', x: [1, 2], y: [1, 3], line: { color: '#abcdef', dash: 'dash' }, marker: { size: 8 } },
        ]}
        layout={layout}
        measureText={measureText}
      />,
    )
    expect(elements(html, 'svg')).toEqual([{ class: 'pltly-svg', width: '300', height: '200', viewBox: '0 0 300 200', 'font-family': '&quot;Open Sans&quot;, verdana, arial, sans-serif', style: 'display:block;overflow:visible' }])
    // x range [0.5, 2.5] (bar extents) over 240px: 0.8-wide bars → 96px
    expect(elements(html, 'rect').filter(r => r.fill === '#123456').map(r => [r.x, r.width])).toEqual([['52', '96'], ['172', '96']])
    expect(elements(html, 'polyline').map(p => [p.stroke, p['stroke-width'], p['stroke-dasharray']])).toEqual([['#abcdef', '2', '9px,9px']])
    expect(elements(html, 'circle').map(c => [c.r, c.fill])).toEqual([['4', '#abcdef'], ['4', '#abcdef']])
  })

  it('renders multi-line tick labels as tspans', () => {
    const html = renderToStaticMarkup(
      <SvgPlot data={[{ type: 'scatter', mode: 'lines', x: [0, 1], y: [0, 1] }]} layout={{ ...layout, xaxis: { tickvals: [0.5], ticktext: ['a<br>b'] } }} measureText={measureText} />,
    )
    expect(elements(html, 'tspan').map(t => t.dy)).toEqual(['0em', '1.3em'])
    expect(Array.from(html.matchAll(/<tspan[^>]*>([^<]*)<\/tspan>/g), m => m[1])).toEqual(['a', 'b'])
  })
})

describe('gestures (the `pan` module)', () => {
  const data = [{ type: 'scatter' as const, mode: 'lines' as const, x: [0, 1], y: [0, 1] }]
  const fixed = { xaxis: { fixedrange: true }, yaxis: { fixedrange: true } }
  /** What drawing throws, as `<name>: <message>` (`onError={false}`: no error boundary). */
  const drawn = (props: Partial<SvgPlotProps>) => {
    try {
      renderToStaticMarkup(<SvgPlot data={data} width={300} height={200} measureText={measureText} onError={false} {...props} layout={{ showlegend: false, ...props.layout }} />)
      return 'drawn'
    } catch (e) { return `${(e as Error).name}: ${(e as Error).message}` }
  }
  const asks: Partial<SvgPlotProps>[] = [
    { layout: { dragmode: 'pan' } },
    { layout: { dragmode: 'zoom' }, scrollZoom: true },
    { touch: 'drag' },
    { layout: { dragmode: 'pan' }, scrollZoom: true, touch: 'drag' },
  ]
  const NEEDS = "(needs `pan` from 'pltly/svg/modules', in `modules`)"

  it('a plot that asks for them without it throws, naming the import', () => {
    expect(asks.map(drawn)).toEqual([
      `UnsupportedFeatureError: layout.dragmode ${NEEDS}`,
      `UnsupportedFeatureError: layout.dragmode, scrollZoom ${NEEDS}`,
      `UnsupportedFeatureError: touch: 'drag' ${NEEDS}`,
      `UnsupportedFeatureError: layout.dragmode, scrollZoom, touch: 'drag' ${NEEDS}`,
    ])
    expect(asks.map(props => drawn({ ...props, modules: [pan] }))).toEqual(asks.map(() => 'drawn'))
  })

  it('asking for nothing they could move needs nothing: plotly\'s default `\'zoom\'`, `dragmode: false`, fixed axes, `\'scrub\'`', () => {
    expect([
      {},
      { layout: { dragmode: false as const } },
      { layout: { dragmode: 'pan' as const, ...fixed }, scrollZoom: true, touch: 'drag' as const },
      { touch: 'scrub' as const },
    ].map(drawn)).toEqual(['drawn', 'drawn', 'drawn', 'drawn'])
  })

  it('`strict: false`: a warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      expect(drawn({ layout: { dragmode: 'pan' }, strict: false })).toBe('drawn')
      expect(warn.mock.calls).toEqual([[`pltly/svg: ignoring unsupported layout.dragmode ${NEEDS}`]])
    } finally { warn.mockRestore() }
  })
})

describe('legend items stay put when one is bold (pinned)', () => {
  const names = ['Ford', 'Honda', 'Chevrolet', 'Other makes']
  const data = names.map((name, i) => ({ type: 'bar' as const, name, x: ['a', 'b'], y: [i + 1, i + 2] }))
  /** Each item's hit box and text position, and the weights drawn. */
  const legend = (legendLayout: object, soloTrace: string | null) => {
    const html = renderToStaticMarkup(<SvgPlot data={data} width={500} height={300} measureText={measureText} soloTrace={soloTrace} layout={{ barmode: 'stack', legend: { traceorder: 'normal', ...legendLayout } }} />)
    const legendHtml = html.slice(html.indexOf('pltly-legend'))
    return {
      boxes: elements(legendHtml, 'rect').filter(r => r.class === 'pltly-legend-hit').map(({ x, y, width, height }) => [x, y, width, height].map(Number)),
      texts: elements(legendHtml, 'text').filter(t => t['text-anchor'] === 'start').map(t => [Number(t.x), Number(t.y)]),
      weights: elements(legendHtml, 'text').filter(t => t['text-anchor'] === 'start').map(t => t['font-weight'] ?? null),
    }
  }
  it.each([
    ['horizontal, centered', { orientation: 'h', x: 0.5, xanchor: 'center', y: -0.15 }],
    ['horizontal, left', { orientation: 'h', x: 0, y: -0.15 }],
    ['vertical', {}],
  ])('%s', (_, legendLayout) => {
    const idle = legend(legendLayout, null)
    const pinned = legend(legendLayout, 'Honda')
    expect(idle.boxes.length).toBe(4)
    expect(pinned.weights).toEqual([null, '600', null, null])
    expect({ boxes: pinned.boxes, texts: pinned.texts }).toEqual({ boxes: idle.boxes, texts: idle.texts })
  })
})

describe('a pinned legend item looks pinned (`legendPinStyle`)', () => {
  const data = ['Fatal', 'Injury', 'Other'].map((name, i) => ({ type: 'bar' as const, name, x: ['a', 'b'], y: [i + 1, i + 2] }))
  const legend = (props: Partial<SvgPlotProps>) => {
    const html = renderToStaticMarkup(<SvgPlot data={data} width={500} height={300} measureText={measureText} layout={{ legend: { traceorder: 'normal' } }} {...props} />)
    const pick = ({ x, y, width, height }: Record<string, string>) => [x, y, width, height].map(Number)
    return {
      pinned: elements(html, 'g').filter(g => g.class?.includes('pltly-legend-item--pinned')).map(g => g['data-name']),
      boxes: elements(html, 'rect').filter(r => r.class === 'pltly-legend-pin').map(pick),
      hits: elements(html, 'rect').filter(r => r.class === 'pltly-legend-hit').map(pick),
    }
  }
  it("pinned: a box behind the item, over its hit area (`'box'`, the default); `'none'`: just the class", () => {
    const pinned = legend({ soloTrace: 'Injury' })
    expect({ pinned: pinned.pinned, boxes: pinned.boxes }).toEqual({ pinned: ['Injury'], boxes: [pinned.hits[1]] })
    const none = legend({ soloTrace: 'Injury', legendPinStyle: 'none' })
    expect({ pinned: none.pinned, boxes: none.boxes }).toEqual({ pinned: ['Injury'], boxes: [] })
    const idle = legend({})
    expect({ pinned: idle.pinned, boxes: idle.boxes }).toEqual({ pinned: [], boxes: [] })
  })
})
