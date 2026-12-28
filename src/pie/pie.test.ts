import { describe, expect, test } from 'vitest'
import { DEFAULT_COLORWAY } from '../core/colorway'
import type { MeasureText } from '../core/measure'
import { areaScale, fitRadius, midAngle, pieLayout, pieTip, pieWedges, polar, wedgePath, type PieLayout } from './pie'

const { PI } = Math
/** 6px a character, as tall as the font. */
const measure: MeasureText = (text, font) => ({ width: 6 * text.length, height: font.size })
const font = { family: 'test', size: 10 }
const r9 = (v: number) => Math.round(v * 1e9) / 1e9 || 0
const slices = (...values: number[]) => values.map((value, i) => ({ label: String.fromCharCode(65 + i), value }))
const summary = (L: PieLayout) => L.labels.map(l => ({ label: L.wedges[l.wedge].label, lines: l.lines, inside: l.inside, anchor: l.anchor }))

describe('pieWedges', () => {
  test('largest first, from 12 o\'clock clockwise; colors by slice, not by place', () => {
    expect(pieWedges(slices(1, 3)).map(w => ({ ...w, a0: r9(w.a0), a1: r9(w.a1) }))).toEqual([
      { index: 1, label: 'B', value: 3, frac: 0.75, color: DEFAULT_COLORWAY[1], a0: 0, a1: r9(1.5 * PI) },
      { index: 0, label: 'A', value: 1, frac: 0.25, color: DEFAULT_COLORWAY[0], a0: r9(1.5 * PI), a1: r9(2 * PI) },
    ])
  })
  test('in the order given, counterclockwise, rotated', () => {
    expect(pieWedges(slices(1, 3), { sort: false, direction: 'counterclockwise', rotation: 90 }).map(w => [w.label, r9(w.a0), r9(w.a1)])).toEqual([
      ['A', 0, r9(PI / 2)],
      ['B', r9(-1.5 * PI), 0],
    ])
  })
  test('non-positive and non-numeric values are left out', () => {
    expect(pieWedges([...slices(2, 0, -1), { label: 'D', value: NaN }, { label: 'E', value: 2 }]).map(w => [w.label, w.frac])).toEqual([['A', 0.5], ['E', 0.5]])
  })
})

describe('wedgePath', () => {
  test('a quarter pie, and a quarter donut', () => {
    expect(wedgePath(0, 10, 0, PI / 2)).toBe('M0,0L0,-10A10,10 0 0 1 10,0Z')
    expect(wedgePath(5, 10, 0, PI / 2)).toBe('M0,-10A10,10 0 0 1 10,0L5,0A5,5 0 0 0 0,-5Z')
  })
  test('more than half: the large arc', () => {
    expect(wedgePath(0, 10, 0, 1.5 * PI)).toBe('M0,0L0,-10A10,10 0 1 1 -10,0Z')
  })
  test('all the way round: a disc, or a ring (its hole drawn the other way)', () => {
    expect(wedgePath(0, 10, 0, 2 * PI)).toBe('M0,-10A10,10 0 1 1 0,10A10,10 0 1 1 0,-10Z')
    expect(wedgePath(4, 10, 0, 2 * PI)).toBe('M0,-10A10,10 0 1 1 0,10A10,10 0 1 1 0,-10ZM0,-4A4,4 0 1 0 0,4A4,4 0 1 0 0,-4Z')
  })
})

test('areaScale: areas in proportion to totals', () => {
  expect([areaScale(25, 100), areaScale(100, 100), areaScale(0, 100), areaScale(5, 0)]).toEqual([0.5, 1, 0, 0])
})

describe('pieLayout', () => {
  const base = { width: 300, height: 200, font, measure }

  test('a label inside the wedge it fits in, else outside; the outside ones turned to 3 o\'clock', () => {
    const L = pieLayout(slices(97, 3), base)
    expect(summary(L)).toEqual([
      { label: 'A', lines: ['97%'], inside: true, anchor: 'middle' },
      { label: 'B', lines: ['B 3%'], inside: false, anchor: 'start' },
    ])
    expect(r9(midAngle(L.wedges[1]) % (2 * PI))).toBe(r9(PI / 2))
    // The leader runs out from B's edge, level with it, to the text's column
    const [edge, elbow, col] = L.labels[1].leader!
    expect([edge, elbow, col].map(p => p.map(r9))).toEqual([[r9(L.r), 0], [r9(L.r + 10), 0], [r9(L.r + 22), 0]])
    expect([L.labels[1].x, L.labels[1].y].map(r9)).toEqual([r9(L.r + 25), 0])
  })

  test('inside text sits where its box is farthest from the wedge\'s edges: as far from the rim as from the nearest side', () => {
    const { hypot, sqrt } = Math
    const half = pieLayout(slices(50, 50), { ...base, labels: 'inside', rotation: 0 })
    expect(half.r).toBe(92)
    // '50%' (18 × 12) on the 3 o'clock bisector, d out: its near side is d - 9 from the 12-6 o'clock line, its far
    // corners 92 - hypot(d + 9, 6) inside the rim; those match at d = 12064 / 220 - 9 (and B's mirrors it)
    const d = 12064 / 220 - 9
    expect(half.labels.map(l => [l.x, l.y].map(v => r9(v)))).toEqual([[r9(d), 0], [r9(-d), 0]])
    const L = pieLayout(slices(75, 25), { ...base, labels: 'inside', rotation: 0 })
    const [a, b] = L.labels.map(l => [l.x, l.y])
    // A spans 12 o'clock to 9, so its text is on the 4:30 bisector, (s, s); its nearest side is the corner where the
    // sides meet, the center
    const s = a[0]
    expect(a[1]).toBeCloseTo(s, 9)
    expect(hypot(s - 9, s - 6)).toBeCloseTo(92 - hypot(s + 9, s + 6), 6)
    // B's, on the 10:30 bisector at (-t, -t), is nearer the 12 o'clock side (t - 9) than the 9 o'clock one (t - 6)
    const t = -b[0]
    expect(b[1]).toBeCloseTo(-t, 9)
    expect(t - 9).toBeCloseTo(92 - hypot(t + 9, t + 6), 6)
    // the big wedge's text is nearer the middle than the small one's: half the radius, not 0.6 of it
    expect([s * sqrt(2) / 92, t * sqrt(2) / 92].map(v => Math.round(v * 100) / 100)).toEqual([0.5, 0.58])
  })

  test('the radius leaves room for the outside labels; the pie and its labels are centered in the box', () => {
    const L = pieLayout(slices(97, 3), base)
    // 200px tall: 100 - 8 padding - (10 out + 12 line height) for labels above and below
    expect(L.r).toBe(70)
    // 'B 3%' is 24px wide: the pie and its labels span 2·70 + 10 + 12 + 3 + 24 = 189px of the 284 inside the padding
    expect(r9(L.cx)).toBe(r9(8 + (284 - 189) / 2 + 70))
    expect(L.cy).toBe(100)
  })

  test('a given rotation is kept', () => {
    const L = pieLayout(slices(97, 3), { ...base, rotation: 0 })
    expect(r9(midAngle(L.wedges[1]))).toBe(r9(2 * PI - 0.03 * PI))
    expect(summary(L)[1]).toEqual({ label: 'B', lines: ['B 3%'], inside: false, anchor: 'end' })
  })

  test('outside labels that don\'t fit without overlapping are left out, the smallest wedges\' first', () => {
    const L = pieLayout(slices(1000, 20, 18, 16, 14, 12, 10, 8, 6, 4, 2), { ...base, height: 120 })
    const outside = L.labels.filter(l => !l.inside)
    // 104px between the paddings holds 7 lines of 12px, 2px apart: I, J and K are left out
    expect(outside.map(l => L.wedges[l.wedge].label)).toEqual(['B', 'C', 'D', 'E', 'F', 'G', 'H'])
    const ys = outside.map(l => l.y).sort((a, b) => a - b)
    expect(ys.slice(1).map((y, i) => y - ys[i] >= 12 + 2 - 1e-9)).toEqual([true, true, true, true, true, true])
    expect(outside.every(l => l.y - 6 >= 8 - L.cy - 1e-9 && l.y + 6 <= 120 - 8 - L.cy + 1e-9)).toBe(true)
  })

  test('`labels`: `\'inside\'` drops those that don\'t fit; `\'none\'` has none', () => {
    expect(summary(pieLayout(slices(97, 3), { ...base, labels: 'inside' }))).toEqual([{ label: 'A', lines: ['97%'], inside: true, anchor: 'middle' }])
    expect(pieLayout(slices(97, 3), { ...base, labels: 'none' }).labels).toEqual([])
  })

  test('`scale` draws a fraction of the radius that fits; `hole` makes a donut', () => {
    const L = pieLayout(slices(1, 1), { ...base, labels: 'none', scale: 0.5, hole: 0.6 })
    expect([L.r, L.r0]).toEqual([46, 46 * 0.6])
  })

  test('whether a label fits inside is up to the radius it\'s drawn at: scaled down, those that don\'t go outside', () => {
    // '50%' fits a 92px donut's ring (55..92), not a 46px one's (28..46)
    expect(summary(pieLayout(slices(1, 1), { ...base, hole: 0.6 })).map(l => l.inside)).toEqual([true, true])
    // (and, as the two point opposite ways, they're not turned: A stays at 3 o'clock, B at 9)
    expect(summary(pieLayout(slices(1, 1), { ...base, hole: 0.6, scale: 0.5 }))).toEqual([
      { label: 'A', lines: ['A 50%'], inside: false, anchor: 'start' },
      { label: 'B', lines: ['B 50%'], inside: false, anchor: 'end' },
    ])
  })

  test('one slice: its label in the middle', () => {
    const L = pieLayout(slices(5), base)
    expect(L.labels.map(l => [l.lines, l.x, l.y])).toEqual([[['100%'], 0, 0]])
  })

  describe('legend', () => {
    const many = slices(5, 3, 2)
    test('`\'auto\'`: beside the pie in a wide box, with each slice\'s value and percent; outside labels just percents', () => {
      const L = pieLayout(many, { ...base, legend: 'auto' })
      const lg = L.legend!
      expect(lg.x).toBeGreaterThan(L.cx + L.r)
      expect(lg.rows.map(r => [L.wedges[r.wedge].label, r.value, r.pct])).toEqual([['A', '5', '50%'], ['B', '3', '30%'], ['C', '2', '20%']])
      // 3 rows of 16px, centered
      expect([lg.height, lg.y]).toEqual([48, 76])
    })
    test('`\'auto\'`: below the pie in a narrow box', () => {
      const L = pieLayout(many, { ...base, width: 150, height: 300, legend: 'auto' })
      expect(L.legend!.y).toBeGreaterThan(L.cy + L.r)
      expect(L.legend!.y + L.legend!.height).toBe(300 - 8)
    })
    test('with a legend, a label outside is just the percent', () => {
      const L = pieLayout(slices(97, 3), { ...base, legend: 'right' })
      expect(summary(L)[1].lines).toEqual(['3%'])
    })
  })
})

describe('pies to compare: `radius`, `fitRadius`', () => {
  const box = { width: 300, font, measure, measureText: measure }
  /** The geometry pies are compared by, and where each one's legend starts. */
  const geometry = (L: PieLayout) => ({ r: L.r, cx: L.cx, cy: L.cy, legendY: L.legend?.y, height: L.height })

  test('with a `radius`, legends of any length leave the pie\'s radius and center alone; the legend goes under it', () => {
    const [five, eleven] = [slices(5, 4, 3, 2, 1), slices(11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1)]
    // labels inside: the pie's room is 2·60 tall, from the 8px padding; the legend 16px under it, 16px rows
    expect([five, eleven].map(s => geometry(pieLayout(s, { ...box, radius: 60, labels: 'inside', legend: 'below' })))).toEqual([
      { r: 60, cx: 150, cy: 68, legendY: 144, height: 144 + 5 * 16 + 8 },
      { r: 60, cx: 150, cy: 68, legendY: 144, height: 144 + 11 * 16 + 8 },
    ])
    // fitted to the same 360px box instead, the longer legend leaves the pie less room: its legend starts at
    // 360 - 8 - 80 = 272 or 360 - 8 - 176 = 176, the pie's box ends 16 - 8 above that, and the radius is half of
    // that, less the padding
    const fitted = [five, eleven].map(s => pieLayout(s, { ...box, height: 360, labels: 'inside', legend: 'below' }))
    expect(fitted.map(L => [L.r, L.cy])).toEqual([[264 / 2 - 8, 264 / 2], [168 / 2 - 8, 168 / 2]])
  })

  test('`scale` draws a fraction of the `radius`; with labels that may go outside, the room for them is kept either way', () => {
    // 22px above and below (a 10px leader and a 12px line), whether or not any label is outside
    const [inside, outside] = [slices(1, 1), slices(97, 3)].map(s => geometry(pieLayout(s, { ...box, radius: 60, scale: 0.5 })))
    expect([inside.r, inside.cy, inside.height]).toEqual([30, 8 + 22 + 60, 8 + 2 * (60 + 22) + 8])
    expect([outside.r, outside.cy, outside.height]).toEqual([30, 90, 180])
  })

  test('a legend on the right is beside the pie\'s room, centered on it', () => {
    const L = pieLayout(slices(3, 1), { ...box, radius: 40, labels: 'inside', legend: 'right' })
    // rows 'A' / 'B', values '3' / '1', percents '75%' / '25%': 10 + 6 + 6 + 12 + 6 + 12 + 18 = 70 wide, 32 tall
    expect([L.legend!.x, L.legend!.y, L.legend!.width, L.legend!.height]).toEqual([300 - 8 - 70, 8 + (80 - 32) / 2, 70, 32])
    expect([L.cy, L.height]).toEqual([48, 96])
  })

  test('without a `height` or a `radius`, there\'s no box to fit', () => {
    expect(() => pieLayout(slices(1), box as never)).toThrow('pltly/pie: `pieLayout` needs a `height` or a `radius`')
  })

  test('`fitRadius`: the largest radius every pie fits its box at, with its labels', () => {
    const [crowded, even] = [slices(97, 3), slices(1, 1)]
    // 300 × 200, less 8px padding: 92 for a pie with its labels inside; 70 leaves the 22px above and below for 'B 3%'
    expect(fitRadius([{ slices: even }], { ...box, height: 200, labels: 'inside' })).toBe(92)
    expect(fitRadius([{ slices: even }, { slices: crowded }], { ...box, height: 200 })).toBe(70)
    // labels that may go outside get their room above and below, even when none do: a `radius` keeps it
    expect(fitRadius([{ slices: even }], { ...box, height: 200 })).toBe(70)
    // a pie drawn at half its radius may have twice it, as far as its own box goes; 92 is the box's limit
    expect(fitRadius([{ slices: even, scale: 0.5 }], { ...box, height: 200, labels: 'inside' })).toBe(92)
    // and the pies laid out with it line up, sized by their totals
    const R = fitRadius([{ slices: even }, { slices: crowded, scale: areaScale(1, 4) }], { ...box, height: 200, legend: 'below' })
    const [a, b] = [{ s: even, k: 1 }, { s: crowded, k: areaScale(1, 4) }].map(({ s, k }) => pieLayout(s, { ...box, radius: R, scale: k, legend: 'below' }))
    expect([a.cy, b.cy, a.legend!.y, b.legend!.y]).toEqual([a.cy, a.cy, a.legend!.y, a.legend!.y])
    expect((b.r / a.r) ** 2).toBeCloseTo(0.25, 9)
  })
})

describe('pieTip', () => {
  // 400 × 200: a radius of 92, centered at (200, 100). Two lines: 6px a character, 6px padding across → 54 wide;
  // 12px lines, 4px padding above and below → 32 tall. Its anchor: 92, pulled out 6, then 4 → 102 from the center.
  const opts = { width: 400, height: 200, font, measure, labels: 'inside' } as const
  const tip = (L: PieLayout, i: number) => {
    const { x, y, width, height, lines } = pieTip(L, i, [L.wedges[i].label, '1 · 50%'], { measure, pull: 6 })
    return { x: r9(x), y: r9(y), width, height, lines }
  }
  test('out along the wedge\'s bisector, its near edge at the anchor: at 3 o\'clock to the right, at 9 to the left', () => {
    const L = pieLayout(slices(1, 1), opts)
    expect([L.r, L.cx, L.cy]).toEqual([92, 200, 100])
    expect(tip(L, 0)).toEqual({ x: 302, y: 84, width: 54, height: 32, lines: ['A', '1 · 50%'] })
    expect(tip(L, 1)).toEqual({ x: 200 - 102 - 54, y: 84, width: 54, height: 32, lines: ['B', '1 · 50%'] })
  })
  test('at 1:30, its bottom edge on the anchor, until the layout\'s top moves it back down', () => {
    const L = pieLayout(slices(1, 1, 1, 1), opts)
    const [ax, ay] = [200 + 102 * Math.SQRT1_2, 100 - 102 * Math.SQRT1_2]
    // 16 / √½ out along the bisector puts the box's bottom edge at the anchor: 16 right, 16 up
    expect(ay - 16 - 16).toBeLessThan(0)
    expect(tip(L, 0)).toEqual({ x: r9(ax + 16 - 27), y: 0, width: 54, height: 32, lines: ['A', '1 · 50%'] })
  })
  test('a wedge labeled outside: in its label\'s place, its text where the label\'s starts, centered on its line', () => {
    const L = pieLayout(slices(97, 3), { ...opts, labels: 'auto' })
    const l = L.labels.find(l => !l.inside)!
    expect([L.wedges[l.wedge].label, l.lines, l.anchor]).toEqual(['B', ['B 3%'], 'start'])
    // the label pulls out with its wedge
    const [px, py] = polar(6, midAngle(L.wedges[l.wedge]))
    expect(tip(L, l.wedge)).toEqual({ x: r9(L.cx + px + l.x - 6), y: r9(L.cy + py + l.y - 16), width: 54, height: 32, lines: ['B', '1 · 50%'] })
  })
})
