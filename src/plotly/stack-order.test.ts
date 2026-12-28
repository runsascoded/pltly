import { describe, expect, it } from 'vitest'
import { stackTraceorder, withStackTraceorder, type StackOrderTrace } from './stack-order'

const bar = (name: string, more: Partial<StackOrderTrace> = {}): StackOrderTrace => ({ type: 'bar', legendgroup: name, ...more })
const STACK = { barmode: 'stack' }

describe('stackTraceorder', () => {
  it("one legend item per group, stacked: `'reversed'` (a hidden part, or a `visible: false` item, doesn't count)", () => {
    expect([
      stackTraceorder([bar('Fatal'), bar('Injury'), bar('Other')], STACK),
      stackTraceorder([bar('Fatal'), bar('Fatal', { showlegend: false }), bar('Injury')], STACK),
      stackTraceorder([bar('Fatal'), bar('Fatal', { visible: false }), bar('Injury', { visible: 'legendonly' })], STACK),
      stackTraceorder([bar('a', { type: undefined, stackgroup: 'one' }), bar('b', { type: undefined, stackgroup: 'one' })]),
      stackTraceorder([bar('a', { type: 'scatter' }), bar('b', { type: 'scatter', fill: 'tonexty' })]),
    ]).toEqual(['reversed', 'reversed', 'reversed', 'reversed', 'reversed'])
  })

  it("plotly's default stands: a group of several items, no groups, nothing stacked, or the layout's own order", () => {
    expect([
      stackTraceorder([bar('Injury'), bar('Injury', { legendgroup: 'Injury' }), bar('Fatal')], STACK),
      stackTraceorder([bar('a', { legendgroup: undefined }), bar('b', { legendgroup: '' })], STACK),
      stackTraceorder([bar('a'), bar('b')], { barmode: 'group' }),
      stackTraceorder([bar('a'), bar('b')], { barmode: 'relative' }),
      stackTraceorder([bar('a', { type: 'scatter' }), bar('b', { type: 'scatter' })]),
      stackTraceorder([bar('a'), bar('b')], { ...STACK, legend: { traceorder: 'grouped+reversed' } }),
      stackTraceorder([bar('a', { showlegend: false }), bar('b', { showlegend: false })], STACK),
    ]).toEqual([undefined, undefined, undefined, undefined, undefined, undefined, undefined])
  })
})

describe('withStackTraceorder', () => {
  it("sets `legend.traceorder`, keeping the legend's other keys; nothing to set, the same layout", () => {
    const layout = { barmode: 'stack', legend: { x: 1 } }
    expect(withStackTraceorder(layout, 'reversed')).toEqual({ barmode: 'stack', legend: { x: 1, traceorder: 'reversed' } })
    expect(withStackTraceorder(layout, undefined)).toBe(layout)
  })
})
