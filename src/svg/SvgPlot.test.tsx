import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { SvgPlot } from './SvgPlot'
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
