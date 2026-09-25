import { test, expect, type Page } from '@playwright/test'

// Two `<Plot>`s given the SAME trace objects must not affect each other.
// The plotly backend's `applyFadeSolo` writes restyled attrs (`opacity`, …)
// and its restore bookkeeping (`_pltlyOrigs`) into `gd.data[i]` in place; if
// those were the consumer's objects, a legend hover on one plot leaked into
// every other plot sharing them. With an svg-backend sibling (the chart-by-
// chart migration shape), the leaked `_pltlyOrigs` failed the svg schema and
// crashed the whole React tree. `svg-interact.html` without `backend=`
// renders both backends from the same `fx.props.data`.

type Backend = 'plotly' | 'svg'

async function state(page: Page, backend: Backend) {
  return page.evaluate(b => window.interactState('shadow-multi', b), backend)
}

async function hoverLegend(page: Page, backend: Backend, name: string) {
  const sel = backend === 'plotly' ? '.legend .traces' : '.pltly-legend-item'
  const item = page.locator(`[data-plot="shadow-multi"][data-backend="${backend}"] ${sel}`).filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) })
  await item.hover({ force: true })
  await page.waitForTimeout(300)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/svg-interact.html?fixture=shadow-multi')
  await page.locator('[data-plot="shadow-multi"][data-backend="svg"] .pltly-legend-item').first().waitFor()
  await page.locator('[data-plot="shadow-multi"][data-backend="plotly"] .legend .traces').first().waitFor()
})

for (const backend of ['plotly', 'svg'] as const) {
  test(`hovering the ${backend} plot doesn't mutate the consumer's trace objects`, async ({ page }) => {
    const before = await page.evaluate(() => window.interactDataJson('shadow-multi'))
    await hoverLegend(page, backend, 'TL')
    expect(await page.evaluate(() => window.interactDataJson('shadow-multi'))).toEqual(before)
  })
}

test('hovering the plotly plot, then its svg sibling: the svg plot still renders its own fade', async ({ page }) => {
  await hoverLegend(page, 'plotly', 'TL')
  await hoverLegend(page, 'svg', 'VL')
  // Same gesture on each plot alone gives the same per-trace fade (interaction
  // parity); here the svg plot must show VL's fade, not crash or inherit TL's.
  await page.mouse.move(0, 0)
  await page.waitForTimeout(300)
  const standalone = await page.context().newPage()
  await standalone.goto('/svg-interact.html?fixture=shadow-multi&backend=svg')
  await standalone.locator('[data-plot="shadow-multi"][data-backend="svg"] .pltly-legend-item').first().waitFor()
  await hoverLegend(standalone, 'svg', 'VL')
  const expected = await state(standalone, 'svg')
  await hoverLegend(page, 'svg', 'VL')
  expect(await state(page, 'svg')).toEqual(expected)
})
