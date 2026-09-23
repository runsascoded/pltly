/**
 * Tick parity: `pltly/svg`'s `computeTicks` vs plotly's own computed ticks (`gd._fullLayout.<ax>._vals`)
 * for a table of axis configs drawn from the consumer inventory (specs/plotly-usage-inventory.md §a).
 *
 * Each case renders a lines-mode scatter (or bars) in plotly with the tested axis at an exact pixel
 * length, then asserts `ours == plotly's` on tick values, labels, and the resolved range. Cases that
 * diverge by accepted design are listed in `EXPECTED_DIFFS` (asserted to still differ, so a fix
 * surfaces as a failure prompting removal from the list).
 */
import { test, expect, type Page } from '@playwright/test'
import type { AxisValue, TickAxisConfig, Ticks } from '../src/svg/ticks'
import type { PlotlyTicks } from '../demo/src/svg-ticks'

type AxisLayout = Pick<
  TickAxisConfig,
  'range' | 'rangemode' | 'tickmode' | 'nticks' | 'dtick' | 'tick0' | 'tickformat' | 'tickvals' | 'ticktext' | 'exponentformat' | 'separatethousands'
>

interface Case {
  name: string
  letter: 'x' | 'y'
  type?: 'linear' | 'date'
  /** Axis pixel length. Default: 600 (x), 300 (y). */
  length?: number
  /** Values on the tested axis; autoranged unless `axis.range` is set. */
  data?: AxisValue[]
  /** `'lines'` (default): scatter lines — x unpadded, y 5%-padded. `'bar'`: vertical bars, y = values. */
  trace?: 'lines' | 'bar'
  axis: AxisLayout
}

const days = (start: string, n: number, step = 1): string[] => {
  const t0 = Date.parse(`${start}T00:00:00Z`)
  return Array.from({ length: n }, (_, i) => new Date(t0 + i * step * 86_400_000).toISOString().slice(0, 10))
}

const CASES: Case[] = [
  // Linear, auto ticks
  { name: 'linear x [0,10]', letter: 'x', axis: { range: [0, 10] } },
  { name: 'linear x [0,10] narrow', letter: 'x', length: 250, axis: { range: [0, 10] } },
  { name: 'linear x [0,1000] wide', letter: 'x', length: 900, axis: { range: [0, 1000] } },
  { name: 'linear y autorange', letter: 'y', data: [3, 41, 97, 12], axis: {} },
  { name: 'linear y autorange tozero', letter: 'y', data: [3, 41, 97, 12], axis: { rangemode: 'tozero' } },
  { name: 'linear y autorange nonnegative', letter: 'y', data: [3, 41, 97, 12], axis: { rangemode: 'nonnegative' } },
  { name: 'linear y autorange negative', letter: 'y', data: [-37, 12, 4], axis: {} },
  { name: 'linear y bars (tozero via trace)', letter: 'y', trace: 'bar', data: [120, 340, 275, 90], axis: {} },
  { name: 'linear y single value tozero', letter: 'y', data: [5, 5, 5], axis: { rangemode: 'tozero' } },
  { name: 'linear y small decimals', letter: 'y', axis: { range: [0, 0.07] } },
  { name: 'linear y thousands (k)', letter: 'y', data: [0, 12_345, 23_456], axis: { rangemode: 'tozero' } },
  { name: 'linear y millions (M)', letter: 'y', data: [0, 1_234_567, 2_400_000], axis: { rangemode: 'tozero' } },
  { name: 'linear y billions (B)', letter: 'y', axis: { range: [0, 2.5e9] } },
  { name: 'linear y exponentformat none', letter: 'y', axis: { range: [0, 125_000], exponentformat: 'none' } },
  { name: 'linear y reversed', letter: 'y', axis: { range: [100, 0] } },
  { name: 'linear x nticks 4', letter: 'x', axis: { range: [0, 37], nticks: 4 } },
  // Linear, tickformat (d3-format)
  { name: 'linear y .0%', letter: 'y', data: [-0.35, 0.2, 0.8], axis: { tickformat: '.0%' } },
  { name: 'linear y .0% tozero', letter: 'y', data: [0.1, 0.95, 1.12], axis: { tickformat: '.0%', rangemode: 'tozero' } },
  { name: 'linear y +.0% dtick', letter: 'y', axis: { range: [-0.5, 0.5], tickformat: '+.0%', dtick: 0.25 } },
  { name: 'linear y ~s', letter: 'y', data: [0, 2_400_000, 310_000], axis: { tickformat: '~s', rangemode: 'tozero' } },
  { name: 'linear y .2s', letter: 'y', axis: { range: [0, 48_000], tickformat: '.2s' } },
  { name: 'linear y ,.0f', letter: 'y', axis: { range: [0, 125_000], tickformat: ',.0f' } },
  // Linear, explicit dtick / tick0
  { name: 'linear x dtick 5 tick0 2.5', letter: 'x', axis: { range: [0, 30], dtick: 5, tick0: 2.5 } },
  { name: 'linear x dtick 0.1', letter: 'x', axis: { range: [0, 1], dtick: 0.1 } },
  // Array ticks
  {
    name: 'array x hours w/ ticktext',
    letter: 'x',
    axis: {
      range: [-0.5, 23.5],
      tickvals: Array.from({ length: 24 }, (_, h) => h),
      ticktext: Array.from({ length: 24 }, (_, h) => `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`),
    },
  },
  { name: 'array y symmetric w/ ticktext', letter: 'y', axis: { range: [-1.1, 1.1], tickvals: [-1, -0.5, 0, 0.5, 1], ticktext: ['100%', '50%', '0', '50%', '100%'] } },
  { name: 'array x tickvals only', letter: 'x', axis: { range: [0, 2.2], tickvals: [0, 0.5, 1.25, 2, 3] } },
  { name: 'array x partial ticktext', letter: 'x', axis: { range: [0, 10], tickvals: [1, 2, 3], ticktext: ['one'] } },
  // Date, auto ticks
  { name: 'date x 5.5y auto', letter: 'x', type: 'date', axis: { range: ['2019-01-01', '2024-06-01'] } },
  { name: 'date x 5.5y auto narrow', letter: 'x', type: 'date', length: 300, axis: { range: ['2019-01-01', '2024-06-01'] } },
  { name: 'date x 25y auto', letter: 'x', type: 'date', axis: { range: ['2000-01-01', '2025-01-01'] } },
  { name: 'date x 14mo auto', letter: 'x', type: 'date', axis: { range: ['2023-11-15', '2025-01-10'] } },
  { name: 'date x 2mo auto (weeks)', letter: 'x', type: 'date', axis: { range: ['2024-01-01', '2024-03-01'] } },
  { name: 'date x 10d auto (days)', letter: 'x', type: 'date', axis: { range: ['2024-02-25', '2024-03-06'] } },
  { name: 'date x 1d auto (hours)', letter: 'x', type: 'date', axis: { range: ['2024-01-01', '2024-01-02'] } },
  { name: 'date x 12h local-as-UTC strings', letter: 'x', type: 'date', axis: { range: ['2026-04-21 10:52:00', '2026-04-21 22:52:00'] } },
  { name: 'date x 20min auto', letter: 'x', type: 'date', axis: { range: ['2024-01-01 11:50', '2024-01-01 12:10'] } },
  { name: 'date x 30s auto', letter: 'x', type: 'date', axis: { range: ['2024-01-01 11:59:45', '2024-01-01 12:00:15'] } },
  { name: 'date x autorange daily data', letter: 'x', type: 'date', data: days('2023-03-04', 200), axis: {} },
  { name: 'date x %u week tickformat', letter: 'x', type: 'date', axis: { range: ['2024-01-01', '2024-03-01'], tickformat: 'W%V %u' } },
  // Date, explicit 'M<n>' dtick + tickformat (path RidesPlot / ctbk)
  { name: "date x M3 %b '%y", letter: 'x', type: 'date', axis: { range: ['2019-01-01', '2024-06-01'], dtick: 'M3', tickformat: "%b '%y" } },
  { name: "date x M6 %b '%y", letter: 'x', type: 'date', axis: { range: ['2019-01-01', '2024-06-01'], dtick: 'M6', tickformat: "%b '%y" } },
  { name: 'date x M12 %Y', letter: 'x', type: 'date', axis: { range: ['2012-06-01', '2024-06-01'], dtick: 'M12', tickformat: '%Y' } },
  { name: 'date x M1 default format', letter: 'x', type: 'date', axis: { range: ['2023-10-15', '2024-04-20'], dtick: 'M1' } },
  { name: 'date x M3 default format', letter: 'x', type: 'date', axis: { range: ['2019-01-01', '2021-01-01'], dtick: 'M3' } },
  { name: 'date x M12 tick0 mid-year', letter: 'x', type: 'date', axis: { range: ['2015-01-01', '2024-01-01'], dtick: 'M12', tick0: '2015-07-01' } },
  { name: 'date x M5 (non-divisor of 12)', letter: 'x', type: 'date', axis: { range: ['2019-01-01', '2024-01-01'], dtick: 'M5' } },
  { name: 'date x M1 tick0 month-end', letter: 'x', type: 'date', axis: { range: ['2024-01-15', '2024-08-15'], dtick: 'M1', tick0: '2024-01-31' } },
  { name: 'date x reversed M6', letter: 'x', type: 'date', axis: { range: ['2024-01-01', '2019-01-01'], dtick: 'M6' } },
  // Date, numeric dtick
  { name: 'date x dtick 1 week', letter: 'x', type: 'date', axis: { range: ['2024-01-01', '2024-03-01'], dtick: 7 * 86_400_000 } },
  { name: 'date x dtick 1 day %b %-d', letter: 'x', type: 'date', axis: { range: ['2024-02-25', '2024-03-06'], dtick: 86_400_000, tickformat: '%b %-d' } },
  { name: 'date x dtick 6h', letter: 'x', type: 'date', axis: { range: ['2024-01-01', '2024-01-03'], dtick: 6 * 3_600_000 } },
  // Date, array ticks
  { name: 'date x array w/ ticktext', letter: 'x', type: 'date', axis: { range: ['2024-01-01', '2024-12-31'], tickvals: ['2024-01-01', '2024-04-01', '2024-07-01', '2024-10-01'], ticktext: ['Q1', 'Q2', 'Q3', 'Q4'] } },
  { name: 'date x array no ticktext', letter: 'x', type: 'date', axis: { range: ['2024-01-01', '2024-12-31'], tickvals: ['2024-01-01', '2024-04-01', '2024-07-15 12:00'] } },
]

/** Configs that diverge from plotly by accepted design: name → one-line reason. */
const EXPECTED_DIFFS: Record<string, string> = {
}

const MARGIN = { l: 60, r: 20, t: 20, b: 60 }

function plotlyFigure(c: Case): { data: unknown[], layout: Record<string, unknown> } {
  const letter = c.letter
  const length = c.length ?? (letter === 'x' ? 600 : 300)
  const vals = c.data ?? (c.axis.range as AxisValue[])
  const idx = vals.map((_, i) => i)
  const trace = c.trace === 'bar'
    ? { type: 'bar', x: idx, y: vals }
    : { type: 'scatter', mode: 'lines', ...(letter === 'x' ? { x: vals, y: idx } : { x: idx, y: vals }) }
  const axis = { ...c.axis, ...(c.type ? { type: c.type } : {}) }
  return {
    data: [trace],
    layout: {
      width: letter === 'x' ? length + MARGIN.l + MARGIN.r : 500,
      height: letter === 'y' ? length + MARGIN.t + MARGIN.b : 300,
      margin: MARGIN,
      showlegend: false,
      [`${letter}axis`]: axis,
    },
  }
}

function ourConfig(c: Case): TickAxisConfig {
  const length = c.length ?? (c.letter === 'x' ? 600 : 300)
  const cfg: TickAxisConfig = { ...c.axis, type: c.type ?? 'linear', letter: c.letter, length }
  if (!c.axis.range) {
    const data = c.data!
    const lin = (v: AxisValue) => typeof v === 'string' ? Date.parse(v.replace(' ', 'T') + (v.length === 10 ? 'T00:00:00Z' : 'Z')) : v
    const nums = data.map(lin)
    const lo = Math.min(...nums)
    const hi = Math.max(...nums)
    if (c.trace === 'bar') {
      // plotly bars: value-axis extremes include 0 (unpadded) + padded tops (`cross_trace_calc`'s `setBaseAndTop`)
      Object.assign(cfg, { extent: [Math.min(0, lo), Math.max(0, hi)], padded: true, rangemode: 'tozero' })
    } else {
      // plotly scatter lines: y padded, x unpadded (`scatter/calc`'s `calcAxisExpansion`)
      Object.assign(cfg, { extent: [lo, hi], padded: c.letter === 'y' })
    }
  }
  return cfg
}

async function compute(page: Page, c: Case): Promise<{ ours: Ticks, plotly: PlotlyTicks, length: number }> {
  const { data, layout } = plotlyFigure(c)
  const cfg = ourConfig(c)
  const [ours, plotly] = await Promise.all([
    page.evaluate(cfg => window.computeTicks(cfg), cfg),
    page.evaluate(({ data, layout, axis }) => window.plotlyTicks(data, layout, axis), { data, layout, axis: `${c.letter}axis` as 'xaxis' | 'yaxis' }),
  ])
  return { ours, plotly, length: cfg.length }
}

test.beforeEach(async ({ page }) => {
  await page.goto('/svg-ticks.html')
  await page.evaluate(() => window.ready)
})

async function checkParity(page: Page, c: Case) {
  const { ours, plotly, length } = await compute(page, c)
  expect(plotly.length).toBe(length)
  const actual = { values: ours.values, labels: ours.labels, range: ours.range }
  const expected = { values: plotly.values, labels: plotly.labels, range: plotly.range }
  const reason = EXPECTED_DIFFS[c.name]
  if (reason) {
    expect(actual, `expected diff no longer differs (${reason}); remove from EXPECTED_DIFFS`).not.toEqual(expected)
  } else {
    expect(actual).toEqual(expected)
  }
}

for (const c of CASES) {
  test(`tick parity: ${c.name}`, async ({ page }) => checkParity(page, c))
}

// Date axes are timezone-naive in both plotly and `pltly/svg`; re-run them in a non-UTC,
// non-whole-hour browser timezone (UTC+12:45) to catch any local-time leakage.
test.describe('non-UTC browser timezone', () => {
  test.use({ timezoneId: 'Pacific/Chatham' })
  test('browser timezone override is in effect', async ({ page }) => {
    expect(await page.evaluate(() => new Date('2024-01-01T00:00:00Z').getTimezoneOffset())).toBe(-825)
  })
  for (const c of CASES.filter(c => c.type === 'date')) {
    test(`tick parity (Pacific/Chatham): ${c.name}`, async ({ page }) => checkParity(page, c))
  }
})

test('every EXPECTED_DIFFS entry names a case', () => {
  const names = new Set(CASES.map(c => c.name))
  expect(Object.keys(EXPECTED_DIFFS).filter(n => !names.has(n))).toEqual([])
})
