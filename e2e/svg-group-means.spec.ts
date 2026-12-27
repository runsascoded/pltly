/**
 * `layout.groupmeans` (pltly's; `specs/done/group-mean-lines.md`), in the browser: a line across each month's bars
 * at its mean over the years, which hovering or pinning a year leaves alone (though the year's bars narrow, by
 * `activeStyle`), and hiding one moves; the mean on the unified hover box's title.
 */
import { test, expect, type Page } from '@playwright/test'

const ID = 'by-month-means'

async function open(page: Page, id = ID) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
  const plot = page.locator(`[data-plot="${id}"][data-backend="svg"]`)
  // (attached: a flat line's box has no height, which Playwright counts as not visible)
  await plot.locator('.pltly-groupmeans path').first().waitFor({ state: 'attached' })
  const lines = () => plot.locator('.pltly-groupmeans path').evaluateAll(ps => ps.map(p => p.getAttribute('d')))
  const bars = () => plot.locator('.pltly-bars rect').evaluateAll(rs => rs.map(r => r.getAttribute('width')))
  const item = (name: string) => plot.locator(`.pltly-legend-item[data-name="${name}"]`)
  return { plot, lines, bars, item }
}

test("hovering or pinning a year narrows its bars, and leaves the months' lines alone", async ({ page }) => {
  const { lines, bars, item } = await open(page)
  const idle = await lines()
  // each month: an underlay, then a line
  expect(idle.length).toBe(24)
  const idleBars = await bars()
  for (const name of ["'18", "'25"]) {
    await item(name).hover()
    await expect.poll(bars).not.toEqual(idleBars)
    expect(await lines()).toEqual(idle)
    await item(name).click()
    await page.mouse.move(0, 0)
    await expect.poll(bars).not.toEqual(idleBars)
    expect(await lines()).toEqual(idle)
    await item(name).click()
  }
})

test("hiding a year (`legendonly`) moves the lines, which it then rejoins", async ({ page }) => {
  const { lines } = await open(page)
  const idle = await lines()
  await page.locator('button.next').click()
  await expect.poll(lines).not.toEqual(idle)
  // (Jan–Oct move: '25 has no Nov or Dec)
  const moved = await lines()
  expect(moved.map((d, i) => d === idle[i])).toEqual(Array.from({ length: 24 }, (_, i) => i % 12 >= 10))
  await page.locator('button.next').click()
  await expect.poll(lines).toEqual(idle)
})

test("a month's mean on the unified hover box's title (`groupmeans.hovertemplate`)", async ({ page }) => {
  const { plot } = await open(page)
  const bar = plot.locator('.pltly-bars rect').first()
  const b = (await bar.boundingBox())!
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  const title = plot.locator('.pltly-hover-unified .title')
  await expect(title).toHaveCount(1)
  // Jan: '18 60, '19 54, '21 55, '22 62, '23 56, '24 63, '25 57 ('20's 21 left out): 407 / 7
  expect((await title.allTextContents()).map(s => s.trim())).toEqual(['Jan · avg 58.1'])
})

test("trailing windows: a segment between each pair of years' points, which pinning leaves alone; each year's row its own mean", async ({ page }) => {
  const { plot, lines, item } = await open(page, 'by-month-trailing')
  const idle = await lines()
  // 7 years drawn ('16–'22): 6 segments a month, each an underlay and a line
  expect(idle.length).toBe(2 * 6 * 12)
  await item("'22").click()
  await page.mouse.move(0, 0)
  expect(await lines()).toEqual(idle)
  await item("'22").click()
  const bar = plot.locator('.pltly-bars rect').first()
  const b = (await bar.boundingBox())!
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  const rows = plot.locator('.pltly-hover-unified .pltly-hover-item')
  await expect(rows).toHaveCount(7)
  // Jan: '13 47, '14 37, '15 44, '16 34, '17 41, '18 48, '19 38, '20 45, '21 35, '22 42
  expect((await rows.allTextContents()).map(s => s.trim())).toEqual([
    "'16 : 34 (3-yr avg 38.3)", "'17 : 41 (3-yr avg 39.7)", "'18 : 48 (3-yr avg 41.0)", "'19 : 38 (3-yr avg 42.3)",
    "'20 : 45 (3-yr avg 43.7)", "'21 : 35 (3-yr avg 39.3)", "'22 : 42 (3-yr avg 40.7)",
  ])
})
