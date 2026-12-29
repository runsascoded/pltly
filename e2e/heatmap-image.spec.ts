/**
 * A heatmap's image (`HeatmapLayers`): encoded off the main thread (`toBlob`). Until its first image is ready, a live
 * canvas draws the cells, so a heatmap that mounts shows at once; a redraw keeps the last image until the next.
 * Each encode is held back here, to see what shows meanwhile.
 */
import { test, expect, type Page } from '@playwright/test'

const id = 'colorbar-highlight'
const root = `[data-plot="${id}"][data-backend="svg"]`

/** Each `toBlob` held back `ms` */
const slowEncode = (page: Page, ms: number) => page.addInitScript(ms => {
  const toBlob = HTMLCanvasElement.prototype.toBlob
  HTMLCanvasElement.prototype.toBlob = function (this: HTMLCanvasElement, ...args: Parameters<HTMLCanvasElement['toBlob']>) {
    setTimeout(() => toBlob.apply(this, args), ms)
  }
}, ms)

/** The pending canvas (its middle pixel's alpha: painted, 255), and the images and their hrefs */
const state = (page: Page) => page.evaluate(root => {
  const r = document.querySelector(root)!
  const canvas = r.querySelector('foreignObject.pltly-heatmap-pending canvas') as HTMLCanvasElement | null
  return {
    pending: canvas && canvas.getContext('2d')!.getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data[3],
    images: [...r.querySelectorAll('image.pltly-heatmap')].map(i => i.getAttribute('href')!),
  }
}, root)

test('while its first image encodes, a canvas draws the cells; then the image', async ({ page }) => {
  await slowEncode(page, 1000)
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
  await page.locator(`${root} .pltly-colorbar`).waitFor()
  expect(await state(page)).toEqual({ pending: 255, images: [] })
  await expect.poll(async () => { const s = await state(page); return { pending: s.pending, images: s.images.length } }, { timeout: 4000 }).toEqual({ pending: null, images: 1 })
})

test('a redraw keeps the last image until the next is ready (no canvas meanwhile)', async ({ page }) => {
  await slowEncode(page, 1000)
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
  await page.locator(`${root} image.pltly-heatmap`).waitFor({ timeout: 4000 })
  const [first] = (await state(page)).images
  const plotWidth = () => page.evaluate(root => (document.querySelector(`${root} .pltly-plot-bg`) as SVGGraphicsElement).getBBox().width, root)
  const wide = await plotWidth()
  // (a screen narrower than the chart's 600px: the plot, and its image, redrawn)
  await page.setViewportSize({ width: 480, height: 800 })
  await expect.poll(plotWidth).toBeLessThan(wide - 50)
  expect(await state(page)).toEqual({ pending: null, images: [first] })
  await expect.poll(async () => { const s = await state(page); return s.pending === null && s.images.length === 1 && s.images[0] !== first }, { timeout: 4000 }).toBe(true)
})
