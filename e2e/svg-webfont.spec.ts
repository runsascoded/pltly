/**
 * A webfont that loads after a chart's first layout: the chart lays out again in it, its text measured afresh, as if
 * the font had been there from the start (the SVG backend, pies). Inter (the repo's font fixture) stands in for the
 * figures' "Open Sans".
 */
import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const INTER = readFileSync(new URL('../src/svg/fixtures/Inter-400.ttf', import.meta.url)).toString('base64')

/** Inter as "Open Sans": registered before the page loads, or (`late`) loaded once it has drawn, as a webfont would */
const early = (page: Page) => page.addInitScript(data => {
  document.fonts.add(new FontFace('Open Sans', Uint8Array.from(atob(data), c => c.charCodeAt(0))))
}, INTER)
const late = (page: Page) => page.evaluate(async data => {
  const face = new FontFace('Open Sans', `url(data:font/ttf;base64,${data})`)
  document.fonts.add(face)
  await face.load()
  return face.status
}, INTER)

/** Each of the selected elements' page left (px, 1 decimal) */
const lefts = (page: Page, sel: string) => page.locator(sel).evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().left * 10) / 10))

const cases = [
  { name: 'a plot (the SVG backend): its legend row', url: '/svg-interact.html?fixture=dock&backend=svg', sel: '[data-plot="dock"][data-backend="svg"] .pltly-legend-item' },
  { name: 'a donut: its wedges (sized around its legend) and legend rows', url: '/pie.html?q=pie-donut', sel: '[data-name="pie-donut"] :is(.pltly-pie-wedge, .pltly-pie-legend-row)' },
]

for (const { name, url, sel } of cases) {
  test(`${name}, laid out again in a font that loads after it draws`, async ({ page, context }) => {
    await early(page)
    await page.goto(url)
    await page.locator(sel).first().waitFor()
    const inInter = await lefts(page, sel)

    const p = await context.newPage()
    await p.goto(url)
    await p.locator(sel).first().waitFor()
    // (in the platform's fallback font first: elsewhere)
    expect(await lefts(p, sel)).not.toEqual(inInter)
    expect(await late(p)).toEqual('loaded')
    await expect.poll(() => lefts(p, sel)).toEqual(inInter)
  })
}
