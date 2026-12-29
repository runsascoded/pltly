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
    expect(elements(html, 'svg')).toEqual([{ class: 'pltly-svg', width: '300', height: '200', viewBox: '0 0 300 200', 'font-family': '&quot;Open Sans&quot;, verdana, arial, sans-serif', 'text-rendering': 'geometricPrecision', style: 'display:block;overflow:visible' }])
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

describe('`bartextlayer`: bar labels with their bars, or over `layer: \'above\'` shapes', () => {
  const data = [0, 1].map(k => ({ type: 'bar' as const, name: `t${k}`, x: ['a', 'b'], y: [2 + k, 3 + k], text: ['x', 'y'], textposition: 'outside' as const, ...k && { opacity: 0.5 } }))
  const shapes = [{ type: 'line' as const, xref: 'paper' as const, x0: 0, x1: 1, y0: 2.5, y1: 2.5, line: { color: '#fff', width: 2 } }]
  /** The layers in paint order: bar groups (trace, opacity), labels, the shapes above, label groups. */
  const order = (layout: SvgPlotProps['layout']) => {
    const html = renderToStaticMarkup(<SvgPlot data={data} width={400} height={300} measureText={measureText} layout={{ showlegend: false, shapes, ...layout }} />)
    return Array.from(html.matchAll(/<(g|text)\b([^>]*)>/g), ([, , attrs]) => {
      const a = Object.fromEntries(Array.from(attrs.matchAll(/([\w:-]+)="([^"]*)"/g), m => [m[1], m[2]]))
      const cls = a.class?.split(' ')[0]
      return cls === 'pltly-bars' || cls === 'pltly-bartexts' ? `${cls.slice(6)} ${a['data-trace']}${a.opacity ? ` @${a.opacity}` : ''}`
        : cls === 'pltly-bartext' ? 'label'
          : cls === 'pltly-shapes-above' ? 'shapes-above'
            : null
    }).filter(Boolean)
  }
  it("`'traces'` (plotly's): each label after its bar, so the shapes above cover them", () => {
    expect(order({})).toEqual(['bars 0', 'label', 'label', 'bars 1 @0.5', 'label', 'label', 'shapes-above'])
    expect(order({ bartextlayer: 'traces' })).toEqual(order({}))
  })
  it("`'above'`: the labels over the shapes, each trace's faded as its bars", () => {
    expect(order({ bartextlayer: 'above' })).toEqual(['bars 0', 'bars 1 @0.5', 'shapes-above', 'bartexts 0', 'label', 'label', 'bartexts 1 @0.5', 'label', 'label'])
  })
})

describe('`layout.groupmeans`: lines over the bars, which a hovered or pinned legend item leaves alone', () => {
  // the first and last years' bars, narrowed when active, would pull a line from their bars' layout in
  const data = ["'21", "'22", "'23"].map((name, k) => ({ type: 'bar' as const, name, x: ['Jan', 'Feb'], y: [2 + 2 * k, 1 + k], text: ['x', 'y'], textposition: 'outside' as const }))
  const layout: SvgPlotProps['layout'] = { barmode: 'group', bartextlayer: 'above', groupmeans: { underlay: { width: 0 } }, yaxis: { range: [0, 10] } }
  const render = (props: Partial<SvgPlotProps>) => renderToStaticMarkup(<SvgPlot data={data} width={500} height={300} measureText={measureText} layout={layout} activeStyle={() => ({ width: 0.1 })} {...props} />)
  /** The lines' paths, and the layers in paint order. */
  const lines = (props: Partial<SvgPlotProps>) => {
    const html = render(props)
    const layers = elements(html, 'g').map(g => g.class?.split(' ')[0]).filter(c => ['pltly-shapes-above', 'pltly-groupmeans', 'pltly-bartexts'].includes(c))
    return { paths: elements(html.slice(html.indexOf('pltly-groupmeans')), 'path').slice(0, 2).map(p => p.d), layers: [...new Set(layers)] }
  }

  it('over the bars, under labels drawn above', () => {
    expect(lines({}).layers).toEqual(['pltly-groupmeans', 'pltly-bartexts'])
  })

  it("pinning the first or last year, faded (its bars narrowed), keeps every year's lines", () => {
    const idle = lines({}).paths
    expect(idle).toEqual(['M96.9,172L232.1,172', 'M265.9,196L401.1,196'])
    for (const soloTrace of ["'21", "'23"]) expect(lines({ soloTrace }).paths).toEqual(idle)
  })

  it("alone (`soloMode: 'hide'`), the y axis fits its bars, and Jan's line stays at every year's mean (4, of '23's 6)", () => {
    const html = render({ soloTrace: "'23", soloMode: 'hide' })
    const jan = elements(html.slice(html.indexOf('pltly-bars')), 'rect')[0]
    const [top, base] = [Number(jan.y), Number(jan.y) + Number(jan.height)]
    const [x0, y, x1] = lines({ soloTrace: "'23", soloMode: 'hide' }).paths[0].match(/[\d.]+/g)!.map(Number)
    expect([x0, x1, Math.round((base - y) / (base - top) * 100) / 100]).toEqual([96.9, 232.1, 0.67])
  })
})
