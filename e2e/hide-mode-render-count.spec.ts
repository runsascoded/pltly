// "1 paint per logical action" invariant for `soloMode: 'hide'` legend
// interactions. A single user gesture (hover/click on a legend item) must
// produce exactly one Plotly mutation total — covering visibility, linked
// traces, axes, etc. — so the chart transitions atomically with no
// intermediate paint frames (no "tiny bars at old wide y-range", no "linked
// trace lags behind visibility update").
//
// Architecture per pltly/specs/react-driven-architecture.md: visibility +
// linked-trace data are baked into `plotData` so the main `Plotly.react`
// effect is the single dispatcher. Counted via the in-source
// `__pltlyReacts` opt-in hook (enabled by `window.__PLTLY_TEST__ = true`),
// since external `Plotly.update` spies are unreliable — Vite's dev
// pipeline hands each `<Plot>` instance its own module-namespace wrapper.

import { test, expect, type Page, type Locator } from '@playwright/test'

const FIXTURE = 'hide-mode-bars-linked'

const card = (page: Page): Locator => page.locator(`[data-plot="${FIXTURE}"]`)
const legendItem = (root: Locator, name: string): Locator =>
  root.locator('.legendtext', { hasText: new RegExp(`^${name}$`) })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { (window as any).__PLTLY_TEST__ = true })
  await page.goto('/')
  await page.waitForSelector(`[data-plot="${FIXTURE}"] .barlayer .trace`)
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

test('hide mode + linkedTraces: legend hover → exactly one Plotly.react', async ({ page }) => {
  await page.evaluate(() => { (window as any).__pltlyReacts = 0 })

  await hoverLegend(page, 'B')
  // Allow any afterplot reapply / linked-trace follow-up that the old
  // multi-effect architecture would have produced.
  await page.waitForTimeout(300)

  const reacts = await page.evaluate(() => (window as any).__pltlyReacts as number)
  expect(reacts).toBe(1)
})

test('hide mode + linkedTraces: hover A → B → exactly one Plotly.react per transition', async ({ page }) => {
  // Prime with A pinned.
  await hoverLegend(page, 'A')
  await page.waitForTimeout(150)
  await page.evaluate(() => { (window as any).__pltlyReacts = 0 })

  await hoverLegend(page, 'B')
  await page.waitForTimeout(300)

  const reacts = await page.evaluate(() => (window as any).__pltlyReacts as number)
  expect(reacts).toBe(1)
})
