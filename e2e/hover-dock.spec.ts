/**
 * `hover: 'dock'` (`specs/hover-defaults-and-dock.md`), on both backends: the numbers at the hovered x in a panel
 * under the chart (in the legend's order, a stack top-first), at a fixed height, in place of the box. A click pins an
 * x (with a × to unpin), which stays while the pointer moves elsewhere; a click on it again, its ×, Escape, or a click
 * outside unpins; clicks in the dock don't. On a phone, hover is ignored, a tap pins, and (SVG, `touch: 'scrub'`) a
 * scrub moves the pin. `hover: 'auto'`: the box with a mouse, the dock on a phone. `onPinnedXChange` follows the pin,
 * and with `pinnedX` the app keeps it.
 */
import { test, expect, type Page } from '@playwright/test'

type Backend = 'plotly' | 'svg'
const AREA = { plotly: '.nsewdrag', svg: '.pltly-plot-bg' }
/** Either backend's own hover labels */
const BOX = { plotly: '.hoverlayer .hovertext', svg: '.pltly-hover-label, .pltly-hover-unified' }
const root = (id: string, backend: Backend) => `[data-plot="${id}"][data-backend="${backend}"]`

async function open(page: Page, id: string, backend: Backend) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=${backend}`)
  await page.locator(`${root(id, backend)} ${AREA[backend]}`).first().waitFor()
}

/** The dock: its head, its rows ("name: value"), its resting text, whether it's pinned (and shows its ×) */
const dock = (page: Page) => page.evaluate(() => {
  const el = document.querySelector('.pltly-dock')
  if (!el) return null
  return {
    head: el.querySelector('.pltly-dock-head')?.textContent ?? null,
    rows: [...el.querySelectorAll('.pltly-dock-row')].map(r => [...r.children].slice(1).map(c => c.textContent).join(': ')),
    rest: el.querySelector('.pltly-dock-rest')?.textContent ?? null,
    pinned: el.hasAttribute('data-pinned') && !!el.querySelector('.pltly-dock-unpin'),
  }
})
const height = (page: Page) => page.locator('.pltly-dock').evaluate(el => el.getBoundingClientRect().height)

/** Hover a point, then click it: as a pointer does, past plotly's 50ms hover throttle (a click takes the last hover's
 *  points) and the dock's 300ms repeat window */
async function click(page: Page, p: { x: number, y: number }) {
  await page.mouse.move(p.x, p.y)
  await page.waitForTimeout(350)
  await page.mouse.down()
  await page.mouse.up()
}

/** The plot area's point at fraction `fx` across, halfway down */
async function at(page: Page, id: string, backend: Backend, fx: number) {
  const box = (await page.locator(`${root(id, backend)} ${AREA[backend]}`).first().boundingBox())!
  return { x: Math.round(box.x + box.width * fx), y: Math.round(box.y + box.height * 0.5) }
}

/** The plot area's point at fractions `fx` across and `fy` down */
async function atXY(page: Page, id: string, backend: Backend, fx: number, fy: number) {
  const box = (await page.locator(`${root(id, backend)} ${AREA[backend]}`).first().boundingBox())!
  return { x: Math.round(box.x + box.width * fx), y: Math.round(box.y + box.height * fy) }
}

/** `hover: 'float'`'s panel: the dock's readout, the side it's on, and its gap (px, past its margin) from the chart's
 *  edge on that side, or (`screen`) the screen's top */
const float = (page: Page, edge: 'chart' | 'screen' = 'chart') => page.evaluate(edge => {
  const el = document.querySelector('.pltly-float .pltly-dock')
  if (!el) return null
  const side = el.closest('.pltly-float')!.getAttribute('data-side')
  const chart = el.closest('.pltly-float-wrap')!.getBoundingClientRect()
  const r = el.getBoundingClientRect()
  const margin = parseFloat(getComputedStyle(el).marginTop)
  // (`|| 0`: not -0)
  const px = (v: number) => Math.round(v) || 0
  return {
    side,
    gap: px(edge === 'screen' ? r.top - margin : side === 'top' ? r.top - margin - chart.top : chart.bottom - r.bottom - margin),
    head: el.querySelector('.pltly-dock-head')?.textContent ?? null,
    rows: [...el.querySelectorAll('.pltly-dock-row')].map(r => [...r.children].slice(1).map(c => c.textContent).join(': ')),
    pinned: el.hasAttribute('data-pinned') && !!el.querySelector('.pltly-dock-unpin'),
  }
}, edge)

// demo/src/interact-fixtures.ts' SEVERITY (as in `datatable.spec.ts`), 2010–2025 across the plot area
const YEARS = Array.from({ length: 16 }, (_, i) => 2010 + i)
const dip = (year: number) => year === 2020 ? 0.8 : 1
const FATAL = YEARS.map((y, i) => Math.round((550 + (i * 37) % 120) * dip(y)))
const INJURY = YEARS.map((y, i) => Math.round((62_000 + (i * 7919) % 23_000) * dip(y)))
const OTHER = YEARS.map((y, i) => Math.round((205_000 + (i * 104_729) % 35_000) * dip(y)))
const n = (v: number) => v.toLocaleString('en-US')
/** The year at `fx` across, and the dock's rows for it: the legend's order (the rate line, then the stack top-first) */
const year = (fx: number) => {
  const i = Math.floor(fx * 16)
  const total = FATAL[i] + INJURY[i] + OTHER[i]
  return {
    head: String(YEARS[i]),
    rows: [`Fatal rate (%): ${(FATAL[i] / total * 100).toFixed(3)}`, `Other: ${n(OTHER[i])}`, `Injury: ${n(INJURY[i])}`, `Fatal: ${n(FATAL[i])}`, `Total: ${n(total)}`],
  }
}
const HINT = { head: null, rows: [], rest: 'Hover over the chart for its numbers; click to pin them', pinned: false }
/** `onPinnedXChange`'s x's, so far */
const pinXs = (page: Page, id: string, backend: Backend) => page.evaluate(key => window.pinXLogs[key] ?? [], `${id}:${backend}`)

for (const backend of ['svg', 'plotly'] as const) {
  test.describe(backend, () => {
    test('hover shows the numbers under the chart, no box; leaving, the hint; the height stays', async ({ page }) => {
      await open(page, 'dock', backend)
      // (the readout loads with `import()`)
      await expect.poll(() => dock(page)).toEqual(HINT)
      const rest = await height(page)
      const p = await at(page, 'dock', backend, 0.28)
      await page.mouse.move(p.x, p.y)
      await expect.poll(() => dock(page)).toEqual({ ...year(0.28), rest: null, pinned: false })
      expect([await page.locator(`${root('dock', backend)} ${BOX[backend]}`).count(), await height(page)]).toEqual([0, rest])
      const q = await at(page, 'dock', backend, 0.78)
      await page.mouse.move(q.x, q.y)
      await expect.poll(() => dock(page)).toEqual({ ...year(0.78), rest: null, pinned: false })
      await page.mouse.move(1, 1)
      await expect.poll(() => dock(page)).toEqual(HINT)
    })

    test('a click pins: hovering elsewhere keeps it; Escape, a click outside, its ×, or a click on it again unpins', async ({ page }) => {
      await open(page, 'dock', backend)
      const [p, q] = [await at(page, 'dock', backend, 0.28), await at(page, 'dock', backend, 0.78)]
      const pinnedAt = { ...year(0.28), rest: null, pinned: true }
      const pin = async () => {
        await click(page, p)
        await expect.poll(() => dock(page)).toEqual(pinnedAt)
      }
      await pin()
      await page.mouse.move(q.x, q.y)
      await page.waitForTimeout(200)
      expect(await dock(page)).toEqual(pinnedAt)

      // clicks in the dock keep it
      await page.locator('.pltly-dock-row').first().click()
      expect(await dock(page)).toEqual(pinnedAt)
      await page.keyboard.press('Escape')
      await expect.poll(() => dock(page)).toEqual(HINT)

      await pin()
      await page.mouse.click(5, 5)
      await expect.poll(() => dock(page)).toEqual(HINT)

      await pin()
      await page.locator('.pltly-dock-unpin').click()
      await expect.poll(() => dock(page)).toEqual(HINT)

      // a click on another x moves the pin; on the pinned x, unpins (the hover then shows it: on plotly, once the pointer
      // moves, as plotly clears its hover on a click)
      await pin()
      await click(page, q)
      await expect.poll(() => dock(page)).toEqual({ ...year(0.78), rest: null, pinned: true })
      await click(page, q)
      await page.mouse.move(q.x + 2, q.y)
      await expect.poll(() => dock(page)).toEqual({ ...year(0.78), rest: null, pinned: false })
    })

    test('`onPinnedXChange` follows the pin: a click, a click on another x, Escape', async ({ page }) => {
      await open(page, 'dock', backend)
      const [p, q] = [await at(page, 'dock', backend, 0.28), await at(page, 'dock', backend, 0.78)]
      await click(page, p)
      await expect.poll(() => dock(page)).toEqual({ ...year(0.28), rest: null, pinned: true })
      await click(page, q)
      await expect.poll(() => dock(page)).toEqual({ ...year(0.78), rest: null, pinned: true })
      await page.keyboard.press('Escape')
      await expect.poll(() => dock(page)).toEqual(HINT)
      expect(await pinXs(page, 'dock', backend)).toEqual([2014, 2022, null])
    })

    test("`pinnedX`: the app keeps the pin (this one pins even years only), and sets it; the dock shows the app's", async ({ page }) => {
      const id = 'dock-pinned'
      await open(page, id, backend)
      // (2015, asked for; 2014, pinned)
      await click(page, await at(page, id, backend, 0.34))
      await expect.poll(() => dock(page)).toEqual({ ...year(4 / 16), rest: null, pinned: true })
      // the app's own pin: no ask
      await page.locator(`${root(id, backend)} ~ .pin-x`).click()
      await expect.poll(() => dock(page)).toEqual({ ...year(10 / 16), rest: null, pinned: true })
      await page.locator('.pltly-dock-unpin').click()
      await page.mouse.move(1, 1)
      await expect.poll(() => dock(page)).toEqual(HINT)
      expect(await pinXs(page, id, backend)).toEqual([2015, null])
    })

    test("`hover: 'float'`: hovered, the numbers in a panel over the chart, on the half away from the pointer; nothing at rest, no box", async ({ page }) => {
      const id = 'dock-float'
      await open(page, id, backend)
      expect(await float(page)).toBeNull()
      const lower = await atXY(page, id, backend, 0.28, 0.8)
      await page.mouse.move(lower.x, lower.y)
      await expect.poll(() => float(page)).toEqual({ side: 'top', gap: 0, ...year(0.28), pinned: false })
      // (toward the panel: the pointer passes through it, and it goes to the other side)
      const upper = await atXY(page, id, backend, 0.78, 0.1)
      await page.mouse.move(upper.x, upper.y)
      await expect.poll(() => float(page)).toEqual({ side: 'bottom', gap: 0, ...year(0.78), pinned: false })
      expect(await page.locator(`${root(id, backend)} ${BOX[backend]}`).count()).toEqual(0)
      await page.mouse.move(1, 1)
      await expect.poll(() => float(page)).toBeNull()
    })

    test("the app's `onHover` and `onClick` fire alongside the dock's", async ({ page }) => {
      await open(page, 'dock', backend)
      const p = await at(page, 'dock', backend, 0.28)
      await click(page, p)
      await expect.poll(() => dock(page)).toEqual({ ...year(0.28), rest: null, pinned: true })
      const key = `dock:${backend}`
      const seen = await page.evaluate(key => ({ hovers: window.touchHoverLogs[key] ?? [], clicks: (window.clickLogs[key] ?? []).map(([x]) => x) }), key)
      const y = YEARS[Math.floor(0.28 * 16)]
      expect(seen).toEqual({ hovers: [y], clicks: [y] })
    })

    test("`hover: 'float'`: a click pins, the panel still away from the pointer; its × unpins", async ({ page }) => {
      const id = 'dock-float'
      await open(page, id, backend)
      await click(page, await atXY(page, id, backend, 0.28, 0.8))
      await expect.poll(() => float(page)).toEqual({ side: 'top', gap: 0, ...year(0.28), pinned: true })
      const upper = await atXY(page, id, backend, 0.78, 0.1)
      await page.mouse.move(upper.x, upper.y)
      await expect.poll(() => float(page)).toEqual({ side: 'bottom', gap: 0, ...year(0.28), pinned: true })
      await page.locator('.pltly-dock-unpin').click()
      await page.mouse.move(1, 1)
      await expect.poll(() => float(page)).toBeNull()
    })

    test("`hover: 'float'` on a chart taller than the screen: the panel at the screen's top, not the chart's (out of view)", async ({ page }) => {
      const id = 'dock-float'
      await open(page, id, backend)
      const chart = (await page.locator(`${root(id, backend)} .pltly-float-wrap`).boundingBox())!
      // (the screen a little over half the chart's height, scrolled to its lower part)
      await page.setViewportSize({ width: 1280, height: Math.round(chart.height * 0.6) })
      await page.evaluate(dy => window.scrollBy(0, dy), Math.round(chart.y + chart.height * 0.4))
      const lower = await atXY(page, id, backend, 0.28, 0.85)
      await page.mouse.move(lower.x, lower.y)
      await expect.poll(() => float(page, 'screen')).toEqual({ side: 'top', gap: 0, ...year(0.28), pinned: false })
    })

    test("`hover: 'auto'` with a mouse: the box, no dock", async ({ page }) => {
      await open(page, 'dock-auto', backend)
      const p = await at(page, 'dock-auto', backend, 0.28)
      await page.mouse.move(p.x, p.y)
      await expect.poll(() => page.locator(`${root('dock-auto', backend)} ${BOX[backend]}`).count()).toBeGreaterThan(0)
      expect(await dock(page)).toBeNull()
    })
  })
}

test.describe('phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 412, height: 839 } })

  for (const backend of ['svg', 'plotly'] as const) {
    test(`${backend}: \`hover: 'auto'\` docks; a tap pins, a tap outside unpins, as does one on the chart's y labels; one on the plot area moves the pin`, async ({ page }) => {
      await open(page, 'dock-auto', backend)
      const tapHint = { ...HINT, rest: 'Tap the chart for its numbers' }
      expect(await dock(page)).toEqual(tapHint)
      const [p, q] = [await at(page, 'dock-auto', backend, 0.28), await at(page, 'dock-auto', backend, 0.78)]
      await page.touchscreen.tap(p.x, p.y)
      await expect.poll(() => dock(page)).toEqual({ ...year(0.28), rest: null, pinned: true })
      expect(await page.locator(`${root('dock-auto', backend)} ${BOX[backend]}`).count()).toBe(0)
      await page.touchscreen.tap(200, 5)
      await expect.poll(() => dock(page)).toEqual(tapHint)

      // (the y labels: left of the plot area, halfway down)
      const area = (await page.locator(`${root('dock-auto', backend)} ${AREA[backend]}`).first().boundingBox())!
      await page.waitForTimeout(350)
      await page.touchscreen.tap(p.x, p.y)
      await expect.poll(() => dock(page)).toEqual({ ...year(0.28), rest: null, pinned: true })
      await page.waitForTimeout(350)
      await page.touchscreen.tap(q.x, q.y)
      await expect.poll(() => dock(page)).toEqual({ ...year(0.78), rest: null, pinned: true })
      await page.waitForTimeout(350)
      await page.touchscreen.tap(Math.round(area.x - 15), Math.round(area.y + area.height / 2))
      await expect.poll(() => dock(page)).toEqual(tapHint)
    })
  }

  test("svg, `touch: 'scrub'`: a finger dragged sideways moves the pin, which stays when it lifts", async ({ page }) => {
    await open(page, 'dock-scrub', 'svg')
    const [a, b] = [await at(page, 'dock-scrub', 'svg', 0.2), await at(page, 'dock-scrub', 'svg', 0.7)]
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: a.y }] })
    await touch('touchStart', a.x)
    for (let i = 1; i <= 8; i++) {
      await touch('touchMove', Math.round(a.x + (b.x - a.x) * i / 8))
      // (a frame per move, so none is coalesced away)
      await page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
    }
    await touch('touchEnd', b.x)
    await page.waitForTimeout(300)
    expect(await dock(page)).toEqual({ ...year(0.7), rest: null, pinned: true })
    // (each year it crossed, asked for once)
    expect(await pinXs(page, 'dock-scrub', 'svg')).toEqual([2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021])
  })
})
