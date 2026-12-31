/**
 * `touch: 'scrub'` with a `loupe` (crashes' /days, on a Pixel 7): a finger held still on the cells for a long press
 * (350ms) shows the loupe, which follows it as it drags any way (the page staying put, even with `scrub: 'sideways'`),
 * and goes when it lifts, the hover staying and nothing pinned; one that moves first scrubs without it. `zoom: { x: 8,
 * y: 1.5 }` magnifies the days 8× across and the years 1.5× down, the cells painted on the loupe's canvas lined up
 * with the hovered cell's ring drawn over them. Over a heatmap with a `hovercross` (/days': the rest faded, the row and
 * column widened 8px), the loupe shows the cells as they are, not the cross.
 */
import { test, expect, devices, type Page } from '@playwright/test'

const id = 'heatmap-scrub-loupe'
const rootOf = (fx: string) => `[data-plot="${fx}"][data-backend="svg"]`
const root = rootOf(id)
const { defaultBrowserType: _, ...pixel7 } = devices['Pixel 7']
test.use(pixel7)

type Pt = { x: number, y: number }

async function open(page: Page, fx = id) {
  await page.goto(`/svg-interact.html?fixture=${fx}&backend=svg`)
  await page.locator(`${rootOf(fx)} .pltly-plot-bg`).first().waitFor()
  await page.addStyleTag({ content: 'body { height: 3000px }' })
  await page.locator(rootOf(fx)).scrollIntoViewIfNeeded()
}

/** A cell's center: days 0–365 across the heatmap, 2015–2024 up it */
async function cellAt(page: Page, fx = id) {
  const heat = (await page.locator(`${rootOf(fx)} .pltly-plot-bg[data-subplot="xy"]`).boundingBox())!
  return (day: number, year: number): Pt => ({ x: heat.x + (day + 0.5) / 366 * heat.width, y: heat.y + (2024.5 - year) / 10 * heat.height })
}

/** CDP touch input, each call the fingers down; `slide`: in `n` moves, two frames each */
async function fingers(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  const send = (type: string, pts: Pt[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) })) })
  const frames = () => page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  return {
    down: (p: Pt) => send('touchStart', [p]),
    move: async (p: Pt) => { await send('touchMove', [p]); await frames() },
    up: () => send('touchEnd', []),
    slide: async (a: Pt, b: Pt, n: number) => {
      for (let i = 1; i <= n; i++) {
        await send('touchMove', [{ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }])
        await frames()
      }
    },
  }
}

/** The loupe, if shown: its magnification (`[x, y]`), the point it's centered on (the `<svg>`'s px, whole), and the
 *  hovered cells' rings in it; the hover's rings outside it, the pinned cells, and the page's scroll */
const state = (page: Page) => page.locator(root).evaluate(r => {
  const lp = r.querySelector('.pltly-loupe')
  const outside = { rings: r.querySelectorAll('.pltly-hover > .pltly-heatmap-cell--hover').length, pinned: r.querySelectorAll('.pltly-heatmap-cell--pinned').length, scrollY: Math.round(window.scrollY) }
  if (!lp) return { loupe: null, ...outside }
  const m = /^scale\(([\d.]+)(?:,([\d.]+))?\) translate\((-?[\d.]+),(-?[\d.]+)\)$/.exec(lp.querySelector('use')!.parentElement!.getAttribute('transform')!)!
  return { loupe: { zoom: [+m[1], +(m[2] ?? m[1])], at: [Math.round(-m[3]), Math.round(-m[4])], rings: lp.querySelectorAll('.pltly-heatmap-cell--hover').length }, ...outside }
})
/** A page point in the `<svg>`'s px (whole) */
const local = (page: Page, p: Pt) => page.locator(`${root} svg.pltly-svg`).evaluate((svg, p) => {
  const r = svg.getBoundingClientRect()
  return [Math.round(p.x - r.left), Math.round(p.y - r.top)]
}, p)
/** The heatmap's hovers (`onHover`'s `[day, year]`) */
const hovers = (page: Page) => page.evaluate(key => window.touchHoverLogs[key] ?? [], `${id}:svg`)

test('a finger held still shows the loupe (days 8×, years 1.5×), which follows it down a column, the page staying put; it goes when the finger lifts, the hover staying, nothing pinned', async ({ page }) => {
  await open(page)
  const cell = await cellAt(page)
  const f = await fingers(page)
  const [a, b] = [cell(180, 2021), cell(180, 2018)]
  const scrollY = await page.evaluate(() => Math.round(window.scrollY))
  const shown = { loupe: { zoom: [8, 1.5], at: await local(page, a), rings: 1 }, rings: 1, pinned: 0, scrollY }
  await f.down(a)
  // (as soon as it shows, 350ms on: before the browser's own long press, at 500ms, would keep the page from scrolling)
  await expect.poll(() => state(page), { intervals: [25] }).toEqual(shown)
  // (down a column: with `scrub: 'sideways'`, a scroll, but for the long press)
  await f.slide(a, b, 6)
  expect(await state(page)).toEqual({ loupe: { zoom: [8, 1.5], at: await local(page, b), rings: 1 }, rings: 1, pinned: 0, scrollY })
  expect((await hovers(page)).at(-1)).toEqual([180, 2018])
  await f.up()
  await page.waitForTimeout(400)
  expect(await state(page)).toEqual({ loupe: null, rings: 1, pinned: 0, scrollY })
})

test('a finger that moves first scrubs with no loupe, however long it stays down', async ({ page }) => {
  await open(page)
  const cell = await cellAt(page)
  const f = await fingers(page)
  const [a, b] = [cell(150, 2020), cell(190, 2020)]
  // (its first move past a tap's reach)
  await f.down({ x: a.x - 20, y: a.y })
  await f.move(a)
  await f.slide(a, b, 4)
  await page.waitForTimeout(600)
  const scrollY = await page.evaluate(() => Math.round(window.scrollY))
  expect(await state(page)).toEqual({ loupe: null, rings: 1, pinned: 0, scrollY })
  expect((await hovers(page)).at(-1)).toEqual([190, 2020])
  await f.up()
})

test("the loupe's cells, each axis magnified its own, line up with the hovered cell's ring over them", async ({ page }) => {
  await open(page)
  const cell = await cellAt(page)
  const f = await fingers(page)
  await f.down(cell(200, 2019))
  await page.waitForTimeout(500)
  // the run of the canvas's middle row (column) through its center, against where the ring's cell falls on it (device
  // px; within 1.5): a day 8× its 0.7px, at its own edges (not the plot's pixels, where it's 1px or none), a year 1.5×
  const fit = await page.locator(`${root} .pltly-loupe`).evaluate(lp => {
    const m = /^scale\(([\d.]+),([\d.]+)\) translate\((-?[\d.]+),(-?[\d.]+)\)$/.exec(lp.querySelector('use')!.parentElement!.getAttribute('transform')!)!
    const [kx, ky, x, y] = [+m[1], +m[2], -m[3], -m[4]]
    const ring = lp.querySelector('.pltly-heatmap-cell--hover rect')!
    const [rx, ry, rw, rh] = ['x', 'y', 'width', 'height'].map(a => +ring.getAttribute(a)!)
    const box = { x0: rx + 2 / kx, y0: ry + 2 / ky, x1: rx + rw - 2 / kx, y1: ry + rh - 2 / ky }
    const canvas = lp.querySelector('.pltly-loupe-cells canvas') as HTMLCanvasElement
    const size = canvas.getBoundingClientRect().width
    const dpr = canvas.width / size
    const [cx, cy] = [(v: number) => ((v - x) * kx + size / 2) * dpr, (v: number) => ((v - y) * ky + size / 2) * dpr]
    const ctx = canvas.getContext('2d')!
    const [w, h] = [canvas.width, canvas.height]
    const run = (data: Uint8ClampedArray, at: number) => {
      const color = (i: number) => data.slice(4 * i, 4 * i + 4).join()
      let [a, b] = [at, at + 1]
      while (a > 0 && color(a - 1) === color(at)) a--
      while (4 * b < data.length && color(b) === color(at)) b++
      return [a, b]
    }
    const across = run(ctx.getImageData(0, h >> 1, w, 1).data, w >> 1)
    const down = run(ctx.getImageData(w >> 1, 0, 1, h).data, h >> 1)
    const near = (got: number[], want: number[]) => got.every((v, i) => Math.abs(v - want[i]) <= 1.5)
    // (the cell less its gap, `ygap: 1`, at its bottom)
    return { zoom: [kx, ky], across: near(across, [cx(box.x0), cx(box.x1)]), down: near(down, [cy(box.y0), cy(box.y1 - 1)]) }
  })
  await f.up()
  expect(fit).toEqual({ zoom: [8, 1.5], across: true, down: true })
})

test("over a heatmap's cross (/days': the rest faded, the row and column widened 8px), the loupe shows the cells as they are, the hovered one outlined", async ({ page }) => {
  const fx = 'heatmap-scrub-loupe-cross'
  await open(page, fx)
  const cell = await cellAt(page, fx)
  const f = await fingers(page)
  await f.down(cell(200, 2019))
  await expect(page.locator(`${rootOf(fx)} .pltly-loupe`)).toBeVisible()
  // the cross on the chart (its veil, and the row's and column's cells), and what the loupe draws: its cells' canvas,
  // the marks (`<use>`) and the hovered cell's ring
  const drawn = await page.locator(rootOf(fx)).evaluate(r => {
    const lp = r.querySelector('.pltly-loupe')!
    const classes = (el: Element) => [...new Set([...el.querySelectorAll('[class]')].map(e => e.getAttribute('class')!))].sort()
    return { chart: classes(r.querySelector('.pltly-hover > .pltly-heatmap-cross')!), loupe: [...lp.querySelectorAll('canvas, use, [class]')].map(e => e.getAttribute('class') ?? e.tagName) }
  })
  await f.up()
  expect(drawn).toEqual({
    chart: ['pltly-heatmap-cross-cells', 'pltly-heatmap-cross-column', 'pltly-heatmap-cross-row', 'pltly-heatmap-cross-veil'],
    loupe: ['pltly-loupe-cells', 'CANVAS', 'use', 'pltly-heatmap-cell pltly-heatmap-cell--hover'],
  })
})
