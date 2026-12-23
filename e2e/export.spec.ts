// `figureOf` + `toImage` (`pltly/svg/static`): an SVG-backend plot exported as an image, as plotly apps do with
// `Plotly.toImage(gd…)` (ctbk's PlotDownload, awair's chart download).
import { expect, test } from '@playwright/test'

const ID = 'pan-x'

test.beforeEach(async ({ page }) => {
  await page.goto(`/svg-interact.html?fixture=${ID}&backend=svg`)
  await page.locator(`[data-plot="${ID}"] svg.pltly-svg`).waitFor()
})

test('a PNG of the plot as shown, at another size and scale; what the layout leaves unset in its CSS theme colors', async ({ page }) => {
  // a theme's colors, as an app's stylesheet sets them
  await page.evaluate(id => document.querySelector<HTMLElement>(`[data-plot="${id}"]`)!.style.setProperty('--pltly-paper-bg', '#123456'), ID)
  const out = await page.evaluate(async id => {
    // `<Plot>`'s theme sets a transparent background; leave it to the CSS one
    const { url, figure } = await window.exportPlot(id, { format: 'png', width: 300, height: 200, scale: 2 }, { paper_bgcolor: undefined })
    const img = new Image()
    img.src = url
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(img, 0, 0)
    return {
      type: url.slice(0, 22),
      size: [img.naturalWidth, img.naturalHeight],
      corner: [...ctx.getImageData(1, 1, 1, 1).data],
      traces: figure.data.map(t => t.name),
      width: figure.layout.width,
      themeColors: figure.themeColors,
    }
  }, ID)
  expect(out).toEqual({ type: 'data:image/png;base64,', size: [600, 400], corner: [0x12, 0x34, 0x56, 255], traces: ['A', 'B', 'C'], width: 600, themeColors: { paper: '#123456' } })
})

test("an SVG with ctbk's export title: a credit line in a smaller, muted `<span>`", async ({ page }) => {
  const title = {
    text: 'Rides<br><span style="font-size: 15px; color: #666">JC · ctbk.dev</span>',
    x: 0.5, xanchor: 'center', y: 0.97, yanchor: 'top', font: { size: 24, color: '#222' },
  } as const
  const out = await page.evaluate(async ({ id, title }) => {
    const { url } = await window.exportPlot(id, { format: 'svg', width: 1200, height: 630 }, { title, margin: { t: 90 }, paper_bgcolor: '#fff' })
    const doc = new DOMParser().parseFromString(decodeURIComponent(url.slice('data:image/svg+xml,'.length)), 'image/svg+xml')
    const svg = doc.documentElement
    const t = svg.querySelector('text.pltly-title')!
    const span = t.querySelector('tspan.line + tspan.line > tspan')!
    return {
      size: [svg.getAttribute('width'), svg.getAttribute('height')],
      lines: [...t.querySelectorAll('tspan.line')].map(l => l.textContent),
      span: [span.getAttribute('font-size'), span.getAttribute('fill')],
    }
  }, { id: ID, title })
  expect(out).toEqual({ size: ['1200', '630'], lines: ['Rides', 'JC · ctbk.dev'], span: ['15', '#666'] })
})
