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
      msg({}, { legendLetterSpacing: 1 }),
      msg({ config: { scrollZoom: 'cartesian' } }),
      msg({ config: { editable: true } }),
      msg({ config: { touch: 'pinch' } as object }),
    ]).toEqual([
      'UnsupportedFeatureError: <SvgBackend> brush',
      'UnsupportedFeatureError: <SvgBackend> legendLetterSpacing',
      'UnsupportedFeatureError: <SvgBackend> config.scrollZoom',
      'UnsupportedFeatureError: <SvgBackend> config.editable',
      'UnsupportedFeatureError: <SvgBackend> config.touch',
    ])
  })

  it('accepts interaction props and no-op config', () => {
    expect(msg({
      soloMode: 'hide',
      activeStyle: () => ({ opacity: 1 }),
      onActiveTraceChange: () => {},
      onClickAnnotation: () => {},
      fadeInactiveAxis: true,
      linkedTraces: () => [],
      onRelayout: () => {},
      legendLetterSpacing: 0,
      config: { displayModeBar: false, responsive: true, scrollZoom: false },
    })).toBe('ok')
    expect([
      msg({ config: { scrollZoom: true } }),
      ...['scroll', 'drag', 'scrub'].map(touch => msg({ config: { touch } as object })),
    ]).toEqual(['ok', 'ok', 'ok', 'ok'])
  })
})
