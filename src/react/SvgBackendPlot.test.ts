import { describe, it, expect } from 'vitest'
import { checkSvgProps } from './SvgBackendPlot'
import type { PlotProps } from './Plot'

const msg = (props: Partial<PlotProps>, provider = {}) => {
  try { checkSvgProps({ data: [], ...props } as PlotProps, provider) } catch (e) { return `${(e as Error).name}: ${(e as Error).message}` }
  return 'ok'
}

describe('checkSvgProps (<Plot backend="svg">)', () => {
  it('throws UnsupportedFeatureError naming unsupported props', () => {
    expect([
      msg({ customHover: {} as PlotProps['customHover'] }),
      msg({ brush: true }),
      msg({ linkedTraces: () => [] }),
      msg({ onClickAnnotation: () => {} }),
      msg({ onRelayout: () => {} }),
      msg({ fadeInactiveAxis: true }),
      msg({}, { legendLetterSpacing: 1 }),
      msg({ config: { scrollZoom: true } }),
      msg({ config: { editable: true } }),
    ]).toEqual([
      'UnsupportedFeatureError: <Plot backend="svg"> customHover',
      'UnsupportedFeatureError: <Plot backend="svg"> brush',
      'UnsupportedFeatureError: <Plot backend="svg"> linkedTraces',
      'UnsupportedFeatureError: <Plot backend="svg"> onClickAnnotation',
      'UnsupportedFeatureError: <Plot backend="svg"> onRelayout',
      'UnsupportedFeatureError: <Plot backend="svg"> fadeInactiveAxis',
      'UnsupportedFeatureError: <Plot backend="svg"> legendLetterSpacing',
      'UnsupportedFeatureError: <Plot backend="svg"> config.scrollZoom',
      'UnsupportedFeatureError: <Plot backend="svg"> config.editable',
    ])
  })

  it('accepts interaction props and no-op config', () => {
    expect(msg({
      soloMode: 'hide',
      activeStyle: () => ({ opacity: 1 }),
      onActiveTraceChange: () => {},
      fadeInactiveAxis: false,
      legendLetterSpacing: 0,
      config: { displayModeBar: false, responsive: true, scrollZoom: false },
    })).toBe('ok')
  })
})
