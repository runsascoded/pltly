import { test, expect, type Page, type Locator } from '@playwright/test'

// Regression (reported from `hccs/path` RidesPlot on mobile): after a
// tap-drag/scroll across the plot, the hover box + spikeline were left
// dangling. `usePlotlyHoverDismiss` clears `.hoverlayer` on `touchend`, but
// bailed whenever the `touchend` landed on the plot's drag layer
// (`.nsewdrag`) — which is where a drag across the plot ends. A drag
// (pointer moved beyond the tap threshold) must clear the hover even there;
// a genuine tap on the plot keeps its tooltip.

test.use({ hasTouch: true })

const card = (page: Page, id: string): Locator => page.locator(`[data-plot="${id}"]`)

/** Number of hover-label / spikeline elements currently drawn. */
async function hoverParts(root: Locator): Promise<number> {
  return root.locator('.hoverlayer > *').count()
}

type Pt = [number, number]

/** Dispatch a synthetic one-finger gesture on the plot's drag layer through
 *  data-space points `path` (trace A of `default-fade` is y = x), then wait
 *  past plotly's throttled hover (`HOVERMINTIME`) so a late hover can't slip
 *  in after the assertion. Returns the hover-part count after settling. */
async function dragPlot(page: Page, path: Pt[]): Promise<number> {
  const root = card(page, 'default-fade')
  await root.locator('.nsewdrag').first().waitFor()
  await root.evaluate(async (el, path) => {
    const gd = el.querySelector('.js-plotly-plot') as any
    const drag = el.querySelector('.nsewdrag') as Element
    const box = drag.getBoundingClientRect()
    const { xaxis: xa, yaxis: ya } = gd._fullLayout
    const touch = ([x, y]: Pt) => new Touch({ identifier: 1, target: drag, clientX: box.left + xa.l2p(x), clientY: box.top + ya.l2p(y) })
    const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
    const fire = (type: string, t: Touch, active: boolean) =>
      drag.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: active ? [t] : [], changedTouches: [t] }))
    fire('touchstart', touch(path[0]), true)
    for (const p of path.slice(1)) { await wait(30); fire('touchmove', touch(p), true) }
    await wait(30)
    fire('touchend', touch(path[path.length - 1]), false)
  }, path)
  await page.waitForTimeout(400)
  return hoverParts(root)
}

test.beforeEach(async ({ page }) => { await page.goto('/') })

test('drag across the plot leaves no hover behind', async ({ page }) => {
  expect(await dragPlot(page, [[4, 4], [5, 5], [6, 6], [7, 7]])).toBe(0)
})

test('tap on a point shows (and keeps) its hover', async ({ page }) => {
  expect(await dragPlot(page, [[5, 5]])).toBeGreaterThan(0)
})

test('tap off the plot clears the hover', async ({ page }) => {
  expect(await dragPlot(page, [[5, 5]])).toBeGreaterThan(0)
  await page.locator('h1').evaluate(el => {
    const t = new Touch({ identifier: 1, target: el, clientX: 5, clientY: 5 })
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [t], changedTouches: [t] }))
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [t] }))
  })
  await expect.poll(() => hoverParts(card(page, 'default-fade'))).toBe(0)
})
