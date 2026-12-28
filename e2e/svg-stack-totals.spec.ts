/**
 * `layout.stacktotals` (`specs/done/stack-totals.md`), on a town's deaths by victim type (crashes' Wanaque): each
 * year's total over its stack, and no label inside a year's only segment, as its total says the same. Pinning a type
 * (`soloMode: 'hide'`) hides the others (`legendonly`): the totals are of it alone, and its labels all go, each its
 * year's only segment. Unpinning brings them back.
 */
import { test, expect, type Locator, type Page } from '@playwright/test'

const ID = 'stack-totals'

/** Driver, Passenger, Pedestrian, Cyclist, 2008–2025. */
const DEATHS = [
  [1, 0, 1, 1, 0, 2, 0, 1, 0, 1, 1, 0, 1, 0, 2, 1, 0, 1],
  [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
]
const YEARS = DEATHS[0].map((_, i) => 2008 + i)

async function open(page: Page): Promise<Locator> {
  await page.goto(`/svg-interact.html?fixture=${ID}&backend=svg`)
  const plot = page.locator(`[data-plot="${ID}"][data-backend="svg"]`)
  await plot.locator('.pltly-stacktotal').first().waitFor()
  return plot
}

/** The totals' texts, left to right. */
const totals = (plot: Locator) => plot.locator('.pltly-stacktotal').evaluateAll(els => els
  .map(el => ({ x: Number(el.getAttribute('x')), text: el.textContent }))
  .sort((a, b) => a.x - b.x)
  .map(t => t.text))

/** Each drawn trace's bar labels: how many. */
const labelCounts = (plot: Locator) => plot.locator('.pltly-bars').evaluateAll(groups => groups.map(g => [Number(g.getAttribute('data-trace')), g.querySelectorAll('.pltly-bartext').length]))

/** Each year's total over the types `shown`, where it's positive. */
const expected = (shown: number[]) => YEARS.flatMap((_, i) => {
  const total = shown.reduce((sum, k) => sum + DEATHS[k][i], 0)
  return total ? [`${total}`] : []
})

test("each year's total over its stack; a year's only segment keeps no label", async ({ page }) => {
  const plot = await open(page)
  expect(await totals(plot)).toEqual(expected([0, 1, 2, 3]))
  // labels only in 2011, 2017, 2018, 2023, which have two types each
  expect(await labelCounts(plot)).toEqual([[0, 4], [1, 2], [2, 2], [3, 0]])
  // over the plot area's top, below the paper's
  const [svg, top] = await Promise.all([
    plot.locator('svg.pltly-svg').boundingBox(),
    plot.locator('.pltly-stacktotals').boundingBox(),
  ])
  expect(top!.y).toBeGreaterThan(svg!.y)
})

test('pinning a type sums it alone, and its labels go; unpinning brings them back', async ({ page }) => {
  const plot = await open(page)
  const driver = plot.locator('.pltly-legend-item[data-name="Driver"] .pltly-legend-hit')
  await driver.click()
  await expect.poll(() => totals(plot)).toEqual(expected([0]))
  expect(await labelCounts(plot)).toEqual([[0, 0]])
  await driver.click()
  await expect.poll(() => totals(plot)).toEqual(expected([0, 1, 2, 3]))
  expect(await labelCounts(plot)).toEqual([[0, 4], [1, 2], [2, 2], [3, 0]])
})
