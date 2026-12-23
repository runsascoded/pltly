/**
 * Touch on the SVG backend: a swipe over a zoomable plot scrolls the page, and nothing zooms, unless the app opts in
 * to touch drags (`config.touchDrag`). The mouse still box-zooms (`svg-interaction-parity.spec.ts`). Chromium's touch
 * emulation reports `(hover: none)`, so `<Plot>`'s mobile layout turns dragging off (`dragmode: false`, fixed axes):
 * `svg-interact.html`'s `zoom-touch` turns it back on, as an app's own `dragmode` would (or a touchscreen laptop,
 * which reports `(hover: hover)`).
 */
import { test, expect, type Page } from '@playwright/test'

test.use({ hasTouch: true })

const bg = (id: string) => `[data-plot="${id}"][data-backend="svg"] .pltly-plot-bg`

async function open(page: Page, id: string) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
  await page.locator(bg(id)).first().waitFor()
  await page.addStyleTag({ content: 'body { height: 3000px }' })
}

/** A one-finger swipe up by `dy` px from the plot area's center, in 8 moves. */
async function swipeUp(page: Page, id: string, dy: number) {
  const box = (await page.locator(bg(id)).first().boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  const cdp = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', d: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: y - d }] })
  await touch('touchStart', 0)
  for (let i = 1; i <= 8; i++) await touch('touchMove', dy * i / 8)
  await touch('touchEnd', dy)
  await page.waitForTimeout(400)
}

/** Whether the page scrolled, the container's `touch-action`, and each `onRelayout` update's keys. */
const state = (page: Page, id: string) => page.evaluate(([sel, key]) => ({
  scrolled: window.scrollY > 0,
  touchAction: getComputedStyle(document.querySelector(sel)!.closest('svg')!.parentElement!).touchAction,
  relayouts: (window.relayoutLogs[key] ?? []).map(u => Object.keys(u)),
}), [bg(id), `${id}:svg`] as const)

test('a swipe over a zoomable plot scrolls the page; nothing zooms', async ({ page }) => {
  await open(page, 'zoom-touch')
  await swipeUp(page, 'zoom-touch', 120)
  expect(await state(page, 'zoom-touch')).toEqual({ scrolled: true, touchAction: 'auto', relayouts: [] })
})

test('`config.touchDrag`: the swipe zooms y, and the page stays', async ({ page }) => {
  await open(page, 'zoom-touch-drag')
  await swipeUp(page, 'zoom-touch-drag', 120)
  expect(await state(page, 'zoom-touch-drag')).toEqual({ scrolled: false, touchAction: 'none', relayouts: [['yaxis.range[0]', 'yaxis.range[1]']] })
})
