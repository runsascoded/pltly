import { test, expect, type Page } from '@playwright/test'

// `onError` (demo/src/interact-fixtures.ts `on-error`): props the SVG backend can't draw, then can, in turn. Each
// failure goes to `onError` once, and an empty box the plot's size stands in for it, while the rest of the page
// stays up. The demo app re-renders on each `onError` (its log), with `data` written inline: the plot retries, and
// the same failure mustn't be reported (and re-render the app) again. (React's dev build reports render errors to
// `window` even when a boundary catches them, so the page's `error` events aren't a check here; its `<h1>` is.)

const ID = 'on-error'
const ERROR_Y = 'UnsupportedFeatureError: scatter.error_y'
const DOUBLE_CLICK = 'UnsupportedFeatureError: <SvgBackend> onDoubleClick'

const errorLog = (page: Page, backend: 'plotly' | 'svg') =>
  page.evaluate(key => window.errorLogs[key] ?? [], `${ID}:${backend}`)

for (const backend of ['plotly', 'svg'] as const) {
  test(`\`onError\` gets each failure once; an empty box stands in for the plot (${backend})`, async ({ page }) => {
    await page.goto(`/svg-interact.html?fixture=${ID}&backend=${backend}`)
    const plot = page.locator(`[data-plot="${ID}"][data-backend="${backend}"]`)
    const frame = plot.locator('[data-pltly-error]')
    const legend = plot.locator(backend === 'plotly' ? '.legend .traces' : '.pltly-legend-item')
    const next = page.locator('button.next')
    /** After each step: what the plot shows (its legend, or the failure and which boundary caught it: `<SvgPlot>`'s
     *  box has the plot's class, `<SvgBackend>`'s none), and `onError`'s calls so far. */
    const shown = async () => {
      await page.waitForTimeout(100)
      const error = await frame.count() ? { message: await frame.getAttribute('data-pltly-error'), by: await frame.getAttribute('class') } : null
      return { legend: (await legend.allTextContents()).map(s => s.trim()), error, log: await errorLog(page, backend) }
    }
    if (backend === 'plotly') {
      // draws every step: `error_y`, and `onDoubleClick`, are plotly's
      for (let n = 0; n < 4; n++) {
        await expect(legend).toHaveCount(1)
        expect(await shown()).toEqual({ legend: ['A'], error: null, log: [] })
        await next.click()
      }
    } else {
      await expect(frame).toHaveCount(1)
      expect(await shown()).toEqual({ legend: [], error: { message: ERROR_Y, by: 'pltly-svg-plot' }, log: [ERROR_Y] })
      // the box is the plot's size
      const box = await frame.boundingBox()
      await next.click()
      await expect(legend).toHaveCount(1)
      expect(await shown()).toEqual({ legend: ['A'], error: null, log: [ERROR_Y] })
      const svg = await plot.locator('svg.pltly-svg').boundingBox()
      expect([box?.width, box?.height]).toEqual([svg?.width, svg?.height])
      // an unsupported prop: `<SvgBackend>`'s own failure
      await next.click()
      await expect(frame).toHaveCount(1)
      expect(await shown()).toEqual({ legend: [], error: { message: DOUBLE_CLICK, by: null }, log: [ERROR_Y, DOUBLE_CLICK] })
      await next.click()
      await expect(legend).toHaveCount(1)
      expect(await shown()).toEqual({ legend: ['A'], error: null, log: [ERROR_Y, DOUBLE_CLICK] })
      // the first failure again: reported again, since the plot drew in between
      await next.click()
      await expect(frame).toHaveCount(1)
      expect(await shown()).toEqual({ legend: [], error: { message: ERROR_Y, by: 'pltly-svg-plot' }, log: [ERROR_Y, DOUBLE_CLICK, ERROR_Y] })
    }
    await expect(page.locator('h1')).toHaveCount(1)
  })
}
