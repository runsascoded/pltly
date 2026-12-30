/**
 * How a heatmap draws (`HeatmapLayers`). On a live canvas: painted in a millisecond or so whenever it moves, never
 * encoded (crashes' /days: an image encoded after each pan, seconds on a phone, left the cells behind the axes). With
 * the loupe, whose `<use>` of the marks can't copy a canvas's pixels, as an image encoded off the main thread
 * (`toBlob`), once a pan or zoom holds still; until the image for where the cells are now is ready, a canvas draws them.
 * Encodes are counted, and held back, to see what shows meanwhile.
 */
import { test, expect, type Page } from '@playwright/test'

declare global {
  interface Window { encodes: number }
}

const root = (id: string) => `[data-plot="${id}"][data-backend="svg"]`

/** Each `toBlob` counted (`window.encodes`), and held back `ms` */
const slowEncode = (page: Page, ms: number) => page.addInitScript(ms => {
  const toBlob = HTMLCanvasElement.prototype.toBlob
  window.encodes = 0
  HTMLCanvasElement.prototype.toBlob = function (this: HTMLCanvasElement, ...args: Parameters<HTMLCanvasElement['toBlob']>) {
    window.encodes++
    setTimeout(() => toBlob.apply(this, args), ms)
  }
}, ms)

/** The canvas of a `kind` (its middle pixel's alpha: painted, 255), the images' hrefs, whether what shows spans the
 *  plot area (whole px: the cells' box, rounded out), and the encodes so far */
const state = (page: Page, id: string, kind: 'canvas' | 'pending') => page.evaluate(([root, kind]) => {
  const r = document.querySelector(root)!
  const fo = r.querySelector(`foreignObject.pltly-heatmap-${kind}`) as SVGForeignObjectElement | null
  const canvas = (fo?.querySelector('canvas') ?? null) as HTMLCanvasElement | null
  const img = r.querySelector('image.pltly-heatmap') as SVGImageElement | null
  const plot = (r.querySelector('.pltly-plot-bg') as SVGGraphicsElement).getBBox()
  const spans = (e: SVGGraphicsElement | null) => {
    const b = e?.getBBox()
    return !!b && Math.abs(b.x - plot.x) < 1 && Math.abs(b.width - plot.width) < 2
  }
  return {
    [kind]: canvas && canvas.getContext('2d')!.getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data[3],
    images: [...r.querySelectorAll('image.pltly-heatmap')].map(i => i.getAttribute('href')!),
    spans: spans(fo ?? img),
    encodes: window.encodes,
  }
}, [root(id), kind] as const)

const plotWidth = (page: Page, id: string) => page.evaluate(root => (document.querySelector(`${root} .pltly-plot-bg`) as SVGGraphicsElement).getBBox().width, root(id))

test('without the loupe, a canvas draws the cells, never encoded; a redraw paints it where they are now', async ({ page }) => {
  const id = 'colorbar-highlight'
  await slowEncode(page, 0)
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
  await page.locator(`${root(id)} .pltly-colorbar`).waitFor()
  await page.waitForTimeout(500)
  const steps = [await state(page, id, 'canvas')]
  const wide = await plotWidth(page, id)
  // (a screen narrower than the chart's 600px: the plot, and its cells, redrawn)
  await page.setViewportSize({ width: 480, height: 800 })
  await expect.poll(() => plotWidth(page, id)).toBeLessThan(wide - 50)
  await page.waitForTimeout(500)
  steps.push(await state(page, id, 'canvas'))
  expect(steps).toEqual([
    { canvas: 255, images: [], spans: true, encodes: 0 },
    { canvas: 255, images: [], spans: true, encodes: 0 },
  ])
})

test.describe('with the loupe (`heatmap-touch-pan`)', () => {
  const id = 'heatmap-touch-pan'

  test('while its first image encodes, a canvas draws the cells; then the image', async ({ page }) => {
    await slowEncode(page, 1000)
    await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
    await page.locator(`${root(id)} .pltly-colorbar`).waitFor()
    expect(await state(page, id, 'pending')).toEqual({ pending: 255, images: [], spans: true, encodes: 0 })
    await expect.poll(async () => { const s = await state(page, id, 'pending'); return { ...s, images: s.images.length } }, { timeout: 4000 }).toEqual({ pending: null, images: 1, spans: true, encodes: 1 })
  })

  test('a redraw draws a canvas where the cells are now, not the last image where they were, until the next image is ready', async ({ page }) => {
    await slowEncode(page, 1000)
    await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
    await page.locator(`${root(id)} image.pltly-heatmap`).waitFor({ timeout: 4000 })
    const [first] = (await state(page, id, 'pending')).images
    const wide = await plotWidth(page, id)
    await page.setViewportSize({ width: 480, height: 800 })
    await expect.poll(() => plotWidth(page, id)).toBeLessThan(wide - 50)
    expect(await state(page, id, 'pending')).toEqual({ pending: 255, images: [], spans: true, encodes: 1 })
    await expect.poll(async () => { const s = await state(page, id, 'pending'); return s.pending === null && s.images.length === 1 && s.images[0] !== first && s.spans && s.encodes === 2 }, { timeout: 4000 }).toBe(true)
  })

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true })

    test('a pan (one finger, sideways) draws a canvas as it goes, and encodes the image once, when it stops', async ({ page }) => {
      await slowEncode(page, 0)
      await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
      await page.locator(`${root(id)} image.pltly-heatmap`).waitFor({ timeout: 4000 })
      await page.locator(root(id)).scrollIntoViewIfNeeded()
      const box = (await page.locator(`${root(id)} .pltly-plot-bg`).boundingBox())!
      const cdp = await page.context().newCDPSession(page)
      const touch = (type: string, points: { x: number, y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) })) })
      const from = { x: box.x + box.width * 0.6, y: box.y + box.height / 2 }
      const before = await state(page, id, 'pending')
      await touch('touchStart', [from])
      const during = []
      for (let i = 1; i <= 10; i++) {
        await touch('touchMove', [{ x: from.x - 6 * i, y: from.y }])
        await page.evaluate(() => new Promise(r => requestAnimationFrame(r)))
        if (i === 5) during.push(await state(page, id, 'pending'))
      }
      await touch('touchEnd', [])
      expect(during.map(s => ({ ...s, encodes: s.encodes - before.encodes }))).toEqual([{ pending: 255, images: [], spans: true, encodes: 0 }])
      await expect.poll(async () => { const s = await state(page, id, 'pending'); return { ...s, images: s.images.length, encodes: s.encodes - before.encodes } }, { timeout: 4000 }).toEqual({ pending: null, images: 1, spans: true, encodes: 1 })
    })
  })
})
