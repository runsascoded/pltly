import { describe, expect, it } from 'vitest'
import { traceActivity, fadeTargets } from './fade'
import { hasTips, legendNames, legendTargets, legendTip, partTip, splitTargets, toggleHidden, togglesTraces, withHidden, withHiddenShapes, type LegendShape, type LegendTipFn, type LegendTipItem } from './legend-targets'

describe('legendTargets', () => {
  it('defaults: both targets highlight the trace and pin it', () => {
    const t = legendTargets()
    expect(t).toEqual({ swatch: { click: 'pin', hover: 'trace', tip: null }, label: { click: 'pin', hover: 'trace', tip: null } })
    expect([splitTargets(t), togglesTraces(t)]).toEqual([false, false])
  })
  it("`itemclick` sets both targets' click; each target's own wins", () => {
    expect(legendTargets({ itemclick: 'toggle' })).toEqual({ swatch: { click: 'toggle', hover: 'trace', tip: null }, label: { click: 'toggle', hover: 'trace', tip: null } })
    expect(legendTargets({ itemclick: false, label: { click: 'pin' } })).toEqual({ swatch: { click: false, hover: 'trace', tip: null }, label: { click: 'pin', hover: 'trace', tip: null } })
    const t = legendTargets({ swatch: { click: 'toggle' }, label: { hover: 'group' } })
    expect(t).toEqual({ swatch: { click: 'toggle', hover: 'trace', tip: null }, label: { click: 'pin', hover: 'group', tip: null } })
    expect([splitTargets(t), togglesTraces(t)]).toEqual([true, true])
  })
  it('`false` overrides as a value, not as unset', () => {
    expect(legendTargets({ swatch: { click: false, hover: false } }).swatch).toEqual({ click: false, hover: false, tip: null })
  })
  it("tips: each part's, `%{name}` its item's name; different tips split the parts, alike ones don't", () => {
    const t = legendTargets({ swatch: { tip: 'Mark %{name} on each row (%{name})' }, label: { tip: 'Line rows up on %{name}' } })
    expect([legendTip(t, 'swatch', 'Easter'), legendTip(t, 'label', 'Easter')]).toEqual(['Mark Easter on each row (Easter)', 'Line rows up on Easter'])
    expect([hasTips(t), splitTargets(t), togglesTraces(t)]).toEqual([true, true, false])
    const same = legendTargets({ swatch: { tip: '%{name}' }, label: { tip: '%{name}' } })
    expect([hasTips(same), splitTargets(same)]).toEqual([true, false])
    const one = legendTargets({ label: { tip: 'Pin %{name}' } })
    expect([legendTip(one, 'swatch', 'A'), legendTip(one, 'label', 'A'), hasTips(one), splitTargets(one)]).toEqual([null, 'Pin A', true, true])
    expect(hasTips(legendTargets())).toBe(false)
  })
  it("partTip: a `legendTip` function's, from the item's state (`null` / `undefined`: none); else the layout's", () => {
    const t = legendTargets({ swatch: { tip: 'Layout: %{name}' } })
    const item: LegendTipItem = { trace: 'Easter', curveNumber: -1, shape: 0, legendgroup: 'easter', hidden: true, pinned: false }
    const fn: LegendTipFn = (it, target) => target === 'label' ? undefined : it.hidden ? `Mark ${it.trace}` : `Hide ${it.trace}`
    expect([partTip(fn, t, 'swatch', item), partTip(fn, t, 'swatch', { ...item, hidden: false }), partTip(fn, t, 'label', item)]).toEqual(['Mark Easter', 'Hide Easter', null])
    expect([partTip(undefined, t, 'swatch', item), partTip(undefined, t, 'label', item)]).toEqual(['Layout: Easter', null])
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

describe('shapes as legend items', () => {
  // crashes' /days: a holiday's ticks share its group, the first with its legend item; a band of its own; a line's
  // group with a shape in it
  const shapes: LegendShape[] = [
    { name: 'Easter', showlegend: true, legendgroup: 'easter' },
    { legendgroup: 'easter' },
    { legendgroup: 'easter', showlegend: false },
    { name: 'Thanksgiving', showlegend: true },
    { legendgroup: 'line' },
    { name: 'today' },
    { name: 'gone', showlegend: true, visible: false },
  ]
  const traces = [{ name: 'Crashes', legendgroup: 'line' }, { name: 'Fatal', showlegend: false, legendgroup: 'line' }]
  /** Each shape: drawn, or `legendonly` (`-`) */
  const drawn = (hidden: string[]) => (withHiddenShapes(shapes, new Set(hidden), traces) ?? []).map(s => s.visible === 'legendonly' ? '-' : s.visible === false ? 'x' : 'o').join('')
  it('legendNames: the traces\' items, then the shapes\'', () => {
    expect(legendNames(traces, shapes)).toEqual(['Crashes', 'Easter', 'Thanksgiving'])
  })
  it("an item hides its shape and its group's shapes without items; a trace's group's shapes go with it", () => {
    expect(drawn([])).toBe('oooooox')
    expect(drawn(['Easter'])).toBe('---ooox')
    expect(drawn(['Thanksgiving'])).toBe('ooo-oox')
    expect(drawn(['Crashes'])).toBe('oooo-ox')
    // (a shape without an item isn't one)
    expect(drawn(['today'])).toBe('oooooox')
    expect(drawn(['Easter', 'Thanksgiving', 'Crashes'])).toBe('-----ox')
  })
  it('a group with two items: its other shapes stay until both are hidden', () => {
    const two: LegendShape[] = [{ name: 'A', showlegend: true, legendgroup: 'g' }, { name: 'B', showlegend: true, legendgroup: 'g' }, { legendgroup: 'g' }]
    const off = (hidden: string[]) => withHiddenShapes(two, new Set(hidden))!.map(s => s.visible === 'legendonly')
    expect(off(['A'])).toEqual([true, false, false])
    expect(off(['A', 'B'])).toEqual([true, true, true])
  })
  it('the same array when nothing changes', () => {
    expect(withHiddenShapes(shapes, new Set(), traces)).toBe(shapes)
    expect(withHiddenShapes(shapes, new Set(['today']), traces)).toBe(shapes)
    expect(withHiddenShapes(undefined, new Set(['Easter']))).toBe(undefined)
  })
})
