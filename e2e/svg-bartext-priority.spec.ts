/**
 * `layout.bartextpriority` (pltly): with `annotationoverlap: 'hide'`, inside bar labels take part, so the stack
 * totals above crashes' crowded bars no longer cover their neighbors' top labels: those labels give way.
 */
import { test, expect, type Page } from '@playwright/test'

interface Box { left: number, right: number, top: number, bottom: number }

/** The shown bar labels' and annotations' boxes, by text. A bar label's box is shrunk by `inset` px each side: the
 *  DOM gives a `<text>`'s line box, while turned labels in thin bars are fitted (and so weighed) by their glyphs'
 *  height (`bartextpad: 'scaled'`), up to ~2.5px less each side. */
async function boxes(page: Page, id: string, inset = 3) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
  const plot = page.locator(`[data-plot="${id}"][data-backend="svg"]`)
  await plot.locator('.pltly-bartext').first().waitFor()
  const rects = (sel: string, d: number) => plot.locator(sel).evaluateAll((els, d) => els.map(el => {
    const r = el.getBoundingClientRect()
    return { text: el.textContent ?? '', box: { left: r.left + d, right: r.right - d, top: r.top + d, bottom: r.bottom - d } }
  }), d)
  return { labels: await rects('.pltly-bartext-inside', inset), totals: await rects('.pltly-annotation-text text', 0) }
}
const overlap = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
const overlaps = ({ labels, totals }: Awaited<ReturnType<typeof boxes>>) =>
  labels.flatMap(l => totals.filter(t => overlap(l.box, t.box)).map(t => `${t.text} over ${l.text}`))

test('the labels a total covers give way to it; the totals stay', async ({ page }) => {
  const plain = await boxes(page, 'crowded-bars')
  const prioritized = await boxes(page, 'crowded-bars-labels')
  // (the fixture's totals do cover labels, without `bartextpriority`)
  expect(overlaps(plain).length).toBeGreaterThan(0)
  expect(overlaps(prioritized)).toEqual([])
  expect(prioritized.totals.map(t => t.text)).toEqual(plain.totals.map(t => t.text))
  // only labels go, never come
  const shown = new Set(plain.labels.map(l => `${l.text}@${Math.round(l.box.left)}`))
  expect(prioritized.labels.filter(l => !shown.has(`${l.text}@${Math.round(l.box.left)}`))).toEqual([])
  expect(prioritized.labels.length).toBeLessThan(plain.labels.length)
})
