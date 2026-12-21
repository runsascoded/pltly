import { describe, it, expect } from 'vitest'
import { checkSvgProps } from './SvgBackend'
import type { PlotProps } from './Plot'

const msg = (props: Partial<PlotProps>, provider = {}) => {
  try { checkSvgProps({ data: [], ...props } as PlotProps, provider) } catch (e) { return `${(e as Error).name}: ${(e as Error).message}` }
  return 'ok'
}

describe('checkSvgProps', () => {
  it('throws UnsupportedFeatureError naming unsupported props', () => {
    expect([
      msg({ brush: true }),
      msg({ linkedTraces: () => [] }),
      msg({ onRelayout: () => {} }),
      msg({}, { legendLetterSpacing: 1 }),
      msg({ config: { scrollZoom: true } }),
      msg({ config: { editable: true } }),
    ]).toEqual([
      'UnsupportedFeatureError: <SvgBackend> brush',
      'UnsupportedFeatureError: <SvgBackend> linkedTraces',
      'UnsupportedFeatureError: <SvgBackend> onRelayout',
      'UnsupportedFeatureError: <SvgBackend> legendLetterSpacing',
      'UnsupportedFeatureError: <SvgBackend> config.scrollZoom',
      'UnsupportedFeatureError: <SvgBackend> config.editable',
    ])
  })

  it('accepts interaction props and no-op config', () => {
    expect(msg({
      soloMode: 'hide',
      activeStyle: () => ({ opacity: 1 }),
      onActiveTraceChange: () => {},
      onClickAnnotation: () => {},
      fadeInactiveAxis: true,
      legendLetterSpacing: 0,
      config: { displayModeBar: false, responsive: true, scrollZoom: false },
    })).toBe('ok')
  })
})
