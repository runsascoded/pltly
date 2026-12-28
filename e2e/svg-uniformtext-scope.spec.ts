/**
 * `layout.uniformtext.scope` (`specs/done/uniformtext-scope.md`), on crashes' NJ DOT stacks: plot-wide (plotly's),
 * every label at one size; `'trace'`, each series' at one, so short labels in tall segments don't shrink to another
 * series' long ones. Labels under `minsize` (7px) hide either way.
 */
import { test, expect, type Page } from '@playwright/test'

interface Label { trace: number, size: number }

/** The shown bar labels: trace, and font px as drawn (to 0.01). */
async function labels(page: Page, id: string): Promise<Label[]> {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
  const plot = page.locator(`[data-plot="${id}"][data-backend="svg"]`)
  await plot.locator('.pltly-bartext').first().waitFor()
  return plot.locator('.pltly-bars').evaluateAll(groups => groups.flatMap(g => [...g.querySelectorAll('.pltly-bartext')].map(el => {
    const scale = Number(/scale\(([\d.]+)\)/.exec(el.getAttribute('transform') ?? '')?.[1] ?? 1)
    return { trace: Number(g.getAttribute('data-trace')), size: Math.round(Number(el.getAttribute('font-size')) * scale * 100) / 100 }
  })))
}

/** Each trace's distinct label sizes, by trace. */
const sizesByTrace = (ls: Label[]) => {
  const by = new Map<number, Set<number>>()
  for (const { trace, size } of ls) by.set(trace, (by.get(trace) ?? new Set()).add(size))
  return [...by].sort(([a], [b]) => a - b).map(([trace, sizes]) => [trace, [...sizes]] as const)
}

test("by severity: plot-wide, one size for every label; `'trace'`, one per series, Injury's larger than Other's", async ({ page }) => {
  const plot = await labels(page, 'uniform-severity-plot')
  const trace = await labels(page, 'uniform-severity-trace')
  // Fatal's segments are too thin for a label at 7px; Injury and Other label all 16 years
  const counts = (ls: Label[]) => [0, 1, 2].map(k => ls.filter(l => l.trace === k).length)
  expect([counts(plot), counts(trace)]).toEqual([[0, 16, 16], [0, 16, 16]])
  const [common] = new Set(plot.map(l => l.size))
  expect(new Set(plot.map(l => l.size)).size).toBe(1)
  const [[, injury], [, other]] = sizesByTrace(trace)
  expect([injury.length, other.length, injury[0] > other[0], other[0]]).toEqual([1, 1, true, common])
})

test("by county: `'trace'` sizes each of the 21 series' labels alike, apart from the others', and hides those under 7px", async ({ page }) => {
  const shown = await labels(page, 'uniform-county-trace')
  const sizes = sizesByTrace(shown)
  expect([
    sizes.every(([, s]) => s.length === 1),
    Math.min(...shown.map(l => l.size)) >= 7,
    new Set(sizes.map(([, [s]]) => s)).size > 1,
    shown.length < 21 * 16,
  ]).toEqual([true, true, true, true])
})
