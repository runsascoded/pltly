import { test, expect, type Locator, type Page } from '@playwright/test'

// A plot that can't draw (demo/src/interact-fixtures.ts `on-error*`): a box the plot's size says so, while the rest of
// the page stays up. `on-error`: props the SVG backend can't draw, then can, in turn; each failure goes to `onError`
// once. The demo app re-renders on each `onError` (its log), with `data` written inline: the plot retries, and the
// same failure mustn't be reported (and re-render the app) again. `on-error-default`: no `onError`, and
// `errorFallback`; `on-error-throw`: `onError={false}`. (React's dev build reports render errors to `window` even
// when a boundary catches them, so the page's `error` events aren't a check here; its `<h1>` is.)

const ID = 'on-error'
const ERROR_Y = 'UnsupportedFeatureError: scatter.error_y'
const DOUBLE_CLICK = 'UnsupportedFeatureError: <SvgBackend> onDoubleClick'

const errorLog = (page: Page, backend: 'plotly' | 'svg') =>
  page.evaluate(key => window.errorLogs[key] ?? [], `${ID}:${backend}`)

/** The plot's size: the demo's default width, and `baseLayout`'s height. */
const PLOT_SIZE = [600, 220]
/** An element's size, or null while it isn't there (polled: the app re-renders on each `onError`, and in CI both the
 *  error box and the `<svg>` have measured as not there just after they showed). */
const size = async (l: Locator) => { const b = await l.boundingBox(); return b && [b.width, b.height] }

for (const backend of ['plotly', 'svg'] as const) {
  test(`\`onError\` gets each failure once; a box the plot's size stands in for it (${backend})`, async ({ page }) => {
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
      expect(await frame.innerText()).toBe(`This chart couldn't be drawn\n${ERROR_Y}`)
      await expect.poll(() => size(frame)).toEqual(PLOT_SIZE)
      await next.click()
      await expect(legend).toHaveCount(1)
      expect(await shown()).toEqual({ legend: ['A'], error: null, log: [ERROR_Y] })
      await expect.poll(() => size(plot.locator('svg.pltly-svg'))).toEqual(PLOT_SIZE)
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

/** React's (dev) log of an error its boundary caught: the first line of its `console.error`. */
const CAUGHT = 'The above error occurred in the <SvgPlotView> component:'

test("no `onError`: the plot's box says it couldn't be drawn (or shows `errorFallback`), React logs it, and the page stays up", async ({ page }) => {
  const consoleErrors: string[] = []
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text().split('\n')[0]) })
  await page.goto('/svg-interact.html?fixture=on-error-default,default-fade&backend=svg')
  const plot = page.locator('[data-plot="on-error-default"][data-backend="svg"]')
  const frame = plot.locator('[data-pltly-error]')
  const next = page.locator('.panel', { has: plot }).locator('button.next')
  const shown = async () => {
    await page.waitForTimeout(100)
    const error = await frame.count() ? { message: await frame.getAttribute('data-pltly-error'), by: await frame.getAttribute('class'), text: await frame.innerText() } : null
    return { legend: (await plot.locator('.pltly-legend-item').allTextContents()).map(s => s.trim()), error, consoleErrors: [...consoleErrors] }
  }
  await expect(frame).toHaveCount(1)
  expect(await shown()).toEqual({ legend: [], error: { message: ERROR_Y, by: 'pltly-svg-plot', text: `This chart couldn't be drawn\n${ERROR_Y}` }, consoleErrors: [CAUGHT] })
  // the plot beside it draws
  expect(await page.locator('[data-plot="default-fade"][data-backend="svg"] .pltly-legend-item').allTextContents()).toEqual(['A', 'B', 'C'])
  await next.click()
  await expect(frame).toHaveCount(0)
  expect(await shown()).toEqual({ legend: ['A'], error: null, consoleErrors: [CAUGHT] })
  // `errorFallback`: content
  await next.click()
  await expect(frame).toHaveCount(1)
  expect(await shown()).toEqual({ legend: [], error: { message: ERROR_Y, by: 'pltly-svg-plot', text: 'No chart here' }, consoleErrors: [CAUGHT, CAUGHT] })
  // a function of the error (the same `data`: no retry, nor another log)
  await next.click()
  await expect(frame).toHaveText('No chart: scatter.error_y')
  expect(await shown()).toEqual({ legend: [], error: { message: ERROR_Y, by: 'pltly-svg-plot', text: 'No chart: scatter.error_y' }, consoleErrors: [CAUGHT, CAUGHT] })
  await expect(page.locator('h1')).toHaveCount(1)
})

test("`onError={false}`: the error throws, to the app's error boundary", async ({ page }) => {
  await page.goto('/svg-interact.html?fixture=on-error-throw,default-fade&backend=svg')
  const panel = page.locator('.panel', { has: page.locator('[data-plot="on-error-throw"]') })
  await expect(panel.locator('.app-error')).toHaveCount(1)
  expect(await panel.locator('.app-error').innerText()).toBe(`app's error boundary: ${ERROR_Y}`)
  expect(await panel.locator('[data-pltly-error]').count()).toBe(0)
  expect(await page.locator('[data-plot="default-fade"][data-backend="svg"] .pltly-legend-item').allTextContents()).toEqual(['A', 'B', 'C'])
  await expect(page.locator('h1')).toHaveCount(1)
})
