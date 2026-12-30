/**
 * crashes' /days on a phone, `touch: 'scrub'` with `scrub: 'any'` (the demo's `heatmap-scrub-any`: `heatmap-dock-line`'s
 * figure, days 0–365 along x, 2015–2024 up the heatmap's y, each day's mean in a panel under it). One finger on a plot
 * area moves the hover whichever way it goes, and the page doesn't scroll under it; a swipe from outside the plot areas
 * (the years, the gap between the panels) scrolls the page. A tap still pins a cell, two fingers still pinch the days.
 * A pinned cell stays through a tap on a plot area, the colorbar, or the years (where a tap picks a row), and goes with
 * a tap on the chart's other margins, its x tick labels, its legend's background, or beside it (`tapsChart`); with a
 * mouse (no dock: the plot's own pin) too.
 */
import { test, expect, devices, type Page } from '@playwright/test'

const id = 'heatmap-scrub-any'
const root = (fixture: string) => `[data-plot="${fixture}"][data-backend="svg"]`
const { defaultBrowserType: _, ...pixel7 } = devices['Pixel 7']
type Point = { x: number, y: number }

async function open(page: Page, fixture = id) {
  await page.goto(`/svg-interact.html?fixture=${fixture}&backend=svg`)
  await page.locator(`${root(fixture)} .pltly-plot-bg`).first().waitFor()
  // (room to scroll)
  await page.addStyleTag({ content: 'body { min-height: 3000px }' })
  await page.locator(root(fixture)).scrollIntoViewIfNeeded()
}

/** CDP touch input (real touch events: the browser scrolls, and applies `touch-action`), each call the fingers down */
async function fingers(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  const send = (type: string, pts: Point[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) })) })
  /** Two animation frames: Chrome hands touchmoves to the page once a frame */
  const frames = () => page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  return {
    /** From `a` to `b` (each finger), in `n` moves, a frame each, then lifted */
    drag: async (a: Point[], b: Point[], n = 10) => {
      await send('touchStart', a)
      for (let i = 1; i <= n; i++) {
        await send('touchMove', a.map((p, j) => ({ x: p.x + (b[j].x - p.x) * i / n, y: p.y + (b[j].y - p.y) * i / n })))
        await frames()
      }
      await send('touchEnd', [])
      await page.waitForTimeout(400)
    },
    tap: async (p: Point) => {
      await send('touchStart', [p])
      await send('touchEnd', [])
      await page.waitForTimeout(400)
    },
  }
}

/** A cell's center, and the line's panel's middle on a day */
async function places(page: Page, fixture = id) {
  const box = async (s: string) => (await page.locator(`${root(fixture)} .pltly-plot-bg[data-subplot="${s}"]`).boundingBox())!
  const [heat, line] = [await box('xy'), await box('xy2')]
  const x = (day: number) => heat.x + (day + 0.5) / 366 * heat.width
  return {
    heat, line,
    cell: (day: number, year: number) => ({ x: x(day), y: heat.y + (2024.5 - year) / 10 * heat.height }),
    onLine: (day: number) => ({ x: x(day), y: line.y + line.height / 2 }),
  }
}

/** The outlined cells (`[day, year, state]`), the x range, and whether the page scrolled */
const state = (page: Page, fixture = id) => page.locator(root(fixture)).evaluate(r => {
  const b = r.querySelector('.pltly-plot-bg[data-subplot="xy"]')!.getBoundingClientRect()
  return {
    rings: [...r.querySelectorAll('.pltly-heatmap-cell')].map(g => {
      const c = g.querySelector('rect')!.getBoundingClientRect()
      return [Math.round((c.x + c.width / 2 - b.x) / b.width * 366 - 0.5), Math.round(2024.5 - (c.y + c.height / 2 - b.y) / b.height * 10), g.getAttribute('class')!.replace('pltly-heatmap-cell pltly-heatmap-cell--', '')]
    }),
    range: r.querySelector('.pltly-xaxis')!.getAttribute('data-range'),
    scrolled: window.scrollY !== window.pltlyScrollY0,
  }
})
declare global { interface Window { pltlyScrollY0: number } }
const mark = (page: Page) => page.evaluate(() => { window.pltlyScrollY0 = window.scrollY })

/** A point in `within` (client px) whose topmost element matches `selector`, scanning it in rows */
const pointOn = (page: Page, selector: string, within: { x: number, y: number, width: number, height: number }) =>
  page.evaluate(([selector, r]) => {
    for (let y = r.y + 2; y < r.y + r.height - 2; y += 4) {
      for (let x = r.x + 2; x < r.x + r.width - 2; x += 2) {
        if (document.elementFromPoint(x, y)?.matches(selector)) return { x, y }
      }
    }
    return null
  }, [selector, within] as const)

test.describe('on a phone', () => {
  test.use(pixel7)

  test("one finger moves the hover up a column, and the page stays (`scrub: 'any'`); with `'sideways'`, the same drag scrolls the page", async ({ page }) => {
    const seen: Record<string, unknown> = {}
    for (const fixture of [id, 'heatmap-dock-line']) {
      await open(page, fixture)
      await page.locator('.pltly-dock').waitFor()
      const { cell } = await places(page, fixture)
      const f = await fingers(page)
      await mark(page)
      const [a, b] = [cell(150, 2016), cell(150, 2022)]
      await f.drag([a], [{ x: a.x, y: b.y }])
      const s = await state(page, fixture)
      seen[fixture] = { rings: s.rings.map(([d, ...rest]) => [Math.abs((d as number) - 150) <= 1, ...rest]), scrolled: s.scrolled }
    }
    expect(seen).toEqual({
      [id]: { rings: [[true, 2022, 'hover']], scrolled: false },
      'heatmap-dock-line': { rings: [], scrolled: true },
    })
  })

  test('one finger moves any way on the line\'s panel too, and a swipe up from the years, or from between the panels, scrolls the page', async ({ page }) => {
    await open(page)
    await page.locator('.pltly-dock').waitFor()
    const { heat, line, cell, onLine } = await places(page)
    const f = await fingers(page)
    const up = (p: Point) => ({ x: p.x, y: p.y - 120 })
    const swiped: boolean[] = []
    // (the line's panel: down it, at one day)
    await mark(page)
    await f.drag([{ ...onLine(200), y: line.y + 10 }], [{ ...onLine(200), y: line.y + line.height - 10 }])
    swiped.push((await state(page)).scrolled)
    for (const from of [{ x: heat.x - 20, y: cell(0, 2018).y }, { x: heat.x + heat.width / 2, y: (heat.y + heat.height + line.y) / 2 }]) {
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.locator(root(id)).scrollIntoViewIfNeeded()
      await mark(page)
      await f.drag([from], [up(from)])
      swiped.push((await state(page)).scrolled)
    }
    expect(swiped).toEqual([false, true, true])
  })

  test('a tap that moves a few px still pins a cell; two fingers spread apart still zoom the days, and the page stays', async ({ page }) => {
    await open(page)
    await page.locator('.pltly-dock').waitFor()
    const { cell } = await places(page)
    const f = await fingers(page)
    await mark(page)
    const c = cell(100, 2019)
    await f.drag([c], [{ x: c.x, y: c.y + 4 }], 2)
    const tapped = await state(page)
    const [l, r] = [cell(150, 2020), cell(200, 2020)]
    await f.drag([l, r], [{ ...l, x: l.x - 60 }, { ...r, x: r.x + 60 }])
    const pinched = await state(page)
    expect({
      tapped: { ...tapped, rings: tapped.rings.map(([d, ...rest]) => [Math.abs((d as number) - 100) <= 1, ...rest]) },
      zoomed: pinched.range !== tapped.range,
      scrolled: pinched.scrolled,
    }).toEqual({ tapped: { rings: [[true, 2019, 'pinned']], range: tapped.range, scrolled: false }, zoomed: true, scrolled: false })
  })

  test("a pinned cell stays through a tap on a plot area, the colorbar, the dock or the years (where a tap picks a row), and goes with a tap on the days' labels, between the panels, the legend's background, or beside the chart", async ({ page }) => {
    await open(page)
    await page.locator('.pltly-dock').waitFor()
    const { heat, line, cell } = await places(page)
    const f = await fingers(page)
    const pinned = () => page.locator('.pltly-dock').evaluate(d => d.hasAttribute('data-pinned'))
    const svg = (await page.locator(`${root(id)} svg.pltly-svg`).boundingBox())!
    const colorbar = (await page.locator(`${root(id)} .pltly-colorbar`).boundingBox())!
    const dock = (await page.locator('.pltly-dock').boundingBox())!
    // (the legend's background between its items, once a touch has made their hit regions touch-sized)
    await f.tap(cell(120, 2017))
    const legend = (await page.locator(`${root(id)} .pltly-legend`).boundingBox())!
    const legendBg = await pointOn(page, '.pltly-legend-bg', legend)
    expect(legendBg).not.toBeNull()
    const taps: [string, Point][] = [
      ['a cell', cell(300, 2021)],
      ['the colorbar', { x: colorbar.x + colorbar.width / 2, y: colorbar.y + colorbar.height / 2 }],
      ['the dock', { x: dock.x + 20, y: dock.y + dock.height / 2 }],
      ['the years', { x: heat.x - 20, y: cell(0, 2018).y }],
      ["the days' labels", { x: heat.x + heat.width / 2, y: line.y + line.height + 12 }],
      ['between the panels', { x: heat.x + heat.width / 2, y: (heat.y + heat.height + line.y) / 2 }],
      ["the legend's background", legendBg!],
      ['beside the chart', { x: svg.x - 10, y: cell(0, 2018).y }],
    ]
    const after: Record<string, boolean> = {}
    for (const [name, p] of taps) {
      if (!await pinned()) await f.tap(cell(120, 2017))
      await f.tap(p)
      after[name] = await pinned()
    }
    expect(after).toEqual({
      'a cell': true,
      'the colorbar': true,
      'the dock': true,
      'the years': true,
      "the days' labels": false,
      'between the panels': false,
      "the legend's background": false,
      'beside the chart': false,
    })
  })
})

test('with a mouse (the plot\'s own pin, no dock): a click between the panels unpins a cell; on the colorbar or the years (where a click picks a row), it stays', async ({ page }) => {
  await open(page)
  const { heat, line, cell } = await places(page)
  const colorbar = (await page.locator(`${root(id)} .pltly-colorbar`).boundingBox())!
  const pinnedCells = async () => (await state(page)).rings.filter(r => r[2] === 'pinned').length
  const after: Record<string, number> = {}
  for (const [name, p] of [
    ['the colorbar', { x: colorbar.x + colorbar.width / 2, y: colorbar.y + colorbar.height / 2 }],
    ['the years', { x: heat.x - 20, y: cell(0, 2018).y }],
    ['between the panels', { x: heat.x + heat.width / 2, y: (heat.y + heat.height + line.y) / 2 }],
  ] as const) {
    if (!await pinnedCells()) {
      const c = cell(120, 2017)
      await page.mouse.click(c.x, c.y)
    }
    await page.mouse.click(p.x, p.y)
    await page.waitForTimeout(100)
    after[name] = await pinnedCells()
  }
  expect(after).toEqual({ 'the colorbar': 1, 'the years': 1, 'between the panels': 0 })
})
