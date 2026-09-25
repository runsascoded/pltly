import { test, expect, type Page, type Locator } from '@playwright/test'

// Side effects of `applyFadeSolo`'s `Plotly.restyle` that must not leak into
// what the user sees (both found by the svg backend's interaction-parity
// tests, which render the same gestures declaratively):
// 1. The restyle redraws plotly's legend (`doTraceStyle` → `legend.draw`),
//    resetting text styles, so the pinned entry's bold vanished whenever a
//    click switched the pin (bold was only re-applied on `plotly_afterplot`,
//    which a restyle doesn't emit).
// 2. A restyle that changes calc (an active bar `width`) re-autoranges the
//    axes BEFORE the post-restyle range pin reads "the current" ranges, so
//    the widened range got pinned and stuck after un-hover.

const card = (page: Page, id: string): Locator => page.locator(`[data-plot="${id}"]`)
const legendItem = (root: Locator, name: string): Locator => root.locator('.legendtext', { hasText: new RegExp(`^${name}$`) })

/** Names of legend entries currently rendered bold (pltly's default `boldWeight` is 600). */
async function boldNames(root: Locator): Promise<string[]> {
  return root.locator('.legend .traces .legendtext').evaluateAll(els => els
    .filter(el => parseInt(getComputedStyle(el).fontWeight) >= 600)
    .map(el => el.textContent!.trim()))
}

/** Current [x range, y range] from plotly's resolved layout. */
async function ranges(root: Locator): Promise<number[][]> {
  return root.locator('.js-plotly-plot').evaluate(gd => {
    const fl = (gd as any)._fullLayout
    return [fl.xaxis.range.slice(), fl.yaxis.range.slice()]
  })
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.waitForSelector('[data-plot="bar-active-wide"] .barlayer .trace')
})

test('switching the pin keeps the new pinned entry bold', async ({ page }) => {
  const root = card(page, 'default-fade')
  await legendItem(root, 'A').click({ force: true })
  await expect.poll(() => boldNames(root)).toEqual(['A'])
  // Past plotly's 300ms `doubleClickDelay`, so the next click isn't a legend double-click.
  await page.waitForTimeout(400)
  await legendItem(root, 'B').click({ force: true })
  await page.waitForTimeout(300)
  expect(await boldNames(root)).toEqual(['B'])
})

test('hovering a bar trace whose active style widens it leaves the axes put', async ({ page }) => {
  const root = card(page, 'bar-active-wide')
  const before = await ranges(root)
  await legendItem(root, 'B').hover({ force: true })
  await page.waitForTimeout(300)
  const during = await ranges(root)
  await page.mouse.move(0, 0)
  await page.waitForTimeout(300)
  const after = await ranges(root)
  expect({ during, after }).toEqual({ during: before, after: before })
})
