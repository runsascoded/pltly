import { test, expect, type Page } from '@playwright/test'

// Both backends must render without a `ResizeObserver` callback. Background
// (hidden) tabs don't run rendering updates, so RO never fires there until
// the tab is shown; the plotly backend's `useContainerWidth` seeds its size
// synchronously for exactly this reason. Stub RO to never fire (the
// hidden-tab condition, deterministically) and require each backend to draw.

async function openWithInertResizeObserver(page: Page, backend: 'plotly' | 'svg') {
  await page.addInitScript(() => {
    (window as any).ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  })
  await page.goto(`/svg-interact.html?fixture=default-fade&backend=${backend}`)
}

/** Legend entries drawn by each backend (a proxy for "the plot rendered"). */
async function legendTexts(page: Page, backend: 'plotly' | 'svg'): Promise<string[]> {
  const sel = backend === 'plotly' ? '.legend .traces' : '.pltly-legend-item'
  return page.locator(`[data-plot="default-fade"][data-backend="${backend}"] ${sel}`).allTextContents()
}

for (const backend of ['plotly', 'svg'] as const) {
  test(`${backend} backend renders without a ResizeObserver callback (hidden tab)`, async ({ page }) => {
    await openWithInertResizeObserver(page, backend)
    await expect.poll(async () => (await legendTexts(page, backend)).map(s => s.trim())).toEqual(['A', 'B', 'C'])
  })
}
