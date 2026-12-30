/**
 * Picking out a heatmap's rows and columns (`<SvgBackend picks onPicksChange onBandHover>`; the demo's `heatmap-picks`:
 * 2015–2020 up y, labeled every other year, days 0–23 along x, a line under the cells on y2; the app keeps the picks).
 * A row from its band of the y axis's labels, a column from the line's panel: with a mouse, hover crosses a row, a click
 * picks one (again lets it go), Cmd / Ctrl-click adds or takes out one, Shift-click a run from the last, a drag the run
 * (on the line: not a zoom, which a box on the cells still is). A hovered cell's cross shows over the picks, without a
 * veil of its own. On a phone, a tap on a year adds or takes it out, a long press, then a drag, adds a run (the page
 * stays put), and a swipe on the years scrolls. Escape, or a tap off the chart, lets them go.
 */
import { test, expect, devices, type Page } from '@playwright/test'

const id = 'heatmap-picks'
const root = `[data-plot="${id}"][data-backend="svg"]`
const key = `${id}:svg`
const { defaultBrowserType: _, ...pixel7 } = devices['Pixel 7']
type Point = { x: number, y: number }

async function open(page: Page) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
  await page.locator(`${root} .pltly-plot-bg`).first().waitFor()
  // (room to scroll)
  await page.addStyleTag({ content: 'body { min-height: 3000px }' })
  await page.locator(root).scrollIntoViewIfNeeded()
  const box = async (s: string) => (await page.locator(`${root} .pltly-plot-bg[data-subplot="${s}"]`).boundingBox())!
  const [heat, line] = [await box('xy'), await box('xy2')]
  const x = (c: number) => heat.x + (c + 0.5) * heat.width / 24
  const y = (year: number) => heat.y + heat.height - (year - 2015 + 0.5) * heat.height / 6
  return {
    heat,
    /** A year's band of the y axis's labels */
    year: (yr: number): Point => ({ x: heat.x - 30, y: y(yr) }),
    cell: (c: number, yr: number): Point => ({ x: x(c), y: y(yr) }),
    onLine: (c: number): Point => ({ x: x(c), y: line.y + line.height / 2 }),
  }
}

/** The app's last picks (`onPicksChange`), the last band hovered on its own (`onBandHover`), the relayouts (a zoom's);
 *  two frames on (`onBandHover` is reported after the hover's render paints) */
const logs = (page: Page) => page.evaluate(async k => {
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
  return {
    picks: (window.picksLogs[k] ?? []).at(-1) ?? null,
    band: (window.bandLogs[k] ?? []).at(-1) ?? null,
    relayouts: (window.relayoutLogs[k] ?? []).length,
  }
}, key)

/** What's drawn: the picks' cells (rows', columns'), veil pieces and rails; the hover's (or pin's) cross's */
const drawn = (page: Page) => page.locator(root).evaluate(r => {
  const count = (sel: string) => r.querySelectorAll(sel).length
  const of = (g: string) => [count(`${g} .pltly-heatmap-cross-row`), count(`${g} .pltly-heatmap-cross-column`), count(`${g} .pltly-heatmap-cross-veil`), count(`${g} .pltly-heatmap-cross-rail`)]
  return { picked: of('.pltly-heatmap-picks'), crossed: of('.pltly-heatmap-cross') }
})

test.describe('with a mouse', () => {
  test("a year's band: hover crosses its row; a click picks it (again lets it go); a drag picks the run; Shift-click runs from the last; Cmd-click takes one out; Escape lets them go", async ({ page }) => {
    const { year } = await open(page)
    const steps = []
    // (2017: no label)
    await page.mouse.move(year(2017).x, year(2017).y)
    steps.push({ ...await logs(page), ...await drawn(page) })
    await page.mouse.move(5, 5)
    steps.push(await logs(page))
    await page.mouse.click(year(2017).x, year(2017).y)
    await page.mouse.move(5, 5)
    steps.push({ ...await logs(page), ...await drawn(page) })
    await page.mouse.click(year(2017).x, year(2017).y)
    steps.push(await logs(page))
    // a drag from 2016's band to 2019's
    await page.mouse.move(year(2016).x, year(2016).y)
    await page.mouse.down()
    for (const yr of [2017, 2018, 2019]) await page.mouse.move(year(yr).x, year(yr).y, { steps: 3 })
    await page.mouse.up()
    steps.push(await logs(page))
    await page.keyboard.down('Shift')
    await page.mouse.click(year(2020).x, year(2020).y)
    await page.keyboard.up('Shift')
    steps.push(await logs(page))
    await page.keyboard.down('Meta')
    await page.mouse.click(year(2018).x, year(2018).y)
    await page.keyboard.up('Meta')
    steps.push(await logs(page))
    await page.keyboard.press('Escape')
    steps.push(await logs(page))
    expect(steps).toEqual([
      // (the row's 24 cells over the veil above and below it, its rails)
      { picks: null, band: 'row 2', relayouts: 0, picked: [0, 0, 0, 0], crossed: [24, 0, 2, 2] },
      { picks: null, band: null, relayouts: 0 },
      { picks: 'rows 2; cols ', band: null, relayouts: 0, picked: [24, 0, 2, 2], crossed: [0, 0, 0, 0] },
      { picks: null, band: 'row 2', relayouts: 0 },
      { picks: 'rows 1,2,3,4; cols ', band: 'row 4', relayouts: 0 },
      { picks: 'rows 1,2,3,4,5; cols ', band: 'row 5', relayouts: 0 },
      { picks: 'rows 1,2,4,5; cols ', band: 'row 3', relayouts: 0 },
      { picks: null, band: 'row 3', relayouts: 0 },
    ])
  })

  test("the line under the cells: hover names its column; a click picks it; a drag picks the run, not a zoom (a box on the cells still zooms, and keeps the picks); a click off the chart lets them go", async ({ page }) => {
    const { onLine, cell } = await open(page)
    const steps = []
    await page.mouse.move(onLine(7).x, onLine(7).y)
    steps.push(await logs(page))
    await page.mouse.click(onLine(7).x, onLine(7).y)
    steps.push(await logs(page))
    await page.mouse.move(onLine(3).x, onLine(3).y)
    await page.mouse.down()
    await page.mouse.move(onLine(9).x, onLine(9).y, { steps: 6 })
    await page.mouse.up()
    await page.mouse.move(5, 5)
    steps.push({ ...await logs(page), ...await drawn(page) })
    // a box on the cells
    await page.mouse.move(cell(12, 2016).x, cell(12, 2016).y)
    await page.mouse.down()
    await page.mouse.move(cell(18, 2019).x, cell(18, 2019).y, { steps: 6 })
    await page.mouse.up()
    steps.push(await logs(page))
    await page.mouse.click(5, 5)
    steps.push(await logs(page))
    expect(steps).toEqual([
      { picks: null, band: 'column 7', relayouts: 0 },
      { picks: 'rows ; cols 7', band: 'column 7', relayouts: 0 },
      // (the run's cells, 6 rows each, its rails, the veil either side)
      { picks: 'rows ; cols 3,4,5,6,7,8,9', band: null, relayouts: 0, picked: [0, 42, 2, 2], crossed: [0, 0, 0, 0] },
      { picks: 'rows ; cols 3,4,5,6,7,8,9', band: null, relayouts: 1 },
      { picks: null, band: null, relayouts: 1 },
    ])
  })

  test("a hovered cell's cross shows over the picks, without a veil of its own", async ({ page }) => {
    const { year, cell } = await open(page)
    await page.mouse.click(year(2017).x, year(2017).y)
    await page.mouse.move(cell(10, 2019).x, cell(10, 2019).y)
    expect({ ...await logs(page), ...await drawn(page) }).toEqual({
      picks: 'rows 2; cols ', band: null, relayouts: 0,
      picked: [24, 0, 2, 2],
      // (its row's 24 cells, its column's 6, their rails)
      crossed: [24, 6, 0, 4],
    })
  })
})

test.describe('on a phone (Pixel 7)', () => {
  test.use(pixel7)

  /** CDP touch input (the browser scrolls, as it would), each call the fingers down */
  async function finger(page: Page) {
    const cdp = await page.context().newCDPSession(page)
    const send = (type: string, pts: Point[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) })) })
    const frames = () => page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
    const moveTo = async (a: Point, b: Point, n = 8) => {
      for (let i = 1; i <= n; i++) {
        await send('touchMove', [{ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }])
        await frames()
      }
    }
    return {
      tap: async (p: Point) => {
        await send('touchStart', [p])
        await send('touchEnd', [])
        await page.waitForTimeout(400)
      },
      swipe: async (a: Point, b: Point) => {
        await send('touchStart', [a])
        await moveTo(a, b)
        await send('touchEnd', [])
        await page.waitForTimeout(400)
      },
      /** Held still past a long press, then dragged */
      press: async (a: Point, b: Point) => {
        await send('touchStart', [a])
        await page.waitForTimeout(500)
        await moveTo(a, b)
        await send('touchEnd', [])
        await page.waitForTimeout(400)
      },
    }
  }
  const scrolled = (page: Page) => page.evaluate(() => window.scrollY !== window.pltlyScrollY0)
  const mark = (page: Page) => page.evaluate(() => { window.pltlyScrollY0 = window.scrollY })

  test('a tap on a year adds or takes it out; a swipe on the years scrolls the page, picking nothing', async ({ page }) => {
    const { year } = await open(page)
    await page.locator('.pltly-dock').waitFor()
    const f = await finger(page)
    const steps = []
    await f.tap(year(2017))
    steps.push((await logs(page)).picks)
    await f.tap(year(2019))
    steps.push((await logs(page)).picks)
    await f.tap(year(2017))
    steps.push((await logs(page)).picks)
    await mark(page)
    await f.swipe(year(2016), { ...year(2016), y: year(2016).y - 150 })
    steps.push({ picks: (await logs(page)).picks, scrolled: await scrolled(page) })
    expect(steps).toEqual([
      'rows 2; cols ',
      'rows 2,4; cols ',
      'rows 4; cols ',
      { picks: 'rows 4; cols ', scrolled: true },
    ])
  })

  test("a long press, then a drag, along the line adds a run of columns (no dock pin), along the years a run of rows; the page stays put; a tap off the chart lets them go", async ({ page }) => {
    const { year, onLine } = await open(page)
    await page.locator('.pltly-dock').waitFor()
    const f = await finger(page)
    const pinned = () => page.locator('.pltly-dock').evaluate(d => d.hasAttribute('data-pinned'))
    const steps = []
    await mark(page)
    await f.press(onLine(3), onLine(8))
    steps.push({ ...await logs(page), ...await drawn(page), pinned: await pinned(), scrolled: await scrolled(page) })
    await f.press(year(2016), year(2018))
    steps.push({ picks: (await logs(page)).picks, scrolled: await scrolled(page) })
    await page.evaluate(() => window.scrollTo(0, 0))
    await f.tap({ x: 5, y: 5 })
    steps.push((await logs(page)).picks)
    expect(steps).toEqual([
      { picks: 'rows ; cols 3,4,5,6,7,8', band: null, relayouts: 0, picked: [0, 36, 2, 2], crossed: [0, 0, 0, 0], pinned: false, scrolled: false },
      { picks: 'rows 1,2,3; cols 3,4,5,6,7,8', scrolled: false },
      null,
    ])
  })

  test("a tap on the line pins its point in the dock (as before), picking nothing; the dock's × lets the picks go too", async ({ page }) => {
    const { year, onLine } = await open(page)
    await page.locator('.pltly-dock').waitFor()
    const f = await finger(page)
    const pinned = () => page.locator('.pltly-dock').evaluate(d => d.hasAttribute('data-pinned'))
    const steps = []
    await f.tap(year(2018))
    await f.tap(onLine(5))
    steps.push({ picks: (await logs(page)).picks, pinned: await pinned() })
    const x = (await page.locator('.pltly-dock-unpin').boundingBox())!
    await f.tap({ x: x.x + x.width / 2, y: x.y + x.height / 2 })
    steps.push({ picks: (await logs(page)).picks, pinned: await pinned() })
    expect(steps).toEqual([
      { picks: 'rows 3; cols ', pinned: true },
      { picks: null, pinned: false },
    ])
  })
})

test("without `picks`, the chart keeps its own (`heatmap-dock-line`: a click on a year's band picks its row, again lets it go)", async ({ page }) => {
  const fixture = 'heatmap-dock-line'
  const r = `[data-plot="${fixture}"][data-backend="svg"]`
  await page.goto(`/svg-interact.html?fixture=${fixture}&backend=svg`)
  await page.locator(`${r} .pltly-plot-bg`).first().waitFor()
  const heat = (await page.locator(`${r} .pltly-plot-bg[data-subplot="xy"]`).boundingBox())!
  // (2018: 2015–2024 up y)
  const at = { x: heat.x - 20, y: heat.y + heat.height * (1 - 3.5 / 10) }
  const veils = () => page.locator(r).evaluate(el => el.querySelectorAll('.pltly-heatmap-picks .pltly-heatmap-cross-veil').length)
  const steps = []
  await page.mouse.click(at.x, at.y)
  await page.mouse.move(5, 5)
  steps.push(await veils())
  await page.mouse.click(at.x, at.y)
  await page.mouse.move(5, 5)
  steps.push(await veils())
  // (the veil above and below the row)
  expect(steps).toEqual([2, 0])
})

