import { describe, expect, it } from 'vitest'
import { labelCoverageOptions, labelCoverageParam, labelCoverages, labelModes, labelOptions, labelParam, legendModeParam, modeParam, resolveLabelCoverage, resolveLabels, resolveMode, valueParam, type UrlCodec } from './plot-modes'

const codes = <T>(param: UrlCodec<T>, values: NoInfer<T>[]) => values.map(v => param.encode(v))

describe('URL codecs', () => {
  it('encode to one letter; the default is absent', () => {
    expect(codes(modeParam, ['lines', 'stack', 'group', null])).toEqual(['l', 's', 'g', undefined])
    expect(codes(valueParam, ['n', 'pct'])).toEqual([undefined, 'p'])
    expect(codes(labelParam, ['off', 'in', 'out', null])).toEqual(['0', 'i', 'o', undefined])
    expect(codes(legendModeParam, ['solo', 'highlight'])).toEqual([undefined, 'h'])
    expect(codes(labelCoverageParam, ['none', 'highs', 'all', null])).toEqual(['0', 'h', 'a', undefined])
  })
  it('decode back; unknown values give the default', () => {
    expect(['l', 's', 'g', 'x', '', undefined].map(modeParam.decode)).toEqual(['lines', 'stack', 'group', null, null, null])
    expect(['n', 'p', 'x', undefined].map(valueParam.decode)).toEqual(['n', 'pct', 'n', 'n'])
    expect(['0', 'i', 'o', 'x', undefined].map(labelParam.decode)).toEqual(['off', 'in', 'out', null, null])
    expect(['s', 'h', 'x', undefined].map(legendModeParam.decode)).toEqual(['solo', 'highlight', 'solo', 'solo'])
    expect(['0', 'h', 'a', 'x', undefined].map(labelCoverageParam.decode)).toEqual(['none', 'highs', 'all', null, null])
  })
})

describe('what a plot offers', () => {
  it('modes: the requested one if allowed, else the first', () => {
    expect([resolveMode('lines', ['stack', 'lines']), resolveMode('group', ['stack', 'lines']), resolveMode(null, ['stack', 'lines'])]).toEqual(['lines', 'stack', 'stack'])
  })
  it('labels: by mode; no totals above stacks that are all 100%', () => {
    expect([labelModes('lines', 'n'), labelModes('group', 'pct'), labelModes('stack', 'n'), labelModes('stack', 'pct'), labelModes('stack', 'pct', 'peak')])
      .toEqual([[], ['out', 'in', 'off'], ['in', 'out', 'off'], ['in', 'off'], ['in', 'out', 'off']])
    expect([resolveLabels('out', []), resolveLabels('out', ['in', 'off']), resolveLabels(null, ['out', 'in', 'off']), resolveLabels('off', ['out', 'in', 'off'])])
      .toEqual(['off', 'in', 'out', 'off'])
  })
  it('label options: always all three, each unavailable one saying why', () => {
    expect([
      labelOptions('stack', 'n'),
      labelOptions('lines', 'n'),
      labelOptions('stack', 'pct'),
      labelOptions('stack', 'pct', 'peak'),
      labelOptions('group', 'n', 'total', ['in', 'out']),
      labelOptions('stack', 'pct', 'total', ['in']),
    ]).toEqual([
      [{ mode: 'off' }, { mode: 'in' }, { mode: 'out' }],
      [{ mode: 'off' }, { mode: 'in', off: 'lines' }, { mode: 'out', off: 'lines' }],
      [{ mode: 'off' }, { mode: 'in' }, { mode: 'out', off: 'total' }],
      [{ mode: 'off' }, { mode: 'in' }, { mode: 'out' }],
      [{ mode: 'off' }, { mode: 'in', off: 'narrow' }, { mode: 'out', off: 'narrow' }],
      [{ mode: 'off' }, { mode: 'in', off: 'narrow' }, { mode: 'out', off: 'total' }],
    ])
  })
  it('label coverage: grouped bars, highs first; others none', () => {
    expect([labelCoverages('group'), labelCoverages('stack'), labelCoverages('lines')]).toEqual([['highs', 'all', 'none'], ['none'], ['none']])
    expect([resolveLabelCoverage(null, labelCoverages('group')), resolveLabelCoverage('all', labelCoverages('group')), resolveLabelCoverage('all', labelCoverages('stack'))])
      .toEqual(['highs', 'all', 'none'])
    expect([labelCoverageOptions('group'), labelCoverageOptions('stack'), labelCoverageOptions('lines')]).toEqual([
      [{ coverage: 'none' }, { coverage: 'highs' }, { coverage: 'all' }],
      [{ coverage: 'none' }, { coverage: 'highs', off: 'stack' }, { coverage: 'all', off: 'stack' }],
      [{ coverage: 'none' }, { coverage: 'highs', off: 'lines' }, { coverage: 'all', off: 'lines' }],
    ])
  })
})
