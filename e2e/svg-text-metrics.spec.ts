/**
 * Text drawn as wide as it was measured: each label's length as Chrome draws it (`getComputedTextLength`) is what
 * canvas `measureText` gives for its string and font, as `canvasMeasureText` measures it (`geometricPrecision`), to
 * 0.05px. The layout places everything by those widths. Chrome on Linux at 1× hints SVG text unless told not to,
 * rounding each glyph's advance: CI saw a legend label run 2.67px past its width, into a pole beside it. Texts in one
 * run (no `<tspan>`s, which are measured apart).
 */
import { test, expect } from '@playwright/test'

const cases = [
  { name: "a plot's legend row", url: '/svg-interact.html?fixture=dock&backend=svg', sel: '[data-plot="dock"][data-backend="svg"] .pltly-legend-item text' },
  { name: 'a strip legend, its poles bent', url: '/svg-interact.html?fixture=legend-at-x-bent&backend=svg', sel: '[data-plot="legend-at-x-bent"][data-backend="svg"] .pltly-legend-item text' },
  { name: "a donut's legend and labels", url: '/pie.html?q=pie-donut', sel: '[data-name="pie-donut"] :is(.pltly-pie-legend-row, .pltly-pie-label) text' },
]

for (const { name, url, sel } of cases) {
  test(`${name}: drawn as wide as measured`, async ({ page }) => {
    await page.goto(url)
    await page.locator(sel).first().waitFor()
    const texts = await page.locator(sel).evaluateAll(els => {
      const ctx = document.createElement('canvas').getContext('2d')!
      ctx.textRendering = 'geometricPrecision'
      return (els as SVGTextElement[]).filter(t => !t.querySelector('tspan') && t.textContent).map(t => {
        const cs = getComputedStyle(t)
        ctx.font = `normal normal ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
        const [drawn, measured] = [t.getComputedTextLength(), ctx.measureText(t.textContent!).width]
        return { text: t.textContent!, off: Math.abs(drawn - measured) > 0.05 ? [Math.round(drawn * 100) / 100, Math.round(measured * 100) / 100] : null }
      })
    })
    // (some, each drawn as measured)
    expect(texts.length).toBeGreaterThan(2)
    expect(texts.filter(t => t.off)).toEqual([])
  })
}
