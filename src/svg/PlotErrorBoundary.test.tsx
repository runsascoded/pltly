import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ErrorFrame } from './PlotErrorBoundary'
import { UnsupportedFeatureError } from './schema'

const error = new UnsupportedFeatureError('scatter.error_y')
const BOX = 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;box-sizing:border-box;padding:8px;overflow:hidden;text-align:center'
const frame = (box: string, contents: string) =>
  `<div class="pltly-svg-plot" style="width:600px" data-pltly-error="UnsupportedFeatureError: scatter.error_y"><div class="pltly-error" style="${box}">${contents}</div></div>`

describe('ErrorFrame', () => {
  const props = { error, className: 'pltly-svg-plot', width: 600, height: 220 }

  it('says the chart couldn\'t be drawn, and why, in the plot\'s font', () => {
    expect(renderToStaticMarkup(<ErrorFrame {...props} font={{ color: '#ddd', family: 'Inter' }} />)).toBe(frame(
      `${BOX};height:220px;color:#ddd;font-family:Inter`,
      '<div style="font-size:14px;opacity:0.6">This chart couldn&#x27;t be drawn</div>'
        + '<div style="font-size:12px;opacity:0.45">UnsupportedFeatureError: scatter.error_y</div>',
    ))
  })

  it('shows `fallback` in its place: content, a function of the error, or nothing', () => {
    expect(renderToStaticMarkup(<ErrorFrame {...props} fallback={<b>No chart</b>} />)).toBe(frame(`${BOX};height:220px`, '<b>No chart</b>'))
    expect(renderToStaticMarkup(<ErrorFrame {...props} fallback={e => <i>{e.message}</i>} />)).toBe(frame(`${BOX};height:220px`, '<i>scatter.error_y</i>'))
    expect(renderToStaticMarkup(<ErrorFrame {...props} fallback={null} />)).toBe(frame(`${BOX};height:220px`, ''))
  })
})
