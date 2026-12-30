/**
 * The app keeps a heatmap's pinned cell (`<SvgBackend pinnedCell onPinnedCellChange>`), docked or not: a click or tap
 * that pins or unpins asks for the pin, the chart shows what the app passes back, and the app can move it. Here the
 * app (`heatmap-pin-kept`) re-lays the cells out ("next": each row's days a column right, as crashes' /days lines its
 * rows up on a holiday) and moves its pin with its day, so the same day stays pinned. Docked, the same for a point
 * pinned on the line under the cells (`pinnedPoints` / `onPinnedPointsChange`).
 */
import { test, expect, devices, type Page } from '@playwright/test'

const id = 'heatmap-pin-kept'
const root = `[data-plot="${id}"][data-backend="svg"]`
const { defaultBrowserType: _, ...pixel7 } = devices['Pixel 7']
type Point = { x: number, y: number }

async function open(page: Page) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
  await page.locator(`${root} .pltly-plot-bg`).first().waitFor()
  await page.locator(root).scrollIntoViewIfNeeded()
  const box = async (s: string) => (await page.locator(`${root} .pltly-plot-bg[data-subplot="${s}"]`).boundingBox())!
  const [b, l] = [await box('xy'), await box('xy2')]
  /** Row `r` (0: 2021, at the bottom), column `c`'s center */
  const at = (r: number, c: number): Point => ({ x: b.x + (c + 0.5) * b.width / 12, y: b.y + b.height - (r + 0.5) * b.height / 3 })
  /** The line's point in column `c`, at `day` (the line's panel: y2 -1–12) */
  const point = (c: number, day: number): Point => ({ x: at(0, c).x, y: l.y + (12 - day) / 13 * l.height })
  return { at, point }
}

/** What the app was asked for (`onPinnedCellChange`), the pin the chart shows (`onCellsChange`'s last), and the pinned
 *  outlines drawn */
const state = (page: Page) => page.evaluate(([k, sel]) => ({
  asked: window.pinLogs[k] ?? [],
  shown: (window.cellsLogs[k] ?? []).at(-1)?.pinned ?? null,
  outlines: document.querySelectorAll(`${sel} .pltly-heatmap-cell--pinned`).length,
}), [`${id}:svg`, root] as const)

/** The points the app was asked to pin, and the line's pinned marks (`[column, day]`) */
const pointState = (page: Page) => page.evaluate(([k, sel]) => {
  const r = document.querySelector(sel)!
  const [b, l] = ['xy', 'xy2'].map(s => r.querySelector(`.pltly-plot-bg[data-subplot="${s}"]`)!.getBoundingClientRect())
  return {
    asked: window.pinPointLogs[k] ?? [],
    marks: [...r.querySelectorAll('.pltly-point-mark--pinned')].map(g => {
      const c = g.getBoundingClientRect()
      const [x, y] = [c.x + c.width / 2, c.y + c.height / 2]
      return [Math.round((x - b.x) / b.width * 12 - 0.5), Math.round(12 - (y - l.y) / l.height * 13)]
    }),
  }
}, [`${id}:svg`, root] as const)

const next = (page: Page) => page.locator(`.panel:has(${root}) button.next`)

test("with a mouse (not docked): a click asks for the pin; the app moves it with its day through a re-layout; a click on it again, Escape, or a click outside unpins; the app's pinned points are marked, and move with it", async ({ page }) => {
  const { at } = await open(page)
  const steps = []
  // 2022, day 4
  const p = at(1, 4)
  await page.mouse.click(p.x, p.y)
  steps.push(await state(page))
  await next(page).click()
  steps.push(await state(page))
  // (the day is a column right now)
  const q = at(1, 5)
  await page.mouse.click(q.x, q.y)
  steps.push(await state(page))
  await page.mouse.click(q.x, q.y)
  await page.keyboard.press('Escape')
  steps.push(await state(page))
  await page.mouse.click(q.x, q.y)
  await page.mouse.click(5, 5)
  steps.push(await state(page))
  // the app pins the line's 3rd point (day 1, now), and "next" moves it with its day
  await page.locator(`.panel:has(${root}) button.pin-point`).click()
  const points = [await pointState(page)]
  await next(page).click()
  points.push(await pointState(page))
  expect(points).toEqual([{ asked: [], marks: [[2, 1]] }, { asked: [], marks: [[3, 1]] }])
  expect(steps).toEqual([
    { asked: ['1,4'], shown: '1,4', outlines: 1 },
    { asked: ['1,4'], shown: '1,5', outlines: 1 },
    { asked: ['1,4', null], shown: null, outlines: 0 },
    { asked: ['1,4', null, '1,5', null], shown: null, outlines: 0 },
    { asked: ['1,4', null, '1,5', null, '1,5', null], shown: null, outlines: 0 },
  ])
})

test.describe('on a phone (Pixel 7), docked', () => {
  test.use(pixel7)

  test("a tap asks for the pin; the app moves it with its day, and the dock reads the same day; the dock's × unpins", async ({ page }) => {
    const { at } = await open(page)
    await page.locator('.pltly-dock').waitFor()
    const cdp = await page.context().newCDPSession(page)
    const tap = async (p: Point) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(p.x), y: Math.round(p.y) }] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await page.waitForTimeout(400)
    }
    const head = () => page.locator(`.panel:has(${root}) .pltly-dock`).evaluate(d => d.querySelector('.pltly-dock-head')?.textContent ?? d.textContent)
    const steps = []
    await tap(at(1, 4))
    steps.push({ ...await state(page), dock: await head() })
    const b = (await next(page).boundingBox())!
    await tap({ x: b.x + b.width / 2, y: b.y + b.height / 2 })
    steps.push({ ...await state(page), dock: await head() })
    const x = (await page.locator(`.panel:has(${root}) .pltly-dock-unpin`).boundingBox())!
    await tap({ x: x.x + x.width / 2, y: x.y + x.height / 2 })
    steps.push({ ...await state(page), dock: await head() })
    expect(steps).toEqual([
      { asked: ['1,4'], shown: '1,4', outlines: 1, dock: '2022 day 4' },
      { asked: ['1,4'], shown: '1,5', outlines: 1, dock: '2022 day 4' },
      { asked: ['1,4', null], shown: null, outlines: 0, dock: 'Tap the chart for its numbers' },
    ])
  })

  test("a tap on the line asks for its point (and the cell's pin to go); the app moves it with its day, and the dock reads the same day; the dock's × unpins", async ({ page }) => {
    const { at, point } = await open(page)
    await page.locator('.pltly-dock').waitFor()
    const cdp = await page.context().newCDPSession(page)
    const tap = async (p: Point) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(p.x), y: Math.round(p.y) }] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await page.waitForTimeout(400)
    }
    const head = () => page.locator(`.panel:has(${root}) .pltly-dock`).evaluate(d => d.querySelector('.pltly-dock-head')?.textContent ?? d.textContent)
    const all = async () => ({ cell: await state(page), points: await pointState(page), dock: await head() })
    const steps = []
    await tap(at(1, 4))
    // day 7, in column 7
    await tap(point(7, 7))
    steps.push(await all())
    const b = (await next(page).boundingBox())!
    await tap({ x: b.x + b.width / 2, y: b.y + b.height / 2 })
    steps.push(await all())
    const x = (await page.locator(`.panel:has(${root}) .pltly-dock-unpin`).boundingBox())!
    await tap({ x: x.x + x.width / 2, y: x.y + x.height / 2 })
    steps.push(await all())
    expect(steps).toEqual([
      { cell: { asked: ['1,4', null], shown: null, outlines: 0 }, points: { asked: ['1.7'], marks: [[7, 7]] }, dock: 'day 7' },
      { cell: { asked: ['1,4', null], shown: null, outlines: 0 }, points: { asked: ['1.7'], marks: [[8, 7]] }, dock: 'day 7' },
      { cell: { asked: ['1,4', null], shown: null, outlines: 0 }, points: { asked: ['1.7', null], marks: [] }, dock: 'Tap the chart for its numbers' },
    ])
  })
})
