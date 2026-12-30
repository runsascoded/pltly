import { afterEach, describe, it, expect, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { checkSvgProps, SvgBackend, type SvgBackendProps } from './SvgBackend'
import type { PlotProps } from './Plot'
import { pan } from '../svg/modules'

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
      msg({ config: { touch: 'scrub', scrub: 'vertical' } as object }),
    ]).toEqual([
      'UnsupportedFeatureError: <SvgBackend> brush',
      'UnsupportedFeatureError: <SvgBackend> legendLetterSpacing',
      'UnsupportedFeatureError: <SvgBackend> config.scrollZoom',
      'UnsupportedFeatureError: <SvgBackend> config.editable',
      'UnsupportedFeatureError: <SvgBackend> config.touch',
      'UnsupportedFeatureError: <SvgBackend> config.scrub',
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
      ...['sideways', 'any'].map(scrub => msg({ config: { touch: 'scrub', scrub } as object })),
    ]).toEqual(['ok', 'ok', 'ok', 'ok', 'ok', 'ok'])
  })
})

describe('<SvgBackend> on a touch device (no `(hover: hover)`, as in Node)', () => {
  afterEach(() => { vi.restoreAllMocks() })
  const data: SvgBackendProps['data'] = [{ type: 'scatter', mode: 'lines', x: [0, 1], y: [0, 1] }]
  const NEEDS = "(needs `pan` from 'pltly/svg/modules', in `modules`)"
  /** What drawing throws, as `<name>: <message>` (`onError: false`: no error boundary). */
  const drawn = (props: Partial<SvgBackendProps>) => {
    try {
      renderToStaticMarkup(createElement(SvgBackend, { data, onError: false, ...props }))
      return 'drawn'
    } catch (e) { return `${(e as Error).name}: ${(e as Error).message}` }
  }

  it('a plot that asks for gestures without `pan` says it needs it, as on a desktop (the mobile layout, which turns dragging off, steps aside)', () => {
    // (React's `useLayoutEffect`-on-the-server warnings)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect([
      drawn({ layout: { dragmode: 'pan' } }),
      drawn({ config: { scrollZoom: true } }),
      drawn({ layout: { dragmode: 'pan' }, modules: [pan] }),
      drawn({ layout: { dragmode: 'pan' }, disableMobileFix: true, modules: [pan] }),
      drawn({}),
    ]).toEqual([
      `UnsupportedFeatureError: layout.dragmode ${NEEDS}`,
      `UnsupportedFeatureError: scrollZoom ${NEEDS}`,
      'drawn',
      'drawn',
      'drawn',
    ])
  })
})
