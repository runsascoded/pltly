/**
 * Touch on the SVG backend: a swipe over a zoomable plot scrolls the page, and nothing zooms, unless the app opts in
 * to touch drags (`config.touchDrag`, i.e. `touch: 'drag'`) or to scrub and pinch (`touch: 'scrub'`). The mouse still
 * box-zooms (`svg-interaction-parity.spec.ts`). Chromium's touch emulation reports `(hover: none)`, so `<Plot>`'s
 * mobile layout turns dragging off (`dragmode: false`, fixed axes): `svg-interact.html`'s `zoom-touch` turns it back
 * on, as an app's own `dragmode` would (or a touchscreen laptop, which reports `(hover: hover)`). With touch opted
 * into, the mobile layout steps aside.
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

type TouchPoint = { x: number, y: number }
/** CDP touch input (real touch events, so the browser applies `touch-action`): each call is the fingers now down. */
async function fingers(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  return {
    down: (pts: TouchPoint[]) => cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts }),
    move: (pts: TouchPoint[]) => cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts }),
    up: () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
  }
}
/** Two animation frames: Chrome hands touchmoves to the page once a frame, so moves sent within one are coalesced. */
const frames = (page: Page) => page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
/** From `a` to `b` in `n` moves (whole px). */
const path = (a: TouchPoint[], b: TouchPoint[], n = 8) => Array.from({ length: n }, (_, i) =>
  a.map((p, j) => ({ x: Math.round(p.x + (b[j].x - p.x) * (i + 1) / n), y: Math.round(p.y + (b[j].y - p.y) * (i + 1) / n) })))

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

test.describe("`touch: 'scrub'` (awair)", () => {
  const id = 'touch-scrub'
  /** The plot area, and a point at fractions of it (x from the left, y from the top; whole px). */
  const area = async (page: Page) => {
    const box = (await page.locator(bg(id)).first().boundingBox())!
    return { box, at: (fx: number, fy = 0.5) => ({ x: Math.round(box.x + box.width * fx), y: Math.round(box.y + box.height * fy) }) }
  }
  /** What the app saw: `onHover` x's, `onXRangeChange` ranges, `onRelayout` updates; the hover box's title; the
   *  container's `touch-action`; whether the page scrolled. */
  const seen = (page: Page) => page.evaluate(([sel, key]) => ({
    hovers: window.touchHoverLogs[key] ?? [],
    xRanges: window.xRangeLogs[key] ?? [],
    relayouts: window.relayoutLogs[key] ?? [],
    hoverTitle: document.querySelector(`${sel.replace(' .pltly-plot-bg', '')} .pltly-hover-unified .title`)?.textContent ?? null,
    touchAction: getComputedStyle(document.querySelector(sel)!.closest('svg')!.parentElement!).touchAction,
    scrolled: window.scrollY > 0,
  }), [bg(id), `${id}:svg`] as const)
  const NOTHING = { hovers: [], xRanges: [], relayouts: [], hoverTitle: null, touchAction: 'pan-y', scrolled: false }

  test('one finger sideways moves the hover (`onHover`), which stays after it lifts; nothing pans, the page stays', async ({ page }) => {
    await open(page, id)
    const { at } = await area(page)
    const f = await fingers(page)
    // x from 2 + 6 × 0.2 = 3.2 to 6.8: the hovered x goes 4, 5, 6, 7 (on its moves: 3.65, 4.1, 4.55, 5, …)
    await f.down([at(0.2)])
    // (each move in a frame of its own, so none is coalesced away)
    for (const pts of path([at(0.2)], [at(0.8)])) { await f.move(pts); await frames(page) }
    await f.up()
    await page.waitForTimeout(400)
    expect(await seen(page)).toEqual({ ...NOTHING, hovers: [4, 5, 6, 7], hoverTitle: '7' })
  })

  test('a vertical swipe scrolls the page: no hover, nothing pans', async ({ page }) => {
    await open(page, id)
    await swipeUp(page, id, 120)
    expect(await seen(page)).toEqual({ ...NOTHING, scrolled: true })
  })

  /** The x range after two fingers go from `a` to `b` (px): the x under their midpoint stays under it, and, once
   *  their distance apart has changed by 8% (`PINCH_DEADZONE`), the span scales by their spacing then over their
   *  ending spacing (fingers level, so the spacing is the distance). `[2, 8]` is the fixture's initial range. */
  const pinched = (box: { x: number, width: number }, a: TouchPoint[], b: TouchPoint[]): [number, number] => {
    const v = 2 + 6 * ((a[0].x + a[1].x) / 2 - box.x) / box.width
    const [d0, d1] = [a, b].map(([p, q]) => Math.hypot(q.x - p.x, q.y - p.y))
    const span = Math.abs(d1 - d0) < 0.08 * d0 ? 6 : 6 * d0 * (1 + Math.sign(d1 - d0) * 0.08) / Math.abs(b[1].x - b[0].x)
    const lo = v - span * ((b[0].x + b[1].x) / 2 - box.x) / box.width
    return [lo, lo + span]
  }
  const close = (a: number[], b: number[]) => a.map((v, i) => Math.abs(v - b[i]) < 1e-9)

  for (const [name, end] of [['spread apart: x zooms in about them', [0.3, 0.7]], ['moved together: x pans', [0.5, 0.7]]] as const) {
    test(`two fingers ${name}; y (fixed) stays, no hover (once the fingers lift, the app is asked)`, async ({ page }) => {
      await open(page, id)
      const { box, at } = await area(page)
      const f = await fingers(page)
      const a = [at(0.4), at(0.6)]
      const b = [at(end[0]), at(end[1])]
      await f.down(a)
      for (const pts of path(a, b)) await f.move(pts)
      expect(await seen(page).then(s => s.xRanges)).toEqual([])
      await f.up()
      await page.waitForTimeout(300)
      const { xRanges, relayouts, ...rest } = await seen(page)
      expect(rest).toEqual({ hovers: [], hoverTitle: null, touchAction: 'pan-y', scrolled: false })
      expect(relayouts.map(u => Object.keys(u))).toEqual([['xaxis.range[0]', 'xaxis.range[1]']])
      expect(xRanges.length).toBe(1)
      expect(close(xRanges[0] as number[], pinched(box, a, b))).toEqual([true, true])
    })
  }

  test('two fingers that start stacked (under 24px apart along x) pan; spread, they pinch from where they reached 24px', async ({ page }) => {
    await open(page, id)
    const { at } = await area(page)
    const f = await fingers(page)
    const m = at(0.5)
    // (20px apart, spreading about their midpoint)
    const a = [{ ...m, x: m.x - 10 }, { ...m, x: m.x + 10 }]
    const b = [at(0.2), at(0.8)]
    const moves = path(a, b)
    await f.down(a)
    for (const pts of moves) { await f.move(pts); await frames(page) }
    await f.up()
    await page.waitForTimeout(300)
    const { xRanges } = await seen(page)
    // (each finger's move comes on its own: the pinch starts at the first that puts them 24px apart, so where isn't
    // fixed; zoomed in about their midpoint, 5, at least as far as from 58px apart to 328)
    const [lo, hi] = xRanges[0] as number[]
    expect([xRanges.length, Math.round((lo + hi) / 2 * 100) / 100, hi - lo < 6 * 58 / 328 + 1e-9, hi - lo > 6 * 24 / 328]).toEqual([1, 5, true, true])
  })

  /** Two fingers from `a` to `b`, a move a frame; the ranges the app was asked for */
  const twoFingers = async (page: Page, a: TouchPoint[], moves: TouchPoint[][]) => {
    const f = await fingers(page)
    await f.down(a)
    for (const pts of moves) { await f.move(pts); await frames(page) }
    await f.up()
    await page.waitForTimeout(300)
    return seen(page).then(s => s.xRanges as number[][])
  }

  test('two fingers slid sideways pan; their spacing changing by under 8% doesn\'t zoom, nor does a finger moving before the other', async ({ page }) => {
    await open(page, id)
    const { box, at } = await area(page)
    const a = [at(0.3), at(0.5)]
    // (right by a fifth, the right finger 6% of their spacing further, in 4 moves: each finger's 27px, a quarter of
    // their spacing, comes on its own, but they're drawn once both have moved)
    const b = [at(0.5), { ...at(0.7), x: at(0.7).x + Math.round((a[1].x - a[0].x) * 0.06) }]
    const xRanges = await twoFingers(page, a, path(a, b, 4))
    expect([xRanges.length, xRanges[0][1] - xRanges[0][0], close(xRanges[0], pinched(box, a, b))]).toEqual([1, 6, [true, true]])
  })

  test('two fingers turned about each other as they slide pan (their distance apart is the same), though their spacing along x shrinks', async ({ page }) => {
    await open(page, id)
    const { box, at } = await area(page)
    // (60px either side of a point that moves right by a tenth, turned 40°, a move each 5°)
    const turned = (i: number) => {
      const c = at(0.5 + 0.1 * i / 8)
      const [dx, dy] = [60 * Math.cos(5 * i * Math.PI / 180), 60 * Math.sin(5 * i * Math.PI / 180)]
      return [{ x: Math.round(c.x - dx), y: Math.round(c.y - dy) }, { x: Math.round(c.x + dx), y: Math.round(c.y + dy) }]
    }
    const moves = Array.from({ length: 8 }, (_, i) => turned(i + 1))
    const xRanges = await twoFingers(page, turned(0), moves)
    expect([xRanges.length, xRanges[0][1] - xRanges[0][0], close(xRanges[0], pinched(box, turned(0), turned(8)))]).toEqual([1, 6, [true, true]])
  })

  test('no hover after two fingers, even when one lifts where the other landed (awair)', async ({ page }) => {
    await open(page, id)
    const { at } = await area(page)
    const f = await fingers(page)
    // (A ends at 0.5, where B landed: a gesture that had two fingers down is never a tap)
    const a = [at(0.3), at(0.5)]
    const b = [at(0.5), at(0.7)]
    await f.down(a)
    for (const pts of path(a, b)) await f.move(pts)
    await f.up()
    await page.waitForTimeout(300)
    const { xRanges, relayouts, ...rest } = await seen(page)
    expect({ ...rest, xRanges: xRanges.length, relayouts: relayouts.length }).toEqual({ ...NOTHING, xRanges: 1, relayouts: 1 })
  })

  test('a tap hovers there (no `onHover`), and stays through the mouse events Linux Chrome sends after it (awair)', async ({ page }) => {
    await open(page, id)
    const { at } = await area(page)
    const f = await fingers(page)
    const p = at(0.5)
    await f.down([p])
    await f.up()
    // Linux Chrome follows a tap with compatibility mouse events: `mousemove`, `mousedown`, `mouseup` and `click` at
    // the tap, then `mouseleave` up the tree, as if the mouse had left the page (macOS Chrome sends no `mouseleave`)
    await page.evaluate(([sel, x, y]) => {
      const el = document.querySelector(sel)!
      for (const type of ['mousemove', 'mousedown', 'mouseup', 'click']) el.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true }))
      for (let n: Element | null = el; n; n = n.parentElement) n.dispatchEvent(new MouseEvent('mouseleave', { clientX: x, clientY: y }))
    }, [bg(id), p.x, p.y] as const)
    await page.waitForTimeout(300)
    expect(await seen(page)).toEqual({ ...NOTHING, hoverTitle: '5' })
  })

  test('a double tap autoranges x (once: no second reset from the browser\'s `dblclick`); taps 500ms apart don\'t', async ({ page }) => {
    await open(page, id)
    const { at } = await area(page)
    const f = await fingers(page)
    const tap = async (p: TouchPoint) => { await f.down([p]); await f.up() }
    await tap(at(0.5))
    await page.waitForTimeout(500)
    await tap(at(0.5))
    await page.waitForTimeout(50)
    expect(await seen(page).then(s => s.relayouts)).toEqual([])
    await tap(at(0.51))
    await page.waitForTimeout(700)
    const { xRanges, relayouts } = await seen(page)
    expect({ xRanges, relayouts }).toEqual({ xRanges: [null], relayouts: [{ 'xaxis.autorange': true }] })
  })
})
