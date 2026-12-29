/**
 * A heatmap's cells (specs/heatmap-cell-focus.md), on the demo's `heatmap-cells` fixture: crashes' /days (a day × year
 * heatmap: days 0–365 along x, 2015–2024 up y; a date per cell as its `hovertext`), `dragmode: 'zoom'`, y fixed,
 * `touch: 'scrub'`, `doubleClick: 'reset'`, `hover: 'auto'` (the dock on a phone).
 */
import { test, expect, devices, type Page } from '@playwright/test'

declare global {
  interface Window { touchHoverLogs: Record<string, unknown[]> }
}

const id = 'heatmap-cells'
const root = `[data-plot="${id}"][data-backend="svg"]`

async function open(page: Page) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
  await page.locator(`${root} .pltly-plot-bg`).waitFor()
  await page.locator(root).scrollIntoViewIfNeeded()
}

/** The axes' tick labels */
const ticks = (page: Page) => page.locator(root).evaluate(r => ['x', 'y'].map(a => [...r.querySelectorAll(`.pltly-${a}axis text`)].map(t => t.textContent)))

/** The plot area, and a cell's center: x -0.5..365.5, y 2014.5..2024.5 */
async function cells(page: Page) {
  const box = (await page.locator(`${root} .pltly-plot-bg`).boundingBox())!
  return {
    box,
    at: (day: number, year: number) => ({ x: box.x + (day + 0.5) / 366 * box.width, y: box.y + (2024.5 - year) / 10 * box.height }),
    /** The outlines: `[day, year]` each rings (from its center), its state, and its opacity when not 1; whether each
     *  is its cell's size, 2px out */
    rings: () => page.locator(root).evaluate(async (r, b) => {
      // (a mouse move's render comes in a frame)
      await new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f)))
      return [...r.querySelectorAll('.pltly-heatmap-cell')].map(g => {
      const rect = g.querySelector('rect')!.getBoundingClientRect()
      const [cx, cy] = [rect.x + rect.width / 2, rect.y + rect.height / 2]
      const state = g.getAttribute('class')!.replace('pltly-heatmap-cell pltly-heatmap-cell--', '')
      const sized = Math.abs(rect.width - 4 - b.width / 366) < 0.2 && Math.abs(rect.height - 4 - b.height / 10) < 0.2
      return [Math.round((cx - b.x) / b.width * 366 - 0.5), Math.round(2024.5 - (cy - b.y) / b.height * 10), state + (g.getAttribute('opacity') ? `@${g.getAttribute('opacity')}` : ''), sized]
      })
    }, box),
  }
}

/** A cell's `hovertext` and z, as the fixture makes them (`demo/src/interact-fixtures.ts`'s `daysFigure`), as the dock
 *  shows them */
const date = (day: number, year: number) => new Date(Date.UTC(year, 0, 1 + day)).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const z = (day: number, year: number) => (300 + 120 * Math.sin(day / 58) + ((day * 37 + year * 11) % 90) + (day % 7 === 5 ? 160 : 0)).toFixed(2)

/** `onHover`'s `[x, y]`s */
const hovers = (page: Page) => page.evaluate(k => window.touchHoverLogs[k] ?? [], `${id}:svg`)

test('a hovered cell is outlined; a click pins it, then others are fainter; arrows step from it; a second click, or Escape, unpins', async ({ page }) => {
  await open(page)
  const { at, rings } = await cells(page)
  const steps: unknown[] = []
  // (cells are under 2px wide: the hovered cell, `onHover`'s, may be a column off the one aimed at)
  const move = async (day: number, year: number) => { const p = at(day, year); await page.mouse.move(p.x, p.y) }
  const click = async (day: number, year: number) => { const p = at(day, year); await page.mouse.click(p.x, p.y) }
  await move(300, 2020)
  steps.push(await rings())
  await click(300, 2020)
  steps.push(await rings())
  await move(310, 2018)
  steps.push(await rings())
  await click(300, 2020)
  steps.push(await rings())
  await click(300, 2020)
  // (the click focused the cells, with no ring: arrows step from the hovered cell)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowUp')
  steps.push(await rings(), await page.locator(`${root} .pltly-cells-focus`).getAttribute('stroke'))
  await page.keyboard.press('Escape')
  steps.push(await rings())
  const [a, b] = (await hovers(page)).slice(0, 2) as [number, number][]
  expect([Math.abs(a[0] - 300) <= 1 && a[1] === 2020, Math.abs(b[0] - 310) <= 1 && b[1] === 2018, ...steps]).toEqual([
    true, true,
    [[...a, 'hover', true]],
    [[...a, 'pinned', true]],
    [[...b, 'hover@0.5', true], [...a, 'pinned', true]],
    [[...a, 'hover', true]],
    [[a[0] + 1, a[1] + 1, 'hover@0.5', true], [...a, 'pinned', true]],
    'none',
    [],
  ])
  expect(await hovers(page)).toEqual([a, b, a, [a[0] + 1, a[1]], [a[0] + 1, a[1] + 1]])
})

test('Tab to the cells: a ring around them, and the middle cell hovers; arrows step it (`onHover`), Enter pins, Escape clears, Tab away ends it', async ({ page }) => {
  await open(page)
  const { rings } = await cells(page)
  const focus = page.locator(`${root} .pltly-cells-focus`)
  for (let i = 0; i < 20 && !await focus.evaluate(e => e === document.activeElement); i++) await page.keyboard.press('Tab')
  const ringed = () => focus.evaluate(e => e.getAttribute('stroke') !== 'none')
  const first = await rings()
  const [x0, y0] = first[0] as number[]
  const steps: unknown[] = [await ringed()]
  for (const key of ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowDown']) await page.keyboard.press(key)
  await page.keyboard.press('Enter')
  steps.push(await rings())
  await page.keyboard.press('Escape')
  steps.push(await rings())
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Shift+Tab')
  steps.push(await rings(), await ringed())
  // (the middle cell: by the plot's middle, about day 183 of 2020)
  expect([Math.abs(x0 - 183) <= 1 && Math.abs(y0 - 2019.5) <= 1, first.length, ...steps]).toEqual([
    true, 1, true,
    [[x0, y0 - 1, 'pinned', true]],
    [],
    [], false,
  ])
  // (after Escape, an arrow hovers where the keyboard was)
  expect(await hovers(page)).toEqual([[x0, y0], [x0 + 1, y0], [x0 + 1, y0 + 1], [x0, y0 + 1], [x0, y0], [x0, y0 - 1], [x0, y0 - 1]])
})

test.describe('on a phone (Pixel 7)', () => {
  // (a describe can't set the browser)
  const { defaultBrowserType: _, ...pixel7 } = devices['Pixel 7']
  test.use(pixel7)

  test('two fingers spread over the cells zoom x about them; y (fixed) stays', async ({ page }) => {
    await open(page)
    const box = (await page.locator(`${root} .pltly-plot-bg`).boundingBox())!
    const before = await ticks(page)
    const cdp = await page.context().newCDPSession(page)
    const y = Math.round(box.y + box.height / 2)
    const mid = box.x + box.width * 0.8
    const at = (d: number) => [{ x: Math.round(mid - d), y }, { x: Math.round(mid + d), y }]
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(30) })
    for (let d = 45; d <= 150; d += 15) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(d) })
      await page.evaluate(() => new Promise(r => requestAnimationFrame(r)))
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForTimeout(300)
    const [x, ys] = await ticks(page)
    // (Oct, by itself: 60px apart to 300, a fifth of the year about 0.8 of it)
    expect([before[0], x, ys]).toEqual([['Jan', 'Apr', 'Jul', 'Oct'], ['Oct'], before[1]])
  })

  test("a tap pins a cell in the dock, a scrub hovers another under it (`touch: 'scrub'`), a tap on a third moves the pin; the dock's × unpins, as does a tap on the pinned cell", async ({ page }) => {
    await open(page)
    const { at, rings } = await cells(page)
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: string, points: { x: number, y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) })) })
    const tap = async (day: number, year: number) => {
      await touch('touchStart', [at(day, year)])
      await touch('touchEnd', [])
      await page.waitForTimeout(400)
    }
    const dock = () => page.locator('.pltly-dock').evaluate(d => [...d.querySelectorAll('.pltly-dock-head, .pltly-dock-row, .pltly-dock-rest')].map(e => e.textContent))
    const steps: unknown[] = [await dock()]
    await tap(300, 2020)
    steps.push(await rings(), await dock())
    // one finger along 2017, from day 220 to 260 (30px: past a tap's)
    const [s, e] = [at(220, 2017), at(260, 2017)]
    await touch('touchStart', [s])
    for (let i = 1; i <= 10; i++) {
      await touch('touchMove', [{ x: s.x + (e.x - s.x) * i / 10, y: s.y }])
      await page.evaluate(() => new Promise(r => requestAnimationFrame(r)))
    }
    await touch('touchEnd', [])
    await page.waitForTimeout(300)
    steps.push(await rings(), await dock())
    // a tap on a third cell: the pin moves there, and the scrubbed cell is no longer hovered
    await tap(330, 2022)
    steps.push(await rings(), await dock())
    // the dock's ×: no pin (nor the plot's own), and a tap off the plot ends the hover
    const x = (await page.locator('.pltly-dock-unpin').boundingBox())!
    await touch('touchStart', [{ x: x.x + x.width / 2, y: x.y + x.height / 2 }])
    await touch('touchEnd', [])
    await page.waitForTimeout(400)
    steps.push(await rings(), await dock())
    await tap(300, 2020)
    steps.push(await rings(), await dock())
    await tap(300, 2020)
    steps.push(await rings(), await dock())
    // (cells are under 1px wide: the cells tapped and scrubbed to may be a column off the ones aimed at)
    const [h, p] = (steps[3] as [number, number][]).map(([d, y]) => [d, y])
    const [q] = (steps[5] as [number, number][]).map(([d, y]) => [d, y])
    expect([Math.abs(p[0] - 300) <= 1 && p[1] === 2020, Math.abs(h[0] - 260) <= 1 && h[1] === 2017, Math.abs(q[0] - 330) <= 1 && q[1] === 2022, ...steps]).toEqual([
      true, true, true,
      ['Tap the chart for its numbers'],
      [[...p, 'pinned', true]],
      [date(p[0], p[1]), `z${z(p[0], p[1])}`],
      [[...h, 'hover@0.5', true], [...p, 'pinned', true]],
      [date(p[0], p[1]), `z${z(p[0], p[1])}`, date(h[0], h[1]), `z${z(h[0], h[1])}`],
      [[...q, 'pinned', true]],
      [date(q[0], q[1]), `z${z(q[0], q[1])}`],
      [],
      ['Tap the chart for its numbers'],
      [[...p, 'pinned', true]],
      [date(p[0], p[1]), `z${z(p[0], p[1])}`],
      [],
      ['Tap the chart for its numbers'],
    ])
  })
})

test("zoomed in, the strip leaves out the days off the range and stays as tall (the plot doesn't move); a double-click brings them back", async ({ page }) => {
  await open(page)
  const { at } = await cells(page)
  const state = () => page.locator(root).evaluate(r => ({
    items: [...r.querySelectorAll('g.pltly-legend-item')].map(g => g.getAttribute('data-name')),
    poles: r.querySelectorAll('.pltly-legend-pole').length,
    top: Math.round(r.querySelector('.pltly-plot-bg')!.getBoundingClientRect().top),
  }))
  const steps = [await state()]
  // a zoom box from day 160 to day 290 (y is fixed: x only): Labor Day's the only one in it
  const [a, b] = [at(160, 2020), at(290, 2020)]
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(b.x, b.y, { steps: 8 })
  await page.mouse.up()
  await expect.poll(async () => (await state()).items.length).toBeLessThan(steps[0].items.length)
  steps.push(await state())
  await page.mouse.dblclick(a.x, a.y)
  await expect.poll(async () => (await state()).items.length).toBe(steps[0].items.length)
  steps.push(await state())
  const top = steps[0].top
  expect(steps).toEqual([
    { items: ['Hide all', 'DST starts', 'Memorial Day', 'Labor Day', 'Halloween', 'DST ends', 'Thanksgiving'], poles: 6, top },
    { items: ['Hide all', 'Labor Day'], poles: 1, top },
    { items: ['Hide all', 'DST starts', 'Memorial Day', 'Labor Day', 'Halloween', 'DST ends', 'Thanksgiving'], poles: 6, top },
  ])
})
