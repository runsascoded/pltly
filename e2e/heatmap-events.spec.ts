/**
 * A heatmap's events for the app (crashes' /days follows the hovered or pinned cell): docked on a phone (the demo's
 * `heatmap-dock-line`), the app's `onHover` and `onClick` fire alongside the dock's, and `onCellsChange` reports the
 * cells the dock's readout shows; with a mouse, not docked (`heatmap-cells`), `onCellsChange` reports the plot's own
 * hovered and pinned cells. The days run 0–365 along x, 2015–2024 up y (a cell is `row,column`: row 0 is 2015).
 */
import { test, expect, devices, type Page } from '@playwright/test'

const YEARS = [2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024]
const root = (id: string) => `[data-plot="${id}"][data-backend="svg"]`
type Point = { x: number, y: number }

async function open(page: Page, id: string) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
  await page.locator(`${root(id)} .pltly-plot-bg`).first().waitFor()
  await page.locator(root(id)).scrollIntoViewIfNeeded()
}

/** The heatmap's plot area, and a cell's center */
async function places(page: Page, id: string) {
  const heat = (await page.locator(`${root(id)} .pltly-plot-bg[data-subplot="xy"]`).boundingBox())!
  return { heat, cell: (day: number, year: number) => ({ x: heat.x + (day + 0.5) / 366 * heat.width, y: heat.y + (2024.5 - year) / 10 * heat.height }) }
}

/** What the app saw: `onHover`'s `[day, year]`s, `onClick`'s, and `onCellsChange`'s cells */
const seen = (page: Page, id: string) => page.evaluate(key => ({
  hovers: window.touchHoverLogs[key] ?? [],
  clicks: window.clickLogs[key] ?? [],
  cells: window.cellsLogs[key] ?? [],
}), `${id}:svg`)
/** A cell, as `onCellsChange` names it */
const at = (day: number, year: number) => `${YEARS.indexOf(year)},${day}`

test.describe('docked, on a phone', () => {
  const { defaultBrowserType: _, ...pixel7 } = devices['Pixel 7']
  test.use(pixel7)

  test("a tap pins a cell: `onClick`, and `onCellsChange` with the pin; a scrub along a row fires `onHover` and moves the hovered cell; a tap beside the heatmap (between it and the line's panel) unpins, and both go", async ({ page }) => {
    const id = 'heatmap-dock-line'
    await open(page, id)
    await page.locator('.pltly-dock').waitFor()
    const { heat, cell } = await places(page, id)
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: string, pts: Point[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) })) })
    const tap = async (p: Point) => {
      await touch('touchStart', [p])
      await touch('touchEnd', [])
      await page.waitForTimeout(400)
    }
    await tap(cell(120, 2017))
    const tapped = await seen(page, id)
    // one finger along 2020, from day 140 to 160
    await touch('touchStart', [cell(140, 2020)])
    for (let d = 142; d <= 160; d += 2) {
      await touch('touchMove', [cell(d, 2020)])
      await page.evaluate(() => new Promise(r => requestAnimationFrame(r)))
    }
    await touch('touchEnd', [])
    await page.waitForTimeout(300)
    const scrubbed = await seen(page, id)
    // (not the years: a tap there picks a row, and keeps the pin)
    await tap({ x: heat.x + heat.width / 2, y: heat.y + heat.height + 8 })
    const unpinned = await seen(page, id)

    // (a tap lands within a day of where it aimed: days are under 2px wide)
    const [[d]] = tapped.clicks as [number, number][]
    const days = (scrubbed.hovers as [number, number][]).map(([day]) => day)
    const last = days[days.length - 1]
    expect({
      tapped,
      near: [Math.abs(d - 120) <= 1, Math.abs(last - 160) <= 1, days.every((v, i) => !i || v > days[i - 1])],
      scrubbed: {
        years: (scrubbed.hovers as [number, number][]).map(([, y]) => y),
        cells: scrubbed.cells.slice(1),
      },
      unpinned: unpinned.cells.slice(scrubbed.cells.length),
    }).toEqual({
      tapped: { hovers: [], clicks: [[d, 2017]], cells: [{ hovered: null, pinned: at(d, 2017) }] },
      near: [true, true, true],
      scrubbed: {
        years: days.map(() => 2020),
        cells: days.map(day => ({ hovered: at(day, 2020), pinned: at(d, 2017) })),
      },
      unpinned: [{ hovered: null, pinned: null }],
    })
  })
})

test("with a mouse, not docked: `onCellsChange` follows the hovered cell and the plot's own pin; leaving the plot keeps the pin, Escape clears it", async ({ page }) => {
  const id = 'heatmap-cells'
  await open(page, id)
  const { cell } = await places(page, id)
  const [a, b] = [cell(100, 2019), cell(200, 2022)]
  await page.mouse.move(a.x, a.y)
  await page.waitForTimeout(100)
  await page.mouse.down()
  await page.mouse.up()
  await page.waitForTimeout(100)
  await page.mouse.move(b.x, b.y)
  await page.waitForTimeout(100)
  await page.mouse.move(5, 5)
  await page.waitForTimeout(100)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(100)
  const { clicks, cells } = await seen(page, id)
  const [[d]] = clicks as [number, number][]
  const e = Number(cells[2]?.hovered?.split(',')[1])
  expect({ near: [Math.abs(d - 100) <= 1, Math.abs(e - 200) <= 1], clicks, cells }).toEqual({
    near: [true, true],
    clicks: [[d, 2019]],
    cells: [
      { hovered: at(d, 2019), pinned: null },
      { hovered: at(d, 2019), pinned: at(d, 2019) },
      { hovered: at(e, 2022), pinned: at(d, 2019) },
      { hovered: null, pinned: at(d, 2019) },
      { hovered: null, pinned: null },
    ],
  })
})
