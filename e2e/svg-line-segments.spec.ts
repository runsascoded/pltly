/**
 * `line.segments` (pltly): one trace drawn in two colors stays one trace. Either side of the seam, unified hover
 * shows one row for it, its swatch in that side's color, and a legend pin keeps all of it lit
 * (`specs/done/crashes-plot-polish.md` §5).
 */
import { test, expect, type Page } from '@playwright/test'

const plot = '[data-plot="line-segments"][data-backend="svg"]'
const DARK = '#08519c'
const ORANGE = '#e6550d'

/** The unified box's rows: trace, and its swatch's line color. */
const rows = (page: Page) => page.locator(`${plot} .pltly-hover-item`).evaluateAll(items => items.map(it => [
  Number(it.getAttribute('data-trace')),
  it.querySelector('line')?.getAttribute('stroke') ?? null,
]))
/** Trace 1's polylines' strokes, in order. */
const strokes = (page: Page) => page.locator(`${plot} .pltly-scatter[data-trace="1"] polyline`).evaluateAll(ls => ls.map(l => l.getAttribute('stroke')))

test("one row either side of the seam, in that side's color; a pin lights the whole line", async ({ page }) => {
  await page.goto('/svg-interact.html?fixture=line-segments&backend=svg')
  const markers = page.locator(`${plot} .pltly-scatter[data-trace="1"] .pltly-marker`)
  await markers.first().waitFor()
  expect(await strokes(page)).toEqual([DARK, ORANGE])
  // Sep 2025, then Apr 2026
  await markers.nth(2).hover()
  await expect.poll(() => rows(page)).toEqual([[0, '#4292c6'], [1, DARK]])
  await markers.nth(9).hover()
  await expect.poll(() => rows(page)).toEqual([[0, DARK], [1, ORANGE]])
  await page.locator(`${plot} .pltly-legend-item[data-name="'26"] .pltly-legend-hit`).click()
  const opacity = (trace: number) => page.locator(`${plot} .pltly-scatter[data-trace="${trace}"]`).getAttribute('opacity')
  await expect.poll(async () => [await opacity(0), await opacity(1)]).toEqual(['0.3', null])
})
