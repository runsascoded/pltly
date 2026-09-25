/**
 * Hover dismissal and touch, both backends: `scroll-hover-dismiss`'s gestures (plotly backend,
 * `default-fade` props) replayed on the hover page's `dismiss` fixture, which renders the same
 * props with either backend. Each gesture must give the same outcome on both, and the plotly
 * backend's intended one:
 * - a one-finger drag across the plot leaves no hover behind, including one that was showing;
 * - a tap on a point shows (and keeps) its hover;
 * - a tap off the plot clears it;
 * - the mouse leaving the plot clears it.
 *
 * Touches are synthetic `TouchEvent`s on each backend's plot area (plotly's `.nsewdrag`, our
 * `.pltly-plot-bg`), at plot-area pixel positions read from the plotly backend (the two plot areas
 * are at parity, `svg-scene-parity`).
 */
import { test, expect, type Page } from '@playwright/test'

type Backend = 'plotly' | 'svg'
type Pt = [number, number]

test.use({ hasTouch: true })

const ID = 'dismiss'
const plotSelector = (b: Backend) => b === 'plotly' ? '.nsewdrag' : '.pltly-plot-bg'

async function open(page: Page, backend: Backend) {
  await page.goto(`/svg-hover.html?fixture=${ID}&backend=${backend}`)
  await page.locator(`[data-plot="${ID}"] ${plotSelector(backend)}`).first().waitFor()
}

/** Plot-area pixel positions of trace A's points (A is y = x), from the plotly backend. */
async function targets(page: Page): Promise<Pt[]> {
  await open(page, 'plotly')
  return (await page.evaluate(id => window.hoverTargets(id), ID)).points.slice(0, 6)
}

const parts = (page: Page, backend: Backend) => page.evaluate(([id, b]) => window.hoverParts(id, b), [ID, backend] as const)

/** One finger through `path` (plot-area pixels) on the plot area, then past any late hover. */
async function touch(page: Page, backend: Backend, path: Pt[]): Promise<number> {
  await page.locator(`[data-plot="${ID}"] ${plotSelector(backend)}`).first().evaluate(async (el, path) => {
    const box = el.getBoundingClientRect()
    const t = ([x, y]: Pt) => new Touch({ identifier: 1, target: el, clientX: box.left + x, clientY: box.top + y })
    const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
    const fire = (type: string, p: Touch, active: boolean) =>
      el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: active ? [p] : [], changedTouches: [p] }))
    fire('touchstart', t(path[0]), true)
    for (const p of path.slice(1)) { await wait(30); fire('touchmove', t(p), true) }
    await wait(30)
    fire('touchend', t(path[path.length - 1]), false)
  }, path)
  await page.waitForTimeout(400)
  return parts(page, backend)
}

async function tapOffPlot(page: Page) {
  await page.locator('h1').evaluate(el => {
    const t = new Touch({ identifier: 1, target: el, clientX: 5, clientY: 5 })
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [t], changedTouches: [t] }))
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [t] }))
  })
}

let pts: Pt[]
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  pts = await targets(page)
  await page.close()
})

/** Each gesture's outcome (hover elements drawn), per backend. */
async function outcomes(page: Page, backend: Backend) {
  await open(page, backend)
  const drag = await touch(page, backend, [pts[3], pts[4], pts[5]])
  const tap = await touch(page, backend, [pts[4]])
  const dragAfterTap = await touch(page, backend, [pts[5], pts[4], pts[3]])
  await touch(page, backend, [pts[4]])
  await tapOffPlot(page)
  await expect.poll(() => parts(page, backend)).toBe(0)
  const afterTapOff = await parts(page, backend)
  await touch(page, backend, [pts[4]])
  const box = (await page.locator(`[data-plot="${ID}"] ${plotSelector(backend)}`).first().boundingBox())!
  await page.mouse.move(box.x + pts[2][0], box.y + pts[2][1])
  await expect.poll(() => parts(page, backend)).toBeGreaterThan(0)
  const mouseOn = await parts(page, backend)
  await page.mouse.move(2, 2)
  await expect.poll(() => parts(page, backend)).toBe(0)
  const mouseOff = await parts(page, backend)
  return { drag, tap, dragAfterTap, afterTapOff, mouseOn, mouseOff }
}

test('dismissal and touch: same outcomes on both backends', async ({ page }) => {
  const plotly = await outcomes(page, 'plotly')
  const svg = await outcomes(page, 'svg')
  // closest-mode hover on one point: one label
  expect(plotly).toEqual({ drag: 0, tap: 1, dragAfterTap: 0, afterTapOff: 0, mouseOn: 1, mouseOff: 0 })
  expect(svg).toEqual(plotly)
})

test('svg: a touch tap shows the hover without an onHover event (as plotly)', async ({ page }) => {
  for (const backend of ['plotly', 'svg'] as const) {
    await open(page, backend)
    expect(await touch(page, backend, [pts[4]])).toBe(1)
    expect(await page.evaluate(key => window.hoverLogs[key] ?? [], `${ID}:${backend}`)).toEqual([])
  }
})
