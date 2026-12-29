/**
 * `constraintextto: 'position'` (specs/bar-text-position-room.md), on the demo's `bar-labels-position` fixture: path's
 * by-month plot, 15 years' bars a month, the active year's values over its bars (`activeStyle`), `uniformtext`
 * `scope: 'trace'`. Its labels may be as wide as a month, less 3px: full size where that fits, all shrunk alike where it
 * doesn't, none overlapping, none past the plot's ends.
 */
import { test, expect, type Page } from '@playwright/test'

const id = 'bar-labels-position'
const root = `[data-plot="${id}"][data-backend="svg"]`

async function open(page: Page, nexts = 0) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
  await page.locator(`${root} .pltly-bartext`).first().waitFor()
  for (let i = 0; i < nexts; i++) await page.locator('.panel').filter({ has: page.locator(root) }).locator('button.next').click()
}

/** The labels as drawn: text, drawn font size (`font-size` × the transform's scale), extent across the plot (from its
 *  left edge), and the plot's width */
const labels = (page: Page) => page.evaluate(root => {
  const r = document.querySelector(root)!
  const plot = r.querySelector('.pltly-plot-bg')!.getBoundingClientRect()
  const svgScale = (r.querySelector('svg') as SVGSVGElement).getScreenCTM()!.a
  const texts = [...r.querySelectorAll('.pltly-bartext')].map(t => {
    const b = t.getBoundingClientRect()
    const scale = +(/scale\(([\d.]+)\)/.exec(t.getAttribute('transform')!)?.[1] ?? 1)
    return { text: t.textContent!, size: +t.getAttribute('font-size')! * scale, left: (b.left - plot.left) / svgScale, right: (b.right - plot.left) / svgScale, top: b.top, bottom: b.bottom }
  })
  return { width: plot.width / svgScale, texts }
}, root)

/** What the labels come to: one size or several (to a tenth), their widest (to a tenth), the gap between neighbors
 *  (the narrowest, to a tenth), and whether all are inside the plot */
async function summary(page: Page) {
  const { width, texts } = await labels(page)
  const r1 = (v: number) => Math.round(v * 10) / 10
  return {
    n: texts.length,
    sizes: [...new Set(texts.map(t => r1(t.size)))],
    widest: r1(Math.max(...texts.map(t => t.right - t.left))),
    slot: r1(width / 12),
    gap: r1(Math.min(...texts.slice(1).map((t, i) => t.left - texts[i].right))),
    inside: texts.every(t => t.left >= -0.5 && t.right <= width + 0.5),
  }
}

test("a desktop: 2016's labels at full size (14px), wider than their bars, none overlapping, all in the plot", async ({ page }) => {
  await open(page)
  const s = await summary(page)
  expect([s.n, s.sizes, s.widest > 30, s.gap > 0, s.inside]).toEqual([12, [14], true, true, true])
})

test("plotly's `'bar'` (\"next\"): shrunk to a quarter of a month", async ({ page }) => {
  await open(page, 1)
  const s = await summary(page)
  // (a 12px bar: 4 characters at 14px are ~39px)
  expect([s.n, s.sizes.length, s.sizes[0] < 6, s.widest <= 12.5]).toEqual([12, 1, true, true])
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 412, height: 900 } })

  test("shrunk alike to a month's width less 3px; none overlapping, all in the plot", async ({ page }) => {
    await open(page)
    const s = await summary(page)
    expect([s.n, s.sizes.length, s.sizes[0] < 14, s.sizes[0] > 6, s.widest <= s.slot - 3 + 0.2, s.gap >= 2.8, s.inside]).toEqual([12, 1, true, true, true, true, true])
  })

  test("2025 (\"next\" twice): its bars right of their months' middles, Dec's at the plot's end; the labels shift in together", async ({ page }) => {
    await open(page, 2)
    const s = await summary(page)
    const { width, texts } = await labels(page)
    expect([texts[0].text, s.sizes.length, Math.abs(width - texts[11].right) < 0.5, s.gap >= 2.8, s.inside]).toEqual(['280k', 1, true, true, true])
  })
})

test("`groupmeans` (\"next\" three times): no month's line runs through its label (each clears it by 4px or more)", async ({ page }) => {
  await open(page, 3)
  // each line's y (page px), by month
  const lineYs = await page.evaluate(root => {
    const r = document.querySelector(root)!
    const svg = r.querySelector('svg') as SVGSVGElement
    const m = svg.getScreenCTM()!
    // (each month: its underlay, then its line; the lines are the second half)
    const paths = [...r.querySelectorAll('.pltly-groupmeans path')]
    return paths.slice(paths.length / 2).map(p => {
      const [, y] = /^M[\d.]+,([\d.]+)/.exec(p.getAttribute('d')!)!
      return m.d * +y + m.f
    })
  }, root)
  const { texts } = await labels(page)
  const svgScale = await page.evaluate(root => (document.querySelector(root)!.querySelector('svg') as SVGSVGElement).getScreenCTM()!.a, root)
  const clear = texts.map((t, k) => Math.round((lineYs[k] - t.bottom) / svgScale) >= 4 || t.top > lineYs[k])
  // (Jan's and Mar's lines were through theirs)
  expect([lineYs.length, clear]).toEqual([12, Array(12).fill(true)])
})
