/**
 * `touch: 'pan'` (crashes' /days on a phone): one finger sideways pans x and a vertical swipe scrolls the page; two
 * fingers zoom x about where they began, without panning; a long press, then a drag, moves the hover (no pan, no
 * scroll, and no tap when it lifts), with `loupe` magnifying what's under the finger. Real touch input (CDP), so the
 * browser applies `touch-action`.
 */
import { test, expect, type Page } from '@playwright/test'

test.use({ hasTouch: true })

type Pt = { x: number, y: number }
const bg = (id: string) => `[data-plot="${id}"][data-backend="svg"] .pltly-plot-bg`
const r4 = (v: number) => Math.round(v * 1e4) / 1e4

async function open(page: Page, id: string) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
  await page.locator(bg(id)).first().waitFor()
  await page.addStyleTag({ content: 'body { height: 3000px }' })
}
/** The plot area's page box, and a point at fractions of it (x from the left, y from the top; whole px) */
async function area(page: Page, id: string) {
  const box = (await page.locator(bg(id)).first().boundingBox())!
  return { box, at: (fx: number, fy = 0.5): Pt => ({ x: Math.round(box.x + box.width * fx), y: Math.round(box.y + box.height * fy) }) }
}
/** CDP touch input: each call is the fingers now down */
async function fingers(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  return {
    down: (pts: Pt[]) => cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts }),
    move: (pts: Pt[]) => cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts }),
    up: () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
  }
}
/** Two animation frames (Chrome hands touchmoves to the page once a frame) */
const frames = (page: Page) => page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
/** From `a` to `b` in `n` moves (whole px), each in a frame of its own */
async function slide(page: Page, f: Awaited<ReturnType<typeof fingers>>, a: Pt[], b: Pt[], n = 8) {
  for (let i = 1; i <= n; i++) {
    await f.move(a.map((p, j) => ({ x: Math.round(p.x + (b[j].x - p.x) * i / n), y: Math.round(p.y + (b[j].y - p.y) * i / n) })))
    await frames(page)
  }
}
/** plotly `zoomWheelOneAxis`: `range` scaled by `zoom` about the value at fraction `f` of it */
const zoomedAbout = ([r0, r1]: number[], f: number, zoom: number) => {
  const v = r0 + (r1 - r0) * f
  return [v + (r0 - v) * zoom, v + (r1 - v) * zoom]
}

test.describe('lines (`touch-pan`: x shows 3–6 of 1–10, a controlled range)', () => {
  const id = 'touch-pan'
  /** What the app saw: `onXRangeChange` ranges, `onHover` x's; x's range drawn; the hover box's title; whether the
   *  page scrolled */
  const seen = (page: Page) => page.evaluate(([sel, key]) => ({
    asked: window.xRangeLogs[key] ?? [],
    hovers: window.touchHoverLogs[key] ?? [],
    range: window.interactState(key.split(':')[0], 'svg').x.range,
    hoverTitle: document.querySelector(`${sel.replace(' .pltly-plot-bg', '')} .pltly-hover-unified .title`)?.textContent ?? null,
    scrolled: window.scrollY > 0,
  }), [bg(id), `${id}:svg`] as const).then(s => ({ ...s, asked: s.asked.map(r => r && (r as number[]).map(r4)), range: s.range.map(r4) }))

  test('one finger sideways pans x, from where it began; the page stays, and nothing hovers', async ({ page }) => {
    await open(page, id)
    const { box, at } = await area(page, id)
    const f = await fingers(page)
    const [a, b] = [at(0.6), at(0.3)]
    await f.down([a])
    await slide(page, f, [a], [b])
    await f.up()
    await page.waitForTimeout(400)
    // (dragged left: higher values, 3 per plot width)
    const shift = r4(3 * (a.x - b.x) / box.width)
    const range = [r4(3 + shift), r4(6 + shift)]
    expect(await seen(page)).toEqual({ asked: [range], hovers: [], range, hoverTitle: null, scrolled: false })
  })

  test('a vertical swipe scrolls the page; nothing pans or hovers', async ({ page }) => {
    await open(page, id)
    const { at } = await area(page, id)
    const f = await fingers(page)
    const a = at(0.5)
    await f.down([a])
    await slide(page, f, [a], [{ x: a.x, y: a.y - 120 }])
    await f.up()
    await page.waitForTimeout(400)
    expect(await seen(page)).toEqual({ asked: [], hovers: [], range: [3, 6], hoverTitle: null, scrolled: true })
  })

  test('two fingers zoom x about where they began; moved together, they don\'t pan', async ({ page }) => {
    await open(page, id)
    const { box, at } = await area(page, id)
    const f = await fingers(page)
    const [a, b] = [[at(0.3), at(0.5)], [at(0.2), at(0.6)]]
    await f.down(a)
    await frames(page)
    await slide(page, f, a, b)
    await f.up()
    await page.waitForTimeout(400)
    const mid = ((a[0].x + a[1].x) / 2 - box.x) / box.width
    const range = zoomedAbout([3, 6], mid, (a[1].x - a[0].x) / (b[1].x - b[0].x)).map(r4)
    expect(await seen(page)).toEqual({ asked: [range], hovers: [], range, hoverTitle: null, scrolled: false })
    // both right, by a fifth of the plot
    const c = [at(0.3), at(0.5)]
    await f.down(c)
    await frames(page)
    await slide(page, f, c, [at(0.5), at(0.7)])
    await f.up()
    await page.waitForTimeout(400)
    expect(await seen(page)).toEqual({ asked: [range], hovers: [], range, hoverTitle: null, scrolled: false })
  })

  test('a long press, then a drag, moves the hover; it stays when the finger lifts (no tap), and nothing pans', async ({ page }) => {
    await open(page, id)
    const { at } = await area(page, id)
    const f = await fingers(page)
    // x from 4 to 5 (a third of the plot to two: the hover reaches 20px from a point)
    const [a, b] = [at(1 / 3), at(2 / 3)]
    await f.down([a])
    await page.waitForTimeout(500)
    await slide(page, f, [a], [b])
    await f.up()
    await page.waitForTimeout(400)
    expect(await seen(page)).toEqual({ asked: [], hovers: [4, 5], range: [3, 6], hoverTitle: '5', scrolled: false })
  })

  test("a long press's drag up and down moves the hover, not the page", async ({ page }) => {
    await open(page, id)
    const { at } = await area(page, id)
    const f = await fingers(page)
    const a = at(1 / 3, 0.8)
    await f.down([a])
    await page.waitForTimeout(500)
    await slide(page, f, [a], [{ x: a.x, y: a.y - 100 }])
    await f.up()
    await page.waitForTimeout(400)
    expect(await seen(page)).toEqual({ asked: [], hovers: [4], range: [3, 6], hoverTitle: '4', scrolled: false })
  })

  test('a finger that moves before the long press pans, and holding it still after doesn\'t make it a scrub', async ({ page }) => {
    await open(page, id)
    const { box, at } = await area(page, id)
    const f = await fingers(page)
    const [a, b] = [at(0.6), at(0.4)]
    await f.down([a])
    await slide(page, f, [a], [b])
    await page.waitForTimeout(500)
    await f.up()
    await page.waitForTimeout(400)
    const shift = r4(3 * (a.x - b.x) / box.width)
    const range = [r4(3 + shift), r4(6 + shift)]
    expect(await seen(page)).toEqual({ asked: [range], hovers: [], range, hoverTitle: null, scrolled: false })
  })
})

/**
 * In the page: a screenshot of the loupe (`shot`, a PNG, base64) down a line through it (a third of its radius right of
 * its center, clear of the hovered cell's ring; its middle 3/4), as runs of one color: how many, and the colors of
 * those a device pixel long. The loupe paints the cells' bitmap magnified on a canvas of its own, nearest-neighbor
 * (and the browser places that canvas nearest-neighbor), so no run is a pixel long; smoothed, the edges between cells
 * are runs of blends, 1 long
 */
async function loupeRuns(shot: string) {
  const img = new Image()
  img.src = `data:image/png;base64,${shot}`
  await img.decode()
  const c = document.createElement('canvas')
  Object.assign(c, { width: img.naturalWidth, height: img.naturalHeight })
  const ctx = c.getContext('2d')!
  ctx.drawImage(img, 0, 0)
  const r = c.width / 2
  const { data } = ctx.getImageData(Math.round(r + r / 3), 0, 1, c.height)
  const runs: { color: string, n: number }[] = []
  for (let y = Math.round(r / 4); y < Math.round(r * 7 / 4); y++) {
    const color = [data[4 * y], data[4 * y + 1], data[4 * y + 2]].map(v => v.toString(16).padStart(2, '0')).join('')
    const last = runs[runs.length - 1]
    if (last?.color === color) last.n++
    else runs.push({ color, n: 1 })
  }
  return { crossed: runs.length, blends: runs.filter(r => r.n === 1).map(r => r.color) }
}

test.describe('a heatmap, with `loupe` (`heatmap-touch-pan`)', () => {
  const id = 'heatmap-touch-pan'
  const plot = `[data-plot="${id}"][data-backend="svg"]`
  /** The loupe, if shown: whether it draws the marks' group, its magnification and the point it's centered on (in the
   *  `<svg>`'s px, 2 decimals), and the hovered cells' rings in it; the hover's rings outside it */
  const loupe = (page: Page) => page.evaluate(plot => {
    const r2 = (v: number) => Math.round(v * 100) / 100
    const root = document.querySelector(plot)!
    const lp = root.querySelector('.pltly-loupe')
    const rings = root.querySelectorAll('.pltly-hover > .pltly-heatmap-cell--hover').length
    if (!lp) return { loupe: null, rings }
    const href = lp.querySelector('use')!.getAttribute('href')!
    const m = /^scale\(([\d.]+)\) translate\((-?[\d.]+),(-?[\d.]+)\)$/.exec(lp.querySelector('use')!.parentElement!.getAttribute('transform')!)!
    return {
      loupe: {
        marks: document.getElementById(href.slice(1))?.classList.contains('pltly-marks') ?? false,
        zoom: +m[1],
        at: [r2(-m[2]), r2(-m[3])],
        rings: lp.querySelectorAll('.pltly-heatmap-cell--hover').length,
      },
      rings,
    }
  }, plot)
  /** A page point in the `<svg>`'s px (2 decimals) */
  const local = (page: Page, p: Pt) => page.evaluate(([plot, p]) => {
    const r = document.querySelector(`${plot} svg.pltly-svg`)!.getBoundingClientRect()
    return [Math.round((p.x - r.left) * 100) / 100, Math.round((p.y - r.top) * 100) / 100]
  }, [plot, p] as const)

  test('a long press shows the loupe over the finger (the marks, magnified; the hovered cell ringed); it follows the drag, and goes when the finger lifts, the hover staying', async ({ page }) => {
    await open(page, id)
    const { at } = await area(page, id)
    const f = await fingers(page)
    const [a, b] = [at(0.5, 0.5), at(0.6, 0.5)]
    await f.down([a])
    await page.waitForTimeout(500)
    expect(await loupe(page)).toEqual({ loupe: { marks: true, zoom: 2.5, at: await local(page, a), rings: 1 }, rings: 1 })
    await slide(page, f, [a], [b], 4)
    expect(await loupe(page)).toEqual({ loupe: { marks: true, zoom: 2.5, at: await local(page, b), rings: 1 }, rings: 1 })
    await f.up()
    await page.waitForTimeout(400)
    expect(await loupe(page)).toEqual({ loupe: null, rings: 1 })
  })

  test("a long press lifted where it began is no tap: the cell stays hovered, not pinned", async ({ page }) => {
    await open(page, id)
    const { at } = await area(page, id)
    const f = await fingers(page)
    await f.down([at(0.5, 0.5)])
    await page.waitForTimeout(500)
    await f.up()
    await page.waitForTimeout(400)
    const state = () => page.evaluate(plot => ({
      hovered: document.querySelectorAll(`${plot} .pltly-hover > .pltly-heatmap-cell--hover`).length,
      pinned: document.querySelectorAll(`${plot} .pltly-heatmap-cell--pinned`).length,
      hovers: window.touchHoverLogs[`${plot.split('"')[1]}:svg`]?.length ?? 0,
    }), plot)
    expect(await state()).toEqual({ hovered: 1, pinned: 0, hovers: 1 })
  })

  test.describe('on a phone (2.625 device px a px, as a Pixel 7)', () => {
    test.use({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true })

    test("the loupe's cells stay sharp: magnified, no edge between them blends", async ({ page }) => {
      await open(page, id)
      const { at } = await area(page, id)
      const f = await fingers(page)
      await f.down([at(0.5, 0.5)])
      await page.waitForTimeout(500)
      const ring = (await page.locator(`${plot} .pltly-loupe > circle`).last().boundingBox())!
      const shot = (await page.screenshot({ clip: ring })).toString('base64')
      await f.up()
      // (3 rows' cells, none blended into the next)
      expect(await page.evaluate(loupeRuns, shot)).toEqual({ crossed: 3, blends: [] })
    })
  })
})
