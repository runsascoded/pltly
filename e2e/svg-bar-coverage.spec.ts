/**
 * `barLabels` (`pltly/plotly`), drawn by the SVG backend (`specs/bar-label-coverage.md`): `highs`, one label per
 * month over its highest bar; `all`, every bar's, the earlier years' shrinking (`bartextminsize`) and then giving
 * way (`bartextpriority`), so none overlap and the latest year keeps all of its.
 */
import { test, expect, type Page } from '@playwright/test'

interface Label { trace: number, text: string, size: number, box: { left: number, right: number, top: number, bottom: number } }

/** The shown bar labels: trace, text (lines joined by `/`), font px as drawn, and box. */
async function labels(page: Page, id: string): Promise<Label[]> {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
  const plot = page.locator(`[data-plot="${id}"][data-backend="svg"]`)
  await plot.locator('.pltly-bartext').first().waitFor()
  return plot.locator('.pltly-bartexts').evaluateAll(groups => groups.flatMap(g => [...g.querySelectorAll('.pltly-bartext')].map(el => {
    const r = el.getBoundingClientRect()
    const scale = Number(/scale\(([\d.]+)\)/.exec(el.getAttribute('transform') ?? '')?.[1] ?? 1)
    return {
      trace: Number(g.getAttribute('data-trace')),
      text: [...el.querySelectorAll('tspan.line')].map(t => t.textContent).join('/'),
      size: Math.round(Number(el.getAttribute('font-size')) * scale * 100) / 100,
      box: { left: r.left, right: r.right, top: r.top, bottom: r.bottom },
    }
  })))
}

test('highs: each month\'s highest bar (ties: the later year), its count and year', async ({ page }) => {
  // left to right: Jan … Dec, as `trace:count/year` (trace 0: '18)
  const shown = (await labels(page, 'by-month-highs')).sort((a, b) => a.box.left - b.box.left)
  expect(shown.map(l => `${l.trace}:${l.text}`)).toEqual([
    "0:48/'18", "3:47/'21", "4:52/'22", "5:58/'23", "1:63/'19", "4:65/'22",
    "7:79/'25", "6:67/'24", "2:63/'20", "5:56/'23", "6:52/'24", "7:49/'25",
  ])
})

test('all: no two labels overlap; the earlier years\' shrink, then give way; the latest year keeps all 12', async ({ page }) => {
  const shown = await labels(page, 'by-month-all')
  // (each box shrunk 1px a side: the DOM's line box and the layout's measured one differ by a fraction of a px)
  const inset = (b: Label['box']) => ({ left: b.left + 1, right: b.right - 1, top: b.top + 1, bottom: b.bottom - 1 })
  const overlap = (a: Label['box'], b: Label['box']) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
  const pairs = shown.flatMap((a, j) => shown.slice(j + 1).filter(b => overlap(inset(a.box), inset(b.box))).map(b => `${a.trace}:${a.text} × ${b.trace}:${b.text}`))
  expect(pairs).toEqual([])
  const latest = shown.filter(l => l.trace === 25)
  expect([latest.length, ...new Set(latest.map(l => l.size))]).toEqual([12, 9])
  const sizes = shown.map(l => l.size)
  expect([Math.min(...sizes) >= 7, sizes.some(s => s < 9), shown.length < 26 * 12]).toEqual([true, true, true])
})

test("labels draw over the months' mean lines (`layout.groupmeans`, `bartextlayer: 'above'`)", async ({ page }) => {
  for (const id of ['by-month-highs', 'by-month-all']) {
    await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
    const plot = page.locator(`[data-plot="${id}"][data-backend="svg"]`)
    await plot.locator('.pltly-bartext').first().waitFor()
    // per label: painted after the mean lines (`Node.DOCUMENT_POSITION_FOLLOWING`), and how many lines those are
    const after = await plot.evaluate(p => {
      const lines = p.querySelector('.pltly-groupmeans')!
      return [lines.querySelectorAll('path').length, [...new Set([...p.querySelectorAll('.pltly-bartext')].map(l => Boolean(lines.compareDocumentPosition(l) & 4)))]]
    })
    expect(after).toEqual([24, [true]])
  }
})
