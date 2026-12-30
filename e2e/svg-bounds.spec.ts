/**
 * `minallowed` / `maxallowed` on the SVG backend: a drag stays within them on every move (a pan stops at an edge, a
 * zoom out goes no further, a pinch at an edge zooms about it), so nothing snaps back when it ends. The fixtures
 * (`demo/src/interact-fixtures.ts`) show x 3–6 of data from 1 to 10, bounded at 1 and 10.
 */
import { test, expect, type Page } from '@playwright/test'

type Range = [number, number]
const bg = (id: string) => `[data-plot="${id}"][data-backend="svg"] .pltly-plot-bg`
const r6 = (v: number) => Math.round(v * 1e6) / 1e6

async function open(page: Page, id: string) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
  await page.locator(bg(id)).first().waitFor()
}
/** The plot area's page box */
const area = async (page: Page, id: string) => (await page.locator(bg(id)).first().boundingBox())!
/** x's range as drawn (6 decimals) */
const xRange = (page: Page, id: string) => page.evaluate(id => window.interactState(id, 'svg').x.range, id).then(([a, b]) => [r6(a), r6(b)] as Range)
/** Two animation frames: a move's preview has drawn */
const frames = (page: Page) => page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
/** Whether every range is within 1–10 */
const within = (ranges: Range[]) => ranges.every(([a, b]) => a >= 1 && b <= 10)

test.describe('the mouse', () => {
  const id = 'pan-bounds'
  const relayouts = (page: Page) => page.evaluate(k => (window.relayoutLogs[k] ?? []) as Record<string, number>[], `${id}:svg`)
    .then(l => l.map(u => [r6(u['xaxis.range[0]']), r6(u['xaxis.range[1]'])]))

  /** A drag of `dx` px from the plot area's center, in 10 moves; x's range after each, and the drag's end's */
  async function drag(page: Page, dx: number) {
    const box = await area(page, id)
    const [x, y] = [Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2)]
    await page.mouse.move(x, y)
    await page.mouse.down()
    const seen: Range[] = []
    for (let i = 1; i <= 10; i++) {
      await page.mouse.move(x + Math.round(dx * i / 10), y)
      await frames(page)
      seen.push(await xRange(page, id))
    }
    await page.mouse.up()
    return seen
  }

  test('a pan stops at each edge as it drags, and ends there', async ({ page }) => {
    await open(page, id)
    expect(await xRange(page, id)).toEqual([3, 6])
    const { width } = await area(page, id)
    // right, by twice the plot's width: lower values, to 1
    const right = await drag(page, 2 * width)
    expect([within(right), right.at(-1)]).toEqual([true, [1, 4]])
    await expect.poll(() => relayouts(page)).toEqual([[1, 4]])
    expect(await xRange(page, id)).toEqual([1, 4])
    // then left, as far: to 10
    const left = await drag(page, -2 * width)
    expect([within(left), left.at(-1)]).toEqual([true, [7, 10]])
    await expect.poll(() => relayouts(page)).toEqual([[1, 4], [7, 10]])
    expect(await xRange(page, id)).toEqual([7, 10])
  })

  test('the wheel zooms out to the bounds, no further', async ({ page }) => {
    await open(page, id)
    const box = await area(page, id)
    await page.mouse.move(Math.round(box.x + box.width * 0.2), Math.round(box.y + box.height / 2))
    // (each turn zooms out by e^0.1: 20 of them, ×7.4, would show 3 / 0.135 = 22 values)
    const seen: Range[] = []
    for (let i = 0; i < 20; i++) {
      await page.mouse.wheel(0, 20)
      await frames(page)
      seen.push(await xRange(page, id))
    }
    expect([within(seen), seen.at(-1)]).toEqual([true, [1, 10]])
    // (each turn, read a frame apart, is kept on its own: `onRelayout` gets each)
    await expect.poll(() => relayouts(page).then(l => [within(l as Range[]), l.at(-1)])).toEqual([true, [1, 10]])
  })
})

test.describe("two fingers (`touch: 'scrub'`)", () => {
  test.use({ hasTouch: true })
  const id = 'touch-scrub-bounds'
  const asked = (page: Page) => page.evaluate(k => window.xRangeLogs[k] ?? [], `${id}:svg`)
    .then(l => l.map(r => r && (r as number[]).map(r6)))

  type Pt = { x: number, y: number }
  /** Two fingers from `a` to `b` (fractions of the plot area's width, at its middle), in 8 moves; x's range after
   *  each */
  async function gesture(page: Page, a: [number, number], b: [number, number]) {
    const box = await area(page, id)
    const y = Math.round(box.y + box.height / 2)
    const at = ([f0, f1]: [number, number]): Pt[] => [f0, f1].map(f => ({ x: Math.round(box.x + box.width * f), y }))
    const cdp = await page.context().newCDPSession(page)
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Pt[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    await send('touchStart', at(a))
    await frames(page)
    const seen: Range[] = []
    for (let i = 1; i <= 8; i++) {
      await send('touchMove', at([a[0] + (b[0] - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8]))
      await frames(page)
      seen.push(await xRange(page, id))
    }
    await send('touchEnd', [])
    // the fingers' spacing, start and end (whole px); the zoom counts from where it's changed by 8% (`PINCH_DEADZONE`)
    const [s0, s1] = [at(a), at(b)].map(([p, q]) => q.x - p.x)
    return { seen, zoom: Math.abs(s1 - s0) < 0.08 * s0 ? 1 : s0 * (1 + Math.sign(s1 - s0) * 0.08) / s1 }
  }

  test('a pan stops at the edge as it moves; then a pinch out there zooms about the edge, and one past the bounds stops at them', async ({ page }) => {
    await open(page, id)
    expect(await xRange(page, id)).toEqual([3, 6])
    // both fingers right, by 0.7 widths (2.1 values): x pans to 1, and stops
    const pan = await gesture(page, [0.05, 0.25], [0.75, 0.95])
    expect([within(pan.seen), pan.seen.at(-1)]).toEqual([true, [1, 4]])
    await expect.poll(() => asked(page)).toEqual([[1, 4]])
    // closer, about a point near the left edge: twice the span, 1 kept in place
    const pinch = await gesture(page, [0.2, 0.6], [0.3, 0.5])
    expect([within(pinch.seen), pinch.seen.at(-1)]).toEqual([true, [1, r6(1 + 3 * pinch.zoom)]])
    await expect.poll(() => asked(page).then(l => l.length)).toEqual(2)
    // closer still, by 6: no wider than 1–10
    const out = await gesture(page, [0.2, 0.8], [0.45, 0.55])
    expect([within(out.seen), out.seen.at(-1)]).toEqual([true, [1, 10]])
    await expect.poll(() => asked(page).then(l => l.at(-1))).toEqual([1, 10])
  })
})
