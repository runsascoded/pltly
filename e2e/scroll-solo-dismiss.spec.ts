import { test, expect, type Page, type Locator } from '@playwright/test'

// Regression (specs/mobile-scroll-solo-dismiss.md): the outside-click dismiss
// effect treated the `touchend` at the end of a page scroll as an empty-space
// tap, un-soloing the pinned trace. Only a genuine tap (pointer moved less than
// the threshold between down and up) should dismiss.

test.use({ hasTouch: true })

const card = (page: Page, id: string): Locator => page.locator(`[data-plot="${id}"]`)
const legendItem = (root: Locator, name: string): Locator => root.locator('.legendtext', { hasText: new RegExp(`^${name}$`) })

async function opacity(loc: Locator): Promise<number> {
  const op = await loc.evaluate(el => (el as SVGElement).style.opacity || el.getAttribute('opacity') || '1')
  return parseFloat(op)
}

/** Dispatch a synthetic one-finger gesture on `document.body`, from `from` to `to`. */
async function touchGesture(page: Page, from: [number, number], to: [number, number]) {
  await page.evaluate(([[x0, y0], [x1, y1]]) => {
    const target = document.body
    const touch = (x: number, y: number) => new Touch({ identifier: 1, target, clientX: x, clientY: y })
    const start = touch(x0, y0)
    target.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [start], changedTouches: [start] }))
    const end = touch(x1, y1)
    target.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, touches: [end], changedTouches: [end] }))
    target.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [end] }))
  }, [from, to] as const)
}

/** Opacities of the three `default-fade` traces, in order A, B, C. */
async function opacities(root: Locator): Promise<number[]> {
  const traces = root.locator('.scatterlayer .trace')
  return Promise.all([0, 1, 2].map(i => opacity(traces.nth(i))))
}

const SOLO_B = [0.3, 1, 0.3]
const UNSOLOED = [1, 1, 1]

async function soloB(page: Page): Promise<Locator> {
  await page.goto('/')
  const root = card(page, 'default-fade')
  await root.locator('.scatterlayer .trace').first().waitFor()
  await legendItem(root, 'B').click({ force: true })
  await page.mouse.move(0, 0)
  await expect.poll(() => opacities(root)).toEqual(SOLO_B)
  return root
}

test('scroll (touch moved beyond threshold) keeps solo', async ({ page }) => {
  const root = await soloB(page)
  await touchGesture(page, [100, 100], [100, 120])
  // Give a (wrongly) triggered dismiss time to repaint before asserting.
  await page.waitForTimeout(200)
  expect(await opacities(root)).toEqual(SOLO_B)
})

test('tap (touch moved under threshold) dismisses solo', async ({ page }) => {
  const root = await soloB(page)
  await touchGesture(page, [100, 100], [102, 101])
  await expect.poll(() => opacities(root)).toEqual(UNSOLOED)
})

test('mouse click on empty space still dismisses solo', async ({ page }) => {
  const root = await soloB(page)
  await page.mouse.click(5, 5)
  await expect.poll(() => opacities(root)).toEqual(UNSOLOED)
})
