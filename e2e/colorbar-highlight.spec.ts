/**
 * `colorbar.highlight` (specs/colorbar-highlight.md), on the demo's `colorbar-highlight` fixture: a 12 × 5 heatmap of
 * z = 0–59 (a row at a time, from the bottom), `zmax` 50. Hovering its colorbar (or dragging along it, or its arrow
 * keys) at a value keeps the cells it picks and fades the rest: read back from the live canvas's pixels.
 */
import { test, expect, type Page } from '@playwright/test'

const id = 'colorbar-highlight'
const root = `[data-plot="${id}"][data-backend="svg"]`
const key = `${id}:svg`

async function open(page: Page) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
  await page.locator(`${root} .pltly-colorbar`).waitFor()
}

/** Where value `z` is on the bar (page px) */
async function barAt(page: Page, z: number) {
  const fill = (await page.locator(`${root} .pltly-cbfill`).boundingBox())!
  return { x: fill.x + fill.width / 2, y: fill.y + fill.height * (1 - z / 50) }
}

const logs = (page: Page) => page.evaluate(k => window.colorbarLogs[k] ?? [], key)

/** The last event, parsed: its value and range (to the nearest half: a pointer lands within a pixel, 0.25, of where
 *  it's aimed), and count; `null`; `'none'` before any */
async function last(page: Page) {
  const l = await logs(page)
  if (!l.length) return 'none'
  const e = l[l.length - 1]
  if (e === null) return null
  const [, z, lo, hi, n] = /^0: ([\d.]+) \[([\d.]+), ([\d.]+)\] (\d+) cells$/.exec(e)!
  const half = (v: string) => Math.round(+v * 2) / 2
  return { z: half(z), range: [half(lo), half(hi)], cells: +n }
}

/** The z's of the cells drawn at full strength (by the live canvas's alpha at each cell's middle); `null` when the
 *  heatmap isn't highlighted (its plain canvas) */
const kept = (page: Page) => page.evaluate(root => {
  const r = document.querySelector(root)!
  const fo = r.querySelector('foreignObject.pltly-heatmap-live') as SVGForeignObjectElement | null
  if (!fo) return null
  const canvas = fo.querySelector('canvas')!
  const ctx = canvas.getContext('2d')!
  const plot = (r.querySelector('.pltly-plot-bg') as SVGGraphicsElement).getBBox()
  const fx = +fo.getAttribute('x')!, fy = +fo.getAttribute('y')!
  const sx = canvas.width / +fo.getAttribute('width')!, sy = canvas.height / +fo.getAttribute('height')!
  const out: number[] = []
  for (let row = 0; row < 5; row++) {
    for (let c = 0; c < 12; c++) {
      const x = plot.x + (c + 0.5) * plot.width / 12, y = plot.y + plot.height * (1 - (row + 0.5) / 5)
      const a = ctx.getImageData(Math.round((x - fx) * sx), Math.round((y - fy) * sy), 1, 1).data[3]
      if (a > 200) out.push(row * 12 + c)
      else if (a > 100) throw new Error(`cell ${row * 12 + c}: alpha ${a}`)
    }
  }
  return out
}, root)

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i)

/** The marker's label, and the bar's ARIA value */
const marker = (page: Page) => page.evaluate(root => {
  const r = document.querySelector(root)!
  const bar = r.querySelector('.pltly-colorbar')!
  return {
    label: r.querySelector('.pltly-colorbar-label')?.textContent ?? null,
    valuetext: bar.getAttribute('aria-valuetext'),
  }
}, root)

const next = (page: Page) => page.locator('.panel').filter({ has: page.locator(root) }).locator('button.next').click()

test("hovering the bar at 25: the cells within 5% of the range of it (22.5–27.5) stay, the rest fade; leaving clears it", async ({ page }) => {
  await open(page)
  const at = await barAt(page, 25)
  await page.mouse.move(at.x, at.y)
  await expect.poll(() => last(page)).toEqual({ z: 25, range: [22.5, 27.5], cells: 5 })
  expect(await kept(page)).toEqual([23, 24, 25, 26, 27])
  expect(await marker(page)).toEqual({ label: '25', valuetext: '25' })
  // (the bar: faded, but for the range; a line at the value)
  expect(await page.locator(`${root} .pltly-cbfill`).getAttribute('opacity')).toEqual('0.3')
  expect(await page.locator(`${root} .pltly-cbfill-range`).count()).toEqual(1)
  // (a click doesn't focus it: focus is the keyboard's, with its ring)
  await page.mouse.down()
  await page.mouse.up()
  expect([await page.evaluate(() => document.activeElement?.getAttribute('role') ?? null), await page.locator(`${root} .pltly-colorbar-focus`).count()]).toEqual([null, 0])
  await page.mouse.move(5, 5)
  await expect.poll(() => last(page)).toEqual(null)
  expect([await kept(page), await page.locator(`${root} foreignObject.pltly-heatmap-canvas`).count(), await page.locator(`${root} .pltly-colorbar-mark`).count()]).toEqual([null, 1, 0])
})

test("past `zmax`, cells match as `zmax`: at the top (47.5–50), 48–50 and the 9 past it", async ({ page }) => {
  await open(page)
  const at = await barAt(page, 50)
  await page.mouse.move(at.x, at.y)
  await expect.poll(() => last(page)).toEqual({ z: 50, range: [47.5, 50], cells: 12 })
  expect(await kept(page)).toEqual(range(48, 59))
})

test("`'above'` keeps the cells at or above the value, `'below'` at or below; off (`false`), the bar does nothing", async ({ page }) => {
  await open(page)
  await next(page)
  let at = await barAt(page, 44.5)
  await page.mouse.move(at.x, at.y)
  await expect.poll(() => last(page)).toEqual({ z: 44.5, range: [44.5, 50], cells: 15 })
  expect(await kept(page)).toEqual(range(45, 59))
  await page.mouse.move(5, 5)
  await next(page)
  at = await barAt(page, 5.5)
  await page.mouse.move(at.x, at.y)
  await expect.poll(() => last(page)).toEqual({ z: 5.5, range: [0, 5.5], cells: 6 })
  expect(await kept(page)).toEqual(range(0, 5))
  await page.mouse.move(5, 5)
  await next(page)
  const n = (await logs(page)).length
  at = await barAt(page, 25)
  await page.mouse.move(at.x, at.y)
  await page.waitForTimeout(150)
  expect([(await logs(page)).length - n, await kept(page), await page.locator(`${root} .pltly-colorbar`).getAttribute('tabindex')]).toEqual([0, null, null])
})

test('the keyboard: the bar is a slider; focus picks the middle, arrows step 5% (Shift 1%), Home / End go to the ends, Escape ends it', async ({ page }) => {
  await open(page)
  let role = null
  for (let i = 0; i < 20 && role !== 'slider'; i++) {
    await page.keyboard.press('Tab')
    role = await page.evaluate(() => document.activeElement?.getAttribute('role') ?? null)
  }
  expect(await page.evaluate(() => {
    const e = document.activeElement!
    return ['aria-label', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow'].map(a => e.getAttribute(a))
  })).toEqual(['Count', '0', '50', '25'])
  await expect.poll(() => last(page)).toEqual({ z: 25, range: [22.5, 27.5], cells: 5 })
  expect(await page.locator(`${root} .pltly-colorbar-focus`).count()).toEqual(1)
  const steps: unknown[] = []
  for (const k of ['ArrowUp', 'Shift+ArrowUp', 'ArrowDown', 'ArrowDown', 'Home', 'End']) {
    await page.keyboard.press(k)
    steps.push((await last(page) as { z: number }).z)
  }
  expect(steps).toEqual([27.5, 28, 25.5, 23, 0, 50])
  await page.keyboard.press('Escape')
  await expect.poll(() => last(page)).toEqual(null)
  expect(await kept(page)).toEqual(null)
  // (an arrow picks it up again, from where it was)
  await page.keyboard.press('ArrowDown')
  await expect.poll(() => last(page)).toEqual({ z: 47.5, range: [45, 50], cells: 15 })
})

test('`colorbarLabel`: the marker and the ARIA value in the app\'s words', async ({ page }) => {
  await open(page)
  for (let i = 0; i < 4; i++) await next(page)
  const at = await barAt(page, 30)
  await page.mouse.move(at.x, at.y)
  await expect.poll(() => marker(page)).toEqual({ label: '30 crashes', valuetext: '30 crashes' })
})

test.describe('touch', () => {
  test.use({ hasTouch: true })

  test('a drag along the bar moves the value (the page stays put); lifting the finger ends it', async ({ page }) => {
    await open(page)
    const cdp = await page.context().newCDPSession(page)
    const [a, b] = [await barAt(page, 10), await barAt(page, 40)]
    const scroll = () => page.evaluate(() => window.scrollY)
    const y0 = await scroll()
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y }] })
    for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x, y: a.y + (b.y - a.y) * i / 6 }] })
    await expect.poll(() => last(page)).toEqual({ z: 40, range: [37.5, 42.5], cells: 5 })
    expect([await kept(page), await scroll()]).toEqual([[38, 39, 40, 41, 42], y0])
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect.poll(() => last(page)).toEqual(null)
    // (it passed through the values between, from its first move along the bar)
    const logged = (await logs(page)).filter(e => e !== null).map(e => +/^0: ([\d.]+)/.exec(e!)![1])
    // (a 10 first: the finger's start, from the hold (`COLORBAR_HOLD_MS`), when the first move came later than that,
    // as it can under load)
    const zs = logged[0] === 10 ? logged.slice(1) : logged
    expect([zs[0], zs.every((z, i) => i === 0 || z > zs[i - 1]), zs.length]).toEqual([15, true, 6])
  })
})
