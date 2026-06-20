// "0 Plotly.react per legend hover" invariant for the default `soloMode:
// 'fade'` (the mode every consumer uses unless they explicitly opted into
// 'hide'). Hover-driven fade/solo dispatches must go through
// `Plotly.restyle` only — NEVER trigger a full `Plotly.react` re-plot,
// which (a) is multiple OoM slower and (b) resets opacities/styles to
// defaults, causing visible flicker as `applyFadeSolo` re-fades after each
// react.
//
// The bug this guards against: `mergedLayout`'s useMemo included
// `activeTrace` in its dep list (only meaningful in 'hide' mode), and
// `bindEvents`/`afterRender` useCallbacks included downstream callbacks
// (`applyAxisFade`, `raiseActiveTrace`) whose identity flipped per
// `activeTrace` change. Together they made the main `Plotly.react` effect
// fire per legend-hover in fade mode too, visible in tomat's
// `train-mg-kl-bin5-fs-tpu` dashboard as flicker + partial fades.

import { test, expect, type Page, type Locator } from '@playwright/test'

const FIXTURE = 'shadow-fade'  // uses default soloMode='fade'

const card = (page: Page): Locator => page.locator(`[data-plot="${FIXTURE}"]`)

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { (window as any).__PLTLY_TEST__ = true })
  await page.goto('/')
  await page.waitForSelector(`[data-plot="${FIXTURE}"] .scatterlayer .trace`)
  await page.waitForTimeout(100)
})

async function hoverLegend(page: Page, name: string): Promise<void> {
  await page.evaluate(({ fixture, target }) => {
    const items = document.querySelectorAll(`[data-plot="${fixture}"] .legendtext`)
    let el: Element | null = null
    items.forEach(e => { if ((e.textContent || '').trim() === target) el = e })
    if (!el) throw new Error(`legend item ${target} not found`)
    el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, cancelable: true, view: window }))
  }, { fixture: FIXTURE, target: name })
}

async function unhoverAll(page: Page): Promise<void> {
  await page.evaluate(({ fixture }) => {
    document.querySelectorAll(`[data-plot="${fixture}"] .legend .traces`)
      .forEach(t => t.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })))
  }, { fixture: FIXTURE })
}

test('fade mode: legend hover → zero Plotly.react (restyle-only path)', async ({ page }) => {
  await page.evaluate(() => { (window as any).__pltlyReacts = 0 })

  await hoverLegend(page, 'C')
  await page.waitForTimeout(300)

  const reacts = await page.evaluate(() => (window as any).__pltlyReacts as number)
  expect(reacts).toBe(0)
})

test('fade mode: hover B → C → zero Plotly.react across transitions', async ({ page }) => {
  await hoverLegend(page, 'B')
  await page.waitForTimeout(150)
  await page.evaluate(() => { (window as any).__pltlyReacts = 0 })

  await unhoverAll(page)
  await hoverLegend(page, 'C')
  await page.waitForTimeout(300)

  const reacts = await page.evaluate(() => (window as any).__pltlyReacts as number)
  expect(reacts).toBe(0)
})

test('fade mode: hover sweep across all LIs → zero Plotly.react', async ({ page }) => {
  await page.evaluate(() => { (window as any).__pltlyReacts = 0 })

  // Hover each visible LI in sequence with unhover-between to drain debounce.
  for (const name of ['B', 'C', 'B', 'C']) {
    await unhoverAll(page)
    await hoverLegend(page, name)
    await page.waitForTimeout(80)
  }
  await page.waitForTimeout(200)

  const reacts = await page.evaluate(() => (window as any).__pltlyReacts as number)
  expect(reacts).toBe(0)
})
