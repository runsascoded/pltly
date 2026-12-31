/**
 * A heatmap with a line in a panel under it, docked on a phone (crashes' /days): the demo's `heatmap-dock-line`, its
 * days 0–365 along x, 2015–2024 up the heatmap's y; under it, each day's mean (`hovertext`: "Apr 11: 412.3 on average")
 * in a band whose edges skip hover. A tap on the line pins its point in the dock, as a tap on a cell pins the cell, each
 * replacing the other; a scrub along the line moves that pin. The pinned point has a mark on the line, as a hovered one
 * does (a mouse's). `hovercross`: a hovered or pinned cell's row and column show past a veil over the rest, its column
 * carried down the line's panel, its day's point on the line marked; a scrubbed or pinned point picks the column at it.
 */
import { test, expect, devices, type Page } from '@playwright/test'

const id = 'heatmap-dock-line'
const root = `[data-plot="${id}"][data-backend="svg"]`
const { defaultBrowserType: _, ...pixel7 } = devices['Pixel 7']
test.use(pixel7)

const YEARS = [2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024]
/** A cell's z, and a day's mean, as the fixture makes them */
const z = (day: number, year: number) => 300 + 120 * Math.sin(day / 58) + ((day * 37 + year * 11) % 90) + (day % 7 === 5 ? 160 : 0)
const mean = (day: number) => YEARS.reduce((t, y) => t + z(day, y), 0) / YEARS.length
const monthDay = (c: number) => new Date(Date.UTC(2023, 0, 1 + c)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
/** The dock's day for a line point's head ("Apr 11: …") */
const dayOf = (head: string) => Array.from({ length: 365 }, (_, c) => c).find(c => head.startsWith(`${monthDay(c)}:`))!

async function open(page: Page, theme?: 'light' | 'dark') {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg${theme ? `&theme=${theme}` : ''}`)
  await page.locator(`${root} .pltly-plot-bg`).first().waitFor()
  await page.locator(root).scrollIntoViewIfNeeded()
}

/** The line's point marks (`pltly-point-mark`): `[day, state, opacity, on the line]` (its value within 1 of the day's
 *  mean; the line's panel: y2 150–700) */
async function marks(page: Page) {
  const read = await page.locator(root).evaluate(r => {
    const [b, l] = ['xy', 'xy2'].map(s => r.querySelector(`.pltly-plot-bg[data-subplot="${s}"]`)!.getBoundingClientRect())
    return [...r.querySelectorAll('.pltly-point-mark')].map(g => {
      const c = g.querySelector('circle')!.getBoundingClientRect()
      const [x, y] = [c.x + c.width / 2, c.y + c.height / 2]
      return [Math.round((x - b.x) / b.width * 366 - 0.5), g.getAttribute('class')!.replace('pltly-point-mark pltly-point-mark--', ''), g.getAttribute('opacity'), 700 - (y - l.y) / l.height * 550] as const
    })
  })
  return read.map(([d, s, o, v]) => [d, s, o, Math.abs(v - mean(d)) < 1])
}

/** The heatmap's cross (`hovercross`), in days (column edges, 0–366) and years (row edges: a year's row spans it to the
 *  next): the veil's pieces, `[day0, day1, year0, year1]`, and the bands, `[day0, day1, whether they span the line's
 *  panel]`; `null` with none */
async function cross(page: Page) {
  return page.locator(root).evaluate(r => {
    const g = r.querySelector('.pltly-heatmap-cross')
    if (!g) return null
    const [b, l] = ['xy', 'xy2'].map(s => r.querySelector(`.pltly-plot-bg[data-subplot="${s}"]`)!.getBoundingClientRect())
    const day = (x: number) => Math.round((x - b.x) / b.width * 366)
    const year = (y: number) => Math.round(2025 - (y - b.y) / b.height * 10)
    const rects = (s: string) => [...g.querySelectorAll(s)].map(e => e.getBoundingClientRect())
    return {
      veil: rects('.pltly-heatmap-cross-veil').map(c => [day(c.x), day(c.right), year(c.bottom), year(c.y)]),
      bands: rects('.pltly-heatmap-cross-band').map(c => [day(c.x), day(c.right), Math.abs(c.y - l.y) < 0.5 && Math.abs(c.height - l.height) < 0.5]),
    }
  })
}
/** The cross over the cell on `day` in `year`, `row+column`, its column carried down the line's panel; or (no `year`)
 *  the column alone, a line's point's */
const crossAt = (day: number, year?: number) => ({
  veil: year === undefined
    ? [[0, day, 2015, 2025], [day + 1, 366, 2015, 2025]]
    : [[0, day, year + 1, 2025], [0, day, 2015, year], [day + 1, 366, year + 1, 2025], [day + 1, 366, 2015, year]],
  bands: [[day, day + 1, true]],
})

/** A cell's center, and the line's point on a day (the line's panel: y2 150–700) */
async function places(page: Page) {
  const box = async (s: string) => (await page.locator(`${root} .pltly-plot-bg[data-subplot="${s}"]`).boundingBox())!
  const [heat, line] = [await box('xy'), await box('xy2')]
  const x = (day: number) => heat.x + (day + 0.5) / 366 * heat.width
  return {
    cell: (day: number, year: number) => ({ x: x(day), y: heat.y + (2024.5 - year) / 10 * heat.height }),
    line: (day: number) => ({ x: x(day), y: line.y + (700 - mean(day)) / 550 * line.height }),
  }
}

test("a tap on the line pins its point in the dock (its `hovertext`, and its value), and marks it (again unpins); a tap on a cell replaces it, and a tap on the line the cell; a scrub along the line moves the pin; the dock's × unpins", async ({ page }) => {
  await open(page)
  // (the dock's readout loads with `import()`)
  await page.locator('.pltly-dock').waitFor()
  const { cell, line } = await places(page)
  const cdp = await page.context().newCDPSession(page)
  const touch = (type: string, points: { x: number, y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) })) })
  const tap = async (p: { x: number, y: number }) => {
    await touch('touchStart', [p])
    await touch('touchEnd', [])
    await page.waitForTimeout(400)
  }
  /** The dock's head and rows (or its rest text), whether it's pinned, the cells outlined (`[day, year, state]`), and
   *  the line's marks */
  const state = async () => ({ ...await page.locator(root).evaluate(r => {
    const b = r.querySelector('.pltly-plot-bg[data-subplot="xy"]')!.getBoundingClientRect()
    const d = document.querySelector('.pltly-dock')!
    return {
      dock: [...d.querySelectorAll('.pltly-dock-head, .pltly-dock-row, .pltly-dock-rest')].map(e => e.textContent!),
      pinned: d.hasAttribute('data-pinned'),
      rings: [...r.querySelectorAll('.pltly-heatmap-cell')].map(g => {
        const c = g.querySelector('rect')!.getBoundingClientRect()
        return [Math.round((c.x + c.width / 2 - b.x) / b.width * 366 - 0.5), Math.round(2024.5 - (c.y + c.height / 2 - b.y) / b.height * 10), g.getAttribute('class')!.replace('pltly-heatmap-cell pltly-heatmap-cell--', '')]
      }),
    }
  }), marks: await marks(page) })
  /** A line point's dock, for the day it shows (a tap lands within a day of where it aimed: days are under 2px wide) */
  const point = (head: string) => {
    const d = dayOf(head)
    return { day: d, dock: [`${monthDay(d)}: ${mean(d).toFixed(1)} on average`, `Average${mean(d).toFixed(2)}`] }
  }
  const steps = [await state()]
  await tap(line(100))
  steps.push(await state())
  await tap(line(100))
  steps.push(await state())
  await tap(line(100))
  steps.push(await state())
  await tap(cell(300, 2020))
  steps.push(await state())
  await tap(line(200))
  steps.push(await state())
  // one finger sideways along the line's panel, at day 240's height, from day 200 to 240 (a scrub, not a scroll: more
  // across than down)
  const at = (d: number) => ({ x: line(d).x, y: line(240).y })
  // (20px before day 204: its first move goes past a tap's reach (10px; a day is about 0.7px here), so the scrub starts
  // there, not after a second move, which a slow runner could deliver past a long press's 350ms)
  await touch('touchStart', [{ x: at(204).x - 20, y: at(204).y }])
  for (let d = 204; d <= 240; d += 4) {
    await touch('touchMove', [at(d)])
    await page.evaluate(() => new Promise(r => requestAnimationFrame(r)))
  }
  await touch('touchEnd', [])
  await page.waitForTimeout(300)
  steps.push(await state())
  const x = (await page.locator('.pltly-dock-unpin').boundingBox())!
  await tap({ x: x.x + x.width / 2, y: x.y + x.height / 2 })
  steps.push(await state())

  const [p1, p2, p3] = [steps[1], steps[5], steps[6]].map(s => point(s.dock[0]))
  const [c] = steps[4].rings as [number, number, string][]
  expect({
    near: [p1.day - 100, c[0] - 300, p2.day - 200, p3.day - 240].map(d => Math.abs(d) <= 1),
    steps,
  }).toEqual({
    near: [true, true, true, true],
    steps: [
      { dock: ['Tap the chart for its numbers'], pinned: false, rings: [], marks: [] },
      { dock: p1.dock, pinned: true, rings: [], marks: [[p1.day, 'pinned', null, true]] },
      { dock: ['Tap the chart for its numbers'], pinned: false, rings: [], marks: [] },
      { dock: p1.dock, pinned: true, rings: [], marks: [[p1.day, 'pinned', null, true]] },
      { dock: [`${c[0]}, 2020`, `z${z(c[0], 2020).toFixed(2)}`], pinned: true, rings: [[c[0], 2020, 'pinned']], marks: [[c[0], 'linked', null, true]] },
      { dock: p2.dock, pinned: true, rings: [], marks: [[p2.day, 'pinned', null, true]] },
      { dock: p3.dock, pinned: true, rings: [], marks: [[p3.day, 'pinned', null, true]] },
      { dock: ['Tap the chart for its numbers'], pinned: false, rings: [], marks: [] },
    ],
  })
})

test("on plotly's backend too: a tap on the line pins its point, and the band's edges (`hoverinfo: 'skip'`) aren't in it", async ({ page }) => {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=plotly`)
  const plotly = `[data-plot="${id}"][data-backend="plotly"]`
  await page.locator(`${plotly} .nsewdrag[data-subplot="xy2"]`).waitFor()
  await page.locator(plotly).scrollIntoViewIfNeeded()
  const line = (await page.locator(`${plotly} .nsewdrag[data-subplot="xy2"]`).boundingBox())!
  const p = { x: Math.round(line.x + 100.5 / 366 * line.width), y: Math.round(line.y + (700 - mean(100)) / 550 * line.height) }
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  const dock = page.locator('.pltly-dock')
  await expect.poll(() => dock.evaluate(d => [...d.querySelectorAll('.pltly-dock-head, .pltly-dock-row')].map(e => e.textContent!))).not.toEqual([])
  const shown = await dock.evaluate(d => [...d.querySelectorAll('.pltly-dock-head, .pltly-dock-row')].map(e => e.textContent!))
  const d = dayOf(shown[0])
  expect({ near: Math.abs(d - 100) <= 1, shown }).toEqual({ near: true, shown: [`${monthDay(d)}: ${mean(d).toFixed(1)} on average`, `Average${mean(d).toFixed(2)}`] })
})

test("`hovercross`: while a finger scrubs the cells, the hovered one's row and column show past the veil, the column down the line's panel, its day's point on the line marked; when it lifts, they go, and the outline stays. A tap pins a cell, and its cross stays", async ({ page }) => {
  await open(page)
  await page.locator('.pltly-dock').waitFor()
  const { cell } = await places(page)
  const cdp = await page.context().newCDPSession(page)
  const touch = (type: string, points: { x: number, y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) })) })
  const rings = () => page.locator(root).evaluate(r => {
    const b = r.querySelector('.pltly-plot-bg[data-subplot="xy"]')!.getBoundingClientRect()
    return [...r.querySelectorAll('.pltly-heatmap-cell')].map(g => {
      const c = g.querySelector('rect')!.getBoundingClientRect()
      return [Math.round((c.x + c.width / 2 - b.x) / b.width * 366 - 0.5), Math.round(2024.5 - (c.y + c.height / 2 - b.y) / b.height * 10), g.getAttribute('class')!.replace('pltly-heatmap-cell pltly-heatmap-cell--', '')]
    })
  })
  // one finger along 2020, from day 140 to 180
  await touch('touchStart', [cell(140, 2020)])
  for (let d = 144; d <= 180; d += 4) {
    await touch('touchMove', [cell(d, 2020)])
    await page.evaluate(() => new Promise(r => requestAnimationFrame(r)))
  }
  await page.waitForTimeout(100)
  const down = { cross: await cross(page), rings: await rings(), marks: await marks(page) }
  await touch('touchEnd', [])
  await page.waitForTimeout(300)
  const lifted = { cross: await cross(page), rings: await rings(), marks: await marks(page) }
  await touch('touchStart', [cell(60, 2017)])
  await touch('touchEnd', [])
  await page.waitForTimeout(400)
  const tapped = { cross: await cross(page), rings: await rings(), marks: await marks(page) }
  const [d] = down.rings[0] as [number, number, string]
  const [t] = tapped.rings[0] as [number, number, string]
  expect({ near: [d - 180, t - 60].map(v => Math.abs(v) <= 1), down, lifted, tapped }).toEqual({
    near: [true, true],
    down: { cross: crossAt(d, 2020), rings: [[d, 2020, 'hover']], marks: [[d, 'linked', null, true]] },
    lifted: { cross: null, rings: [[d, 2020, 'hover']], marks: [] },
    tapped: { cross: crossAt(t, 2017), rings: [[t, 2017, 'pinned']], marks: [[t, 'linked', null, true]] },
  })
})

test("`hovercross`: while a finger scrubs the line, the heatmap's column at its point shows past the veil, and stays at the point the scrub pins when it lifts", async ({ page }) => {
  await open(page)
  await page.locator('.pltly-dock').waitFor()
  const { line } = await places(page)
  const cdp = await page.context().newCDPSession(page)
  const touch = (type: string, points: { x: number, y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) })) })
  const at = (d: number) => ({ x: line(d).x, y: line(240).y })
  // (20px before day 204: its first move goes past a tap's reach (10px; a day is about 0.7px here), so the scrub starts
  // there, not after a second move, which a slow runner could deliver past a long press's 350ms)
  await touch('touchStart', [{ x: at(204).x - 20, y: at(204).y }])
  for (let d = 204; d <= 240; d += 4) {
    await touch('touchMove', [at(d)])
    await page.evaluate(() => new Promise(r => requestAnimationFrame(r)))
  }
  await page.waitForTimeout(100)
  const down = { cross: await cross(page), marks: await marks(page) }
  await touch('touchEnd', [])
  await page.waitForTimeout(300)
  const lifted = { cross: await cross(page), marks: await marks(page) }
  const d = down.marks[0]?.[0] as number
  expect({ near: Math.abs(d - 240) <= 1, down, lifted }).toEqual({
    near: true,
    down: { cross: crossAt(d), marks: [[d, 'pinned', null, true]] },
    lifted: { cross: crossAt(d), marks: [[d, 'pinned', null, true]] },
  })
})

test("one finger dragged sideways on the x axis's labels (under the line's panel, and the margin under them) pans the days (`touch: 'scrub'`), the cells on a canvas, never encoded; on the cells or the line, it scrubs, and they stay", async ({ page }) => {
  // (the cells' images encoded: `toBlob`s)
  await page.addInitScript(() => {
    const toBlob = HTMLCanvasElement.prototype.toBlob
    const w = window as unknown as { encodes: number }
    w.encodes = 0
    HTMLCanvasElement.prototype.toBlob = function (...args) { w.encodes++; return toBlob.apply(this, args) }
  })
  const encodes = () => page.evaluate(() => (window as unknown as { encodes: number }).encodes)
  await open(page)
  await page.locator(`${root} foreignObject.pltly-heatmap-canvas`).waitFor()
  const { cell } = await places(page)
  const cdp = await page.context().newCDPSession(page)
  const touch = (type: string, points: { x: number, y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) })) })
  /** The x axis's labels, and their centers' x */
  const labels = () => page.locator(root).evaluate(r => [...r.querySelectorAll('.pltly-xaxis text')].map(t => {
    const b = t.getBoundingClientRect()
    return { text: t.textContent!, x: b.x + b.width / 2, top: b.y, bottom: b.bottom }
  }))
  const drag = async (from: { x: number, y: number }, dx: number) => {
    await touch('touchStart', [from])
    for (let i = 1; i <= 10; i++) {
      await touch('touchMove', [{ x: from.x + dx * i / 10, y: from.y }])
      await page.evaluate(() => new Promise(r => requestAnimationFrame(r)))
    }
    await touch('touchEnd', [])
    await page.waitForTimeout(300)
  }
  const before = await labels()
  /** Each label's move since `before`, px */
  const moved = async () => (await labels()).map((l, i) => [l.text, Math.round(l.x - before[i].x)])
  const line = (await page.locator(`${root} .pltly-plot-bg[data-subplot="xy2"]`).boundingBox())!
  const steps = []
  await drag(cell(100, 2020), 60)
  steps.push(await moved())
  const encoded = await encodes()
  // (Oct is past 3/4 of the way: 30px keeps it in view)
  await drag({ x: line.x + line.width * 0.3, y: (before[0].top + before[0].bottom) / 2 }, 30)
  steps.push({ moved: await moved(), cross: await cross(page), encodes: await encodes() - encoded })
  // (the margin under the labels, back)
  await drag({ x: line.x + line.width * 0.5, y: before[0].bottom + 4 }, -30)
  steps.push(await moved())
  // (between the line's panel and the labels)
  await drag({ x: line.x + line.width * 0.3, y: line.y + line.height + 2 }, 20)
  steps.push(await moved())
  const months = (dx: number) => ['Jan', 'Apr', 'Jul', 'Oct'].map(m => [m, dx])
  expect(steps).toEqual([
    months(0),
    { moved: months(30), cross: null, encodes: 0 },
    months(0),
    months(20),
  ])
})

test.describe('with a mouse', () => {
  const { defaultBrowserType: _, ...desktop } = devices['Desktop Chrome']
  test.use(desktop)

  test("a hovered point has a mark (the hover box, not the dock: `hover: 'auto'`), fainter while a cell is pinned; a pinned or hovered cell's day has one on the line (`hovercross`)", async ({ page }) => {
    await open(page)
    const { cell, line } = await places(page)
    const rings = () => page.locator(root).evaluate(r => [...r.querySelectorAll('.pltly-heatmap-cell')].map(g => [g.getAttribute('class')!.replace('pltly-heatmap-cell pltly-heatmap-cell--', ''), g.getAttribute('opacity')]))
    const steps = []
    for (const [act, p] of [['move', line(100)], ['click', cell(300, 2020)], ['move', line(200)], ['move', cell(310, 2018)]] as const) {
      await page.mouse.move(Math.round(p.x), Math.round(p.y))
      if (act === 'click') await page.mouse.down().then(() => page.mouse.up())
      await page.waitForTimeout(150)
      steps.push({ marks: await marks(page), rings: await rings() })
    }
    const days = steps.map(s => s.marks[0]?.[0] as number | undefined)
    // (a cell's linked dot: the line's point on its day, pinned (300) and hovered (310))
    const [c, h] = [days[1]!, days[3]!]
    expect({ near: [days[0]! - 100, days[2]! - 200, c - 300, h - 310].map(d => Math.abs(d) <= 1), steps }).toEqual({
      near: [true, true, true, true],
      steps: [
        { marks: [[days[0], 'hover', null, true]], rings: [] },
        { marks: [[c, 'linked', null, true]], rings: [['pinned', null]] },
        { marks: [[days[2], 'hover', '0.5', true]], rings: [['pinned', null]] },
        { marks: [[h, 'linked', null, true]], rings: [['hover', '0.5'], ['pinned', null]] },
      ],
    })
  })

  test("`hovercross`: a hovered cell's row and column show past the veil, the column down the line's panel, its day's point marked; a hovered point on the line picks the column at it; off the plot, none, unless a cell's pinned", async ({ page }) => {
    await open(page)
    const { cell, line } = await places(page)
    const ring = () => page.locator(root).evaluate(r => {
      const b = r.querySelector('.pltly-plot-bg[data-subplot="xy"]')!.getBoundingClientRect()
      const c = r.querySelector('.pltly-heatmap-cell rect')!.getBoundingClientRect()
      return Math.round((c.x + c.width / 2 - b.x) / b.width * 366 - 0.5)
    })
    const steps = []
    for (const p of [cell(120, 2018), line(260), { x: 5, y: 5 }]) {
      await page.mouse.move(Math.round(p.x), Math.round(p.y))
      await page.waitForTimeout(150)
      steps.push({ cross: await cross(page), marks: (await marks(page)).map(m => m[0]) })
    }
    await page.mouse.move(Math.round(cell(120, 2018).x), Math.round(cell(120, 2018).y))
    await page.waitForTimeout(150)
    const c = await ring()
    // (pinned, then off the plot)
    await page.mouse.down()
    await page.mouse.up()
    await page.mouse.move(5, 5)
    await page.waitForTimeout(150)
    steps.push({ cross: await cross(page), marks: (await marks(page)).map(m => m[0]) })
    const d = steps[1].marks[0] as number
    expect({ near: [c - 120, d - 260].map(v => Math.abs(v) <= 1), steps }).toEqual({
      near: [true, true],
      steps: [
        { cross: crossAt(c, 2018), marks: [c] },
        { cross: crossAt(d), marks: [d] },
        { cross: null, marks: [] },
        { cross: crossAt(c, 2018), marks: [c] },
      ],
    })
  })

  test("the casings (a mark's, a cell outline's) are the page's color behind the see-through plot, not white, and follow a change of theme", async ({ page }) => {
    await open(page, 'dark')
    const { cell, line } = await places(page)
    const casings = async () => {
      const read = async (p: { x: number, y: number }, s: string, attr: string) => {
        await page.mouse.move(Math.round(p.x), Math.round(p.y))
        await page.waitForTimeout(150)
        return page.locator(`${root} ${s}`).first().getAttribute(attr)
      }
      return { mark: await read(line(100), '.pltly-point-mark circle', 'fill'), ring: await read(cell(300, 2020), '.pltly-heatmap-cell rect', 'stroke') }
    }
    const dark = await casings()
    await page.evaluate(() => { document.documentElement.dataset.theme = 'light' })
    const light = await casings()
    // (the demo's panels: `#1f1f23` dark, white light)
    expect({ dark, light }).toEqual({
      dark: { mark: 'rgb(31, 31, 35)', ring: 'rgb(31, 31, 35)' },
      light: { mark: 'rgb(255, 255, 255)', ring: 'rgb(255, 255, 255)' },
    })
  })
})
