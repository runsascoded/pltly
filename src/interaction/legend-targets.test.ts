import { describe, expect, it } from 'vitest'
import { traceActivity, fadeTargets } from './fade'
import { legendNames, legendTargets, splitTargets, toggleHidden, togglesTraces, withHidden } from './legend-targets'

describe('legendTargets', () => {
  it('defaults: both targets highlight the trace and pin it', () => {
    const t = legendTargets()
    expect(t).toEqual({ swatch: { click: 'pin', hover: 'trace' }, label: { click: 'pin', hover: 'trace' } })
    expect([splitTargets(t), togglesTraces(t)]).toEqual([false, false])
  })
  it("`itemclick` sets both targets' click; each target's own wins", () => {
    expect(legendTargets({ itemclick: 'toggle' })).toEqual({ swatch: { click: 'toggle', hover: 'trace' }, label: { click: 'toggle', hover: 'trace' } })
    expect(legendTargets({ itemclick: false, label: { click: 'pin' } })).toEqual({ swatch: { click: false, hover: 'trace' }, label: { click: 'pin', hover: 'trace' } })
    const t = legendTargets({ swatch: { click: 'toggle' }, label: { hover: 'group' } })
    expect(t).toEqual({ swatch: { click: 'toggle', hover: 'trace' }, label: { click: 'pin', hover: 'group' } })
    expect([splitTargets(t), togglesTraces(t)]).toEqual([true, true])
  })
  it('`false` overrides as a value, not as unset', () => {
    expect(legendTargets({ swatch: { click: false, hover: false } }).swatch).toEqual({ click: false, hover: false })
  })
})

describe('toggleHidden / withHidden', () => {
  const traces = [
    { name: 'A', legendgroup: 'a', line: { color: 'red' } },
    { name: 'A restart', legendgroup: 'a', showlegend: false, line: { color: 'red' } },
    { name: 'B', legendgroup: 'b', line: { color: 'blue' } },
    { name: 'C', visible: false },
  ]
  it('toggles a name in and out', () => {
    const once = toggleHidden(new Set(), 'A')
    expect([[...once], [...toggleHidden(once, 'A')]]).toEqual([['A'], []])
  })
  it("hides a trace with its shadows; leaves `visible: false` alone; nothing hidden is the same array", () => {
    expect(withHidden(traces, new Set(['A', 'C'])).map(t => t.visible)).toEqual(['legendonly', 'legendonly', undefined, false])
    expect(withHidden(traces, new Set())).toBe(traces)
  })
  it("legendNames: the legend's traces", () => {
    expect(legendNames(traces)).toEqual(['A', 'B'])
  })
})

describe('group selection', () => {
  const traces = [
    { name: 'Office PM2.5', legendgroup: 'Office' },
    { name: 'Office CO2', legendgroup: 'Office' },
    { name: 'Office band', legendgroup: 'Office', showlegend: false, hoverinfo: 'skip' },
    { name: 'Office gap', legendgroup: 'Office', showlegend: false },
    { name: 'Bedroom PM2.5', legendgroup: 'Bedroom' },
    { name: 'Ungrouped' },
  ]
  it("activates the group's traces and shadows; exempt stays exempt", () => {
    expect(traceActivity(traces, { group: 'Office' })).toEqual(['active', 'active', 'exempt', 'active', 'inactive', 'inactive'])
  })
  it('fades the rest', () => {
    expect(fadeTargets(traces, { group: 'Bedroom' }, { fadeOpacity: 0.2 })).toEqual([
      { opacity: 0.2 }, { opacity: 0.2 }, null, { opacity: 0.2 }, undefined, { opacity: 0.2 },
    ])
  })
})
