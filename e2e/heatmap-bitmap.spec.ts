/**
 * How a heatmap draws (`HeatmapLayers`): its cells' bitmap (a pixel a cell, built when its values or colors change),
 * stretched on a canvas to where they are now, each time they move: never encoded (an image encoded after each pan,
 * seconds on a phone, left crashes' /days's cells behind the axes), never painted cell by cell. The loupe paints the
 * same bitmap, magnified, on a canvas of its own. A million cells (`heatmap-1m`) pan and zoom on a phone with no task
 * over 100ms. The page's canvas calls are counted (`window.canvasCalls`).
 */
import { test, expect, devices, type Page } from '@playwright/test'

declare global {
  interface Window { canvasCalls: Record<string, number>, longTasks: number[] | undefined }
}

const { defaultBrowserType: _, ...pixel7 } = devices['Pixel 7']
const root = (id: string) => `[data-plot="${id}"][data-backend="svg"]`
type Pt = { x: number, y: number }

/** Counts the page's canvas calls (`window.canvasCalls`), and records its tasks over 50ms (their ms) once `longTasks`
 *  is set */
const instrument = (page: Page) => page.addInitScript(() => {
  const calls: Record<string, number> = { putImageData: 0, drawImage: 0, fillRect: 0, toBlob: 0, toDataURL: 0 }
  window.canvasCalls = calls
  const wrap = (proto: object, names: string[]) => {
    for (const name of names) {
      const f = (proto as Record<string, (...a: unknown[]) => unknown>)[name]
      ;(proto as Record<string, unknown>)[name] = function (this: unknown, ...args: unknown[]) {
        calls[name]++
        return f.apply(this, args)
      }
    }
  }
  wrap(CanvasRenderingContext2D.prototype, ['putImageData', 'drawImage', 'fillRect'])
  wrap(HTMLCanvasElement.prototype, ['toBlob', 'toDataURL'])
  new PerformanceObserver(list => {
    window.longTasks?.push(...list.getEntries().map(e => Math.round(e.duration)))
  }).observe({ type: 'longtask', buffered: false })
})

async function open(page: Page, id: string) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
  await page.locator(`${root(id)} foreignObject.pltly-heatmap canvas`).waitFor()
  // (room to scroll)
  await page.addStyleTag({ content: 'body { min-height: 3000px }' })
  await page.locator(root(id)).scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
}

/** The canvas's middle pixel's alpha (painted: 255), whether it spans the plot area (whole px: the cells' box,
 *  rounded out), any `<image>`s, and the canvas calls since `since` */
const state = (page: Page, id: string, since: Record<string, number> = {}) => page.evaluate(([root, since]) => {
  const r = document.querySelector(root)!
  const fo = r.querySelector('foreignObject.pltly-heatmap') as SVGForeignObjectElement
  const canvas = fo.querySelector('canvas')!
  const plot = (r.querySelector('.pltly-plot-bg') as SVGGraphicsElement).getBBox()
  const b = fo.getBBox()
  return {
    painted: canvas.getContext('2d')!.getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data[3],
    spans: Math.abs(b.x - plot.x) < 1 && Math.abs(b.width - plot.width) < 2,
    images: r.querySelectorAll('image').length,
    calls: Object.fromEntries(Object.entries(window.canvasCalls).map(([k, v]) => [k, v - (since[k] ?? 0)])),
  }
}, [root(id), since] as const)

const calls = (page: Page) => page.evaluate(() => ({ ...window.canvasCalls }))
const plotWidth = (page: Page, id: string) => page.evaluate(root => (document.querySelector(`${root} .pltly-plot-bg`) as SVGGraphicsElement).getBBox().width, root(id))

test('the cells: their bitmap made once, drawn with one `drawImage` a paint; a redraw (the plot narrower) draws it where they are now, the bitmap kept; nothing encoded, no cell painted on its own', async ({ page }) => {
  const id = 'heatmap-touch-pan'
  await instrument(page)
  await open(page, id)
  const loaded = await state(page, id)
  const before = await calls(page)
  const wide = await plotWidth(page, id)
  await page.setViewportSize({ width: 480, height: 800 })
  await expect.poll(() => plotWidth(page, id)).toBeLessThan(wide - 50)
  await page.waitForTimeout(300)
  const after = await state(page, id, before)
  expect([loaded, { ...after, calls: { ...after.calls, drawImage: after.calls.drawImage > 0 } }]).toEqual([
    { painted: 255, spans: true, images: 0, calls: { putImageData: 1, drawImage: loaded.calls.drawImage, fillRect: 0, toBlob: 0, toDataURL: 0 } },
    { painted: 255, spans: true, images: 0, calls: { putImageData: 0, drawImage: true, fillRect: 0, toBlob: 0, toDataURL: 0 } },
  ])
})

test("gaps (`ygap`): each row stretched to its height, then each column to its width (a draw each), the gaps left clear; a highlight's fade a copy of the bitmap", async ({ page }) => {
  const id = 'colorbar-highlight'
  await instrument(page)
  await open(page, id)
  const loaded = await state(page, id)
  // (a gap's middle pixel, between 2022's row and 2023's, and a cell's)
  const pixels = () => page.locator(root(id)).evaluate(r => {
    const canvas = r.querySelector('foreignObject.pltly-heatmap canvas') as HTMLCanvasElement
    const ctx = canvas.getContext('2d')!
    const cell = canvas.height / 5
    const alpha = (y: number) => ctx.getImageData(canvas.width >> 1, Math.round(y), 1, 1).data[3]
    return { gap: alpha(2 * cell - 1), cell: alpha(2.5 * cell) }
  })
  const shown = await pixels()
  const before = await calls(page)
  // (34.5 on the bar: 2022's last 4 months match, its middle doesn't)
  const bar = (await page.locator(`${root(id)} .pltly-cbfill`).boundingBox())!
  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height * 0.3)
  await page.waitForTimeout(200)
  const highlighted = await state(page, id, before)
  expect([loaded.calls, shown, highlighted.calls, await pixels()]).toEqual([
    // (5 rows onto the strips, then 12 columns onto the plot)
    { putImageData: 1, drawImage: 17, fillRect: 0, toBlob: 0, toDataURL: 0 },
    { gap: 0, cell: 255 },
    { putImageData: 1, drawImage: 17, fillRect: 0, toBlob: 0, toDataURL: 0 },
    // (faded to 0.3)
    { gap: 0, cell: 77 },
  ])
})

test.describe('on a phone (Pixel 7)', () => {
  test.use(pixel7)

  /** CDP touch input, each call the fingers down; `slide`: in `n` moves, two frames each */
  async function fingers(page: Page) {
    const cdp = await page.context().newCDPSession(page)
    const send = (type: string, pts: Pt[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) })) })
    const frames = () => page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
    return {
      down: (pts: Pt[]) => send('touchStart', pts),
      up: () => send('touchEnd', []),
      slide: async (a: Pt[], b: Pt[], n = 10) => {
        for (let i = 1; i <= n; i++) {
          await send('touchMove', a.map((p, j) => ({ x: p.x + (b[j].x - p.x) * i / n, y: p.y + (b[j].y - p.y) * i / n })))
          await frames()
        }
      },
    }
  }

  /** The loupe's canvas, if shown: its middle pixel's alpha (painted: 255), and whether its cells are sharp along its
   *  middle row (its middle half): drawn nearest-neighbor, each cell a run of a color several pixels long; smoothed,
   *  the edges between cells (and, magnified this much, most pixels) blends, a pixel long */
  const loupe = (page: Page, id: string) => page.locator(root(id)).evaluate(r => {
    const canvas = r.querySelector('.pltly-loupe .pltly-loupe-cells canvas') as HTMLCanvasElement | null
    if (!canvas) return null
    const ctx = canvas.getContext('2d')!
    const { width: w, height: h } = canvas
    const { data } = ctx.getImageData(w >> 2, h >> 1, w >> 1, 1)
    const runs: number[] = []
    for (let i = 0, last = ''; i < data.length; i += 4) {
      const color = data.slice(i, i + 4).join()
      if (color === last) runs[runs.length - 1]++
      else { runs.push(1); last = color }
    }
    return { alpha: ctx.getImageData(w >> 1, h >> 1, 1, 1).data[3], sharp: Math.min(...runs.slice(1, -1)) > 1 }
  })

  test("a long press shows the loupe: the cells under the finger, magnified, painted from the same bitmap on its own canvas, as it follows the drag; nothing encoded", async ({ page }) => {
    const id = 'heatmap-touch-pan'
    await instrument(page)
    await open(page, id)
    const box = (await page.locator(`${root(id)} .pltly-plot-bg`).boundingBox())!
    const f = await fingers(page)
    const a = { x: box.x + box.width * 0.5, y: box.y + box.height * 0.5 }
    const before = await calls(page)
    await f.down([a])
    await page.waitForTimeout(500)
    const pressed = await loupe(page, id)
    await f.slide([a], [{ x: a.x + 40, y: a.y }], 5)
    const dragged = await loupe(page, id)
    await f.up()
    const { calls: c } = await state(page, id, before)
    expect([pressed, dragged, c.putImageData, c.fillRect, c.toBlob, c.toDataURL]).toEqual([{ alpha: 255, sharp: true }, { alpha: 255, sharp: true }, 0, 0, 0, 0])
  })

  for (const id of ['heatmap-1m', 'heatmap-1m-uneven']) {
    test(`a million cells (\`${id}\`): two fingers zoom, one pans, a long press drags the loupe (its cells sharp), with no task over 100ms, the bitmap made once, no cell painted on its own`, async ({ page }) => {
      await instrument(page)
      await open(page, id)
      const box = (await page.locator(`${root(id)} .pltly-plot-bg`).boundingBox())!
      const at = (fx: number, fy: number): Pt => ({ x: box.x + box.width * fx, y: box.y + box.height * fy })
      const f = await fingers(page)
      const before = await calls(page)
      // (the x axis's labels, and where they are)
      const range = () => page.locator(root(id)).evaluate(r => [...r.querySelectorAll('.pltly-xaxis text')].map(t => `${t.textContent}@${t.getAttribute('x')}`).join())
      const ticks0 = await range()
      await page.evaluate(() => { window.longTasks = [] })
      // two fingers spread apart (zoom in), then one dragged left (pan)
      await f.down([at(0.4, 0.5), at(0.6, 0.5)])
      await f.slide([at(0.4, 0.5), at(0.6, 0.5)], [at(0.2, 0.5), at(0.8, 0.5)])
      await f.up()
      await page.waitForTimeout(100)
      await f.down([at(0.7, 0.4)])
      await f.slide([at(0.7, 0.4)], [at(0.3, 0.4)])
      await f.up()
      await page.waitForTimeout(100)
      // a long press, then a drag, under the loupe
      await f.down([at(0.5, 0.5)])
      await page.waitForTimeout(500)
      await f.slide([at(0.5, 0.5)], [at(0.6, 0.6)])
      const shown = await loupe(page, id)
      await f.up()
      await page.waitForTimeout(300)
      const { calls: c, painted } = await state(page, id, before)
      // (tasks over 100ms: twice a frame's 50ms budget. CI's runner draws canvases in software, its frames here about
      // 50ms (a laptop's, 8), so a frame can pass 50ms there; work that grows with the million cells takes far longer)
      const longTasks = (await page.evaluate(() => window.longTasks!)).filter(ms => ms > 100)
      expect({ moved: (await range()) !== ticks0, longTasks, loupe: shown, painted, putImageData: c.putImageData, fillRect: c.fillRect, encoded: c.toBlob + c.toDataURL }).toEqual({
        moved: true, longTasks: [], loupe: { alpha: 255, sharp: true }, painted: 255, putImageData: 0, fillRect: 0, encoded: 0,
      })
    })
  }
})
