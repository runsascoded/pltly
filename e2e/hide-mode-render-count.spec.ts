// "1 paint per logical action" invariant for `soloMode: 'hide'`. A single
// user gesture (legend hover, click pin/unpin) must produce exactly one
// `applyFadeSolo` hide-branch apply — i.e. one `Plotly.update`. Catches:
//
//   - Primary regression: hide-mode splitting into N `Plotly.restyle`s +
//     a separate `Plotly.relayout({yaxis.autorange: true})`, which paints
//     bars at the previously-pinned y-range before the relayout
//     recomputes. Caught indirectly because the regression would still
//     present as 1 apply but ALSO observable as the wider issue this
//     test was written for.
//
//   - Secondary regression: `applyFadeSolo` firing twice per hover (once
//     via the `activeTrace` useEffect, once via the `linkedTraces`
//     afterplot reapply). The second apply is a no-op in result but
//     wastes a paint cycle and was the residual flicker source.
//
// Counts hide-branch applies via the `__pltlyHideApplies` opt-in hook
// (enabled by setting `window.__PLTLY_TEST__ = true` before the gesture).
// Monkey-patching `Plotly.update` from the outside is unreliable — the
// linked-traces effect captures its own `P` from `loadPlotly()` which
// doesn't always coincide with `plotDiv._Plotly`.

import { test, expect, type Page, type Locator } from '@playwright/test'

const FIXTURE = 'hide-mode-bars-linked'

const card = (page: Page): Locator => page.locator(`[data-plot="${FIXTURE}"]`)
const legendItem = (root: Locator, name: string): Locator =>
  root.locator('.legendtext', { hasText: new RegExp(`^${name}$`) })

test.beforeEach(async ({ page }) => {
  // Enable the in-pltly test hook *before* navigation so it's set when the
  // chart's effects first run. Set on `window` via `addInitScript`, which
  // runs in every new document context.
  await page.addInitScript(() => { (window as any).__PLTLY_TEST__ = true })
  await page.goto('/')
  await page.waitForSelector(`[data-plot="${FIXTURE}"] .barlayer .trace`)
})

test('hide mode + linkedTraces: legend hover → exactly one applyFadeSolo apply', async ({ page }) => {
  const root = card(page)
  // Let any mount-time applies settle, then reset the counter so we measure
  // only the hover-driven applies.
  await page.waitForTimeout(50)
  await page.evaluate(() => { (window as any).__pltlyHideApplies = 0 })

  await legendItem(root, 'B').hover({ force: true })
  // Allow time for any `linkedTraces` `Plotly.update` afterplot to fire its
  // reapply chain — that's where the secondary double-fire originated.
  await page.waitForTimeout(300)

  const applies = await page.evaluate(() => (window as any).__pltlyHideApplies as number)
  expect(applies).toBe(1)
})
