/**
 * A stack's legend and unified hover box list it top-first, as it's drawn, on both backends, with a `legendgroup` per
 * series too (`stackTraceorder`: plotly's default there, `grouped+reversed`, lists one-trace groups bottom-first).
 */
import { test, expect, type Page } from '@playwright/test'

type Backend = 'plotly' | 'svg'
const SEL = {
  plotly: { legend: '.legend .traces .legendtext', bar: '.bars .point > path', unified: '.hoverlayer .legend' },
  svg: { legend: '.pltly-legend-item', bar: '.pltly-bars rect', unified: '.pltly-hover-unified' },
}

/** The legend's items, then the unified box's lines over the first bar (x = 1: A 2, B 1.2, C 1.8) */
async function orders(page: Page, id: string, backend: Backend) {
  await page.goto(`/svg-hover.html?fixture=${id}&backend=${backend}`)
  const root = page.locator(`[data-plot="${id}"][data-backend="${backend}"]`)
  const legend = root.locator(SEL[backend].legend)
  await legend.first().waitFor()
  const items = (await legend.allTextContents()).map(s => s.trim())
  const bar = (await root.locator(SEL[backend].bar).first().boundingBox())!
  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2)
  const unified = root.locator(SEL[backend].unified)
  await expect(unified).toHaveCount(1)
  const rows = (await unified.locator('text').allTextContents()).map(s => s.trim()).filter(Boolean)
  return { items, rows }
}

const TOP_FIRST = { items: ['C', 'B', 'A'], rows: ['1', 'C : 1.8', 'B : 1.2', 'A : 2'] }

for (const backend of ['svg', 'plotly'] as const) {
  test.describe(backend, () => {
    test('stacked bars, a legendgroup per series: legend and hover box top-first', async ({ page }) => {
      expect(await orders(page, 'x-unified-bars-stack-groups', backend)).toEqual(TOP_FIRST)
    })
  })
}
