/**
 * A heatmap's cells on a phone (specs/heatmap-cell-focus.md), on the demo's `heatmap-cells` fixture: crashes' /days (a
 * day × year heatmap), `dragmode: 'zoom'`, y fixed, `touch: 'scrub'`, `doubleClick: 'reset'`.
 */
import { test, expect, devices, type Page } from '@playwright/test'

const id = 'heatmap-cells'
const root = `[data-plot="${id}"][data-backend="svg"]`

async function open(page: Page) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
  await page.locator(`${root} .pltly-plot-bg`).waitFor()
  await page.locator(root).scrollIntoViewIfNeeded()
}

/** The axes' tick labels */
const ticks = (page: Page) => page.locator(root).evaluate(r => ['x', 'y'].map(a => [...r.querySelectorAll(`.pltly-${a}axis text`)].map(t => t.textContent)))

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
})
