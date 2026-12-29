/**
 * `colorbar.orientation: 'h'` (specs/colorbar-h-legend-parts.md), on the demo's `colorbar-h` fixture: the
 * `colorbar-highlight` fixture's heatmap (12 × 5, z = 0–59 a row at a time from the bottom, `zmax` 50) with its bar
 * along the plot: under it, on the figure (`yref: 'container'`, `y: 0`), `'near'`; "next": over it (plotly's default
 * place), `'above'`; short, ratio ticks, `'below'`; crashes' /days.
 */
import { test, expect, devices, type Page } from '@playwright/test'

const id = 'colorbar-h'
const root = `[data-plot="${id}"][data-backend="svg"]`
const key = `${id}:svg`

async function open(page: Page) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
  await page.locator(`${root} .pltly-colorbar`).waitFor()
}

const next = (page: Page) => page.locator('.panel').filter({ has: page.locator(root) }).locator('button.next').click()

/** Where value `z` is on the bar (page px): left (0) to right (50) */
async function barAt(page: Page, z: number) {
  const fill = (await page.locator(`${root} .pltly-cbfill`).boundingBox())!
  return { x: fill.x + fill.width * z / 50, y: fill.y + fill.height / 2 }
}

const logs = (page: Page) => page.evaluate(k => window.colorbarLogs[k] ?? [], key)

/** The last event, parsed (to the nearest half), `null`, or `'none'` before any */
async function last(page: Page) {
  const l = await logs(page)
  if (!l.length) return 'none'
  const e = l[l.length - 1]
  if (e === null) return null
  const [, z, lo, hi, n] = /^0: ([\d.]+) \[([\d.]+), ([\d.]+)\] (\d+) cells$/.exec(e)!
  const half = (v: string) => Math.round(+v * 2) / 2
  return { z: half(z), range: [half(lo), half(hi)], cells: +n }
}

/** The z's of the cells drawn at full strength (the live canvas's alpha at each cell's middle); `null` when the
 *  heatmap isn't highlighted */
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

/** The figure's parts, in its `<svg>`'s px: the plot, the bar, its background, the x axis's labels' bottom, the bar's
 *  labels and title, and its marker (the line's and the label's boxes) */
const parts = (page: Page) => page.evaluate(root => {
  const r = document.querySelector(root)!
  const svg = r.querySelector('svg.pltly-svg')!.getBoundingClientRect()
  const box = (e: Element | null) => {
    if (!e) return null
    const b = e.getBoundingClientRect()
    return [b.left - svg.left, b.top - svg.top, b.right - svg.left, b.bottom - svg.top].map(v => Math.round(v * 2) / 2)
  }
  return {
    svg: [svg.width, svg.height],
    plot: box(r.querySelector('.pltly-plot-bg')),
    fill: box(r.querySelector('.pltly-cbfill')),
    bg: box(r.querySelector('.pltly-cbbg')),
    xLabelsBottom: Math.max(...[...r.querySelectorAll('.pltly-xaxis text')].map(t => box(t)![3])),
    labels: [...r.querySelectorAll('.pltly-cbaxis text')].map(t => t.textContent),
    title: r.querySelector('.pltly-cbtitle')?.textContent ?? null,
    line: box(r.querySelector('.pltly-colorbar-line')),
    mark: r.querySelector('.pltly-colorbar-label')?.textContent ?? null,
    markBox: box(r.querySelector('.pltly-colorbar-label')),
    // (the scale's direction, and the range the highlight leaves unfaded)
    gradient: ['x1', 'y1', 'x2', 'y2'].map(a => r.querySelector('.pltly-colorbar linearGradient')!.getAttribute(a)),
    // (a clip path's rect isn't drawn, so has no box: its attributes, and the fill's, in the `<svg>`'s units)
    clip: (['.pltly-colorbar clipPath rect', '.pltly-cbfill'] as const).map(s => {
      const e = r.querySelector(s)
      return e && ['x', 'y', 'width', 'height'].map(a => +e.getAttribute(a)!)
    }),
  }
}, root)

test('under the plot, on the figure: the x axis\'s labels stay over it, it spans the plot, its title past its right end; over the plot (plotly\'s default place), the plot moves down for it', async ({ page }) => {
  await open(page)
  const under = await parts(page)
  const [pl, pt, pr, pb] = under.plot!
  const [fl, ft, fr, fb] = under.fill!
  const [bl, bt, br, bb] = under.bg!
  expect({
    // (along the figure's foot; the plot and its labels end over it)
    bgBottom: bb,
    clear: under.xLabelsBottom <= bt && pb <= bt,
    // (as wide as the plot, `xpad` in; the title past its end)
    spans: [bl, br],
    left: fl,
    titleRoom: pr - fr > 40,
    thick: fb - ft,
    labels: under.labels,
    title: under.title,
    gradient: under.gradient,
  }).toEqual({ bgBottom: under.svg[1], clear: true, spans: [pl - 0.5, pr + 0.5], left: pl + 10, titleRoom: true, thick: 30, labels: ['0', '10', '20', '30', '40', '50'], title: 'Count', gradient: ['0', '0', '1', '0'] })
  await next(page)
  const over = await parts(page)
  expect({
    over: over.bg![3] <= over.plot![1],
    down: over.plot![1] > pt,
    spans: [over.fill![0], over.fill![2]],
    title: over.title,
  }).toEqual({ over: true, down: true, spans: [over.plot![0] + 10, over.plot![2] - 10], title: 'Count' })
})

test('hovering the bar at 25: the cells within 5% of the range of it stay, the rest fade; a line across the bar at the value, its label over it (the plot\'s side); leaving clears it', async ({ page }) => {
  await open(page)
  const at = await barAt(page, 25)
  await page.mouse.move(at.x, at.y)
  await expect.poll(() => last(page)).toEqual({ z: 25, range: [22.5, 27.5], cells: 5 })
  expect(await kept(page)).toEqual([23, 24, 25, 26, 27])
  const p = await parts(page)
  const [lineL, lineT, lineR, lineB] = p.line!
  const mid = (p.fill![0] + p.fill![2]) / 2
  const [[cx, cy, cw, ch], [fx, fy, fw, fh]] = p.clip as number[][]
  expect({
    // (the bar at full strength from 22.5 to 27.5, top to bottom)
    clip: [Math.abs(cx - (fx + fw * 0.45)) <= 0.5, Math.abs(cw - fw * 0.1) <= 0.5, cy === fy, ch === fh],
    mark: p.mark,
    // (the line: upright, at the value, 4px past the bar above and below)
    line: [Math.abs((lineL + lineR) / 2 - mid) <= 1, lineT <= p.fill![1] - 3, lineB >= p.fill![3] + 3],
    // (the label over the bar, centered on the line)
    label: [p.markBox![3] <= p.fill![1], Math.abs((p.markBox![0] + p.markBox![2]) / 2 - mid) <= 1],
    valuetext: await page.locator(`${root} .pltly-colorbar`).getAttribute('aria-valuetext'),
  }).toEqual({ clip: [true, true, true, true], mark: '25', line: [true, true, true], label: [true, true], valuetext: '25' })
  await page.mouse.move(5, 5)
  await expect.poll(() => last(page)).toEqual(null)
  expect([await kept(page), await page.locator(`${root} .pltly-colorbar-mark`).count()]).toEqual([null, 0])
})

test("`'above'` keeps the cells at or above the value; `'below'` (a short bar at the left, ratio ticks) at or below", async ({ page }) => {
  await open(page)
  await next(page)
  let at = await barAt(page, 44.5)
  await page.mouse.move(at.x, at.y)
  await expect.poll(() => last(page)).toEqual({ z: 44.5, range: [44.5, 50], cells: 15 })
  expect(await kept(page)).toEqual(range(45, 59))
  // (over the plot, the marker's label goes under the bar: the plot's side)
  const over = await parts(page)
  expect(over.markBox![1] >= over.fill![3]).toBe(true)
  await page.mouse.move(5, 5)
  await next(page)
  const short = await parts(page)
  expect({ labels: short.labels, title: short.title, half: Math.abs((short.bg![2] - short.bg![0]) - (short.plot![2] - short.plot![0]) / 2) <= 1, left: short.bg![0] }).toEqual({
    labels: ['½×', '1×', '1.5×', '2×'],
    title: 'vs. average',
    half: true,
    left: short.plot![0] - 0.5,
  })
  at = await barAt(page, 5.5)
  await page.mouse.move(at.x, at.y)
  await expect.poll(() => last(page)).toEqual({ z: 5.5, range: [0, 5.5], cells: 6 })
  expect(await kept(page)).toEqual(range(0, 5))
})

test('the keyboard: a horizontal slider; Right / Up step up 5%, Left / Down down, Home / End go to the ends', async ({ page }) => {
  await open(page)
  let role = null
  for (let i = 0; i < 20 && role !== 'slider'; i++) {
    await page.keyboard.press('Tab')
    role = await page.evaluate(() => document.activeElement?.getAttribute('role') ?? null)
  }
  expect(await page.evaluate(() => ['aria-orientation', 'aria-valuenow'].map(a => document.activeElement!.getAttribute(a)))).toEqual(['horizontal', '25'])
  const steps: unknown[] = []
  for (const k of ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'Shift+ArrowLeft', 'Home', 'End']) {
    await page.keyboard.press(k)
    steps.push((await last(page) as { z: number }).z)
  }
  expect(steps).toEqual([27.5, 30, 27.5, 27, 0, 50])
})

test.describe('touch', () => {
  test.use({ hasTouch: true })

  test('a drag along the bar moves the value (the page stays put); lifting the finger ends it', async ({ page }) => {
    await open(page)
    const cdp = await page.context().newCDPSession(page)
    const [a, b] = [await barAt(page, 10), await barAt(page, 40)]
    const scroll = () => page.evaluate(() => [window.scrollX, window.scrollY])
    const s0 = await scroll()
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y }] })
    for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + (b.x - a.x) * i / 6, y: a.y }] })
    await expect.poll(() => last(page)).toEqual({ z: 40, range: [37.5, 42.5], cells: 5 })
    expect([await kept(page), await scroll()]).toEqual([[38, 39, 40, 41, 42], s0])
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect.poll(() => last(page)).toEqual(null)
    // (from its first move along the bar, not where it landed)
    const logged = (await logs(page)).filter(e => e !== null).map(e => +/^0: ([\d.]+)/.exec(e!)![1])
    // (a 10 first: the finger's start, from the hold (`COLORBAR_HOLD_MS`), when the first move came later than that,
    // as it can under load)
    const zs = logged[0] === 10 ? logged.slice(1) : logged
    expect([zs[0], zs.every((z, i) => i === 0 || z > zs[i - 1]), zs.length]).toEqual([15, true, 6])
  })

  test('a swipe up that lands on the bar scrolls the page; nothing highlights', async ({ page }) => {
    await open(page)
    await page.addStyleTag({ content: 'body { height: 3000px }' })
    const cdp = await page.context().newCDPSession(page)
    const a = await barAt(page, 25)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y }] })
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x, y: a.y - 15 * i }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForTimeout(400)
    expect([await page.evaluate(() => window.scrollY > 0), await last(page)]).toEqual([true, 'none'])
  })

  test('a finger held still on the bar shows the value under it, until it lifts', async ({ page }) => {
    await open(page)
    const cdp = await page.context().newCDPSession(page)
    const a = await barAt(page, 25)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y }] })
    await expect.poll(() => last(page)).toEqual({ z: 25, range: [22.5, 27.5], cells: 5 })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect.poll(() => last(page)).toEqual(null)
  })
})

test.describe('on a phone', () => {
  const { defaultBrowserType: _, ...pixel7 } = devices['Pixel 7']
  test.use(pixel7)

  test("crashes' /days: the heatmap takes the width (no bar beside it), the bar under its x axis", async ({ page }) => {
    await open(page)
    for (let i = 0; i < 3; i++) await next(page)
    await expect.poll(async () => (await parts(page)).labels).toEqual(['200', '300', '400', '500', '600'])
    const p = await parts(page)
    expect({
      // (the plot runs to the figure's right margin, 10px)
      right: p.svg[0] - p.plot![2],
      clear: p.xLabelsBottom <= p.bg![1],
      foot: p.bg![3],
      spans: [p.fill![0], p.fill![2]],
    }).toEqual({ right: 10, clear: true, foot: p.svg[1], spans: [p.plot![0] + 10, p.plot![2] - 10] })
  })
})
