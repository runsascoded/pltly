/**
 * `<Plot>`'s hover defaults (`specs/hover-defaults-and-dock.md`), on both backends and themes: with no `hovermode`, a
 * unified box on the page's colors (the theme's, on its transparent paper); per-point boxes on the same, bordered in
 * their trace's color; with `hoverlabel.bgcolor: 'trace'`, boxes in their trace's color, with text that passes 4.5:1.
 */
import { test, expect, type Page } from '@playwright/test'
import { contrastRatio } from '../src/core/color'

type Backend = 'plotly' | 'svg'
type Theme = 'light' | 'dark'
const AREA = { plotly: '.nsewdrag', svg: '.pltly-plot-bg' }
const THEME = {
  light: { bg: 'rgb(255, 255, 255)', font: 'rgb(33, 37, 41)' },
  dark: { bg: 'rgb(26, 26, 46)', font: 'rgb(228, 228, 228)' },
}
// demo/src/interact-fixtures.ts' `hoverDefaults` lines
const ORANGE = 'rgb(231, 102, 36)'
const CYAN = 'rgb(23, 190, 207)'
const OLIVE = 'rgb(188, 189, 34)'

async function hoverAt(page: Page, id: string, backend: Backend, theme: Theme) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=${backend}&theme=${theme}`)
  const area = page.locator(`[data-plot="${id}"] ${AREA[backend]}`).first()
  await area.waitFor()
  const box = (await area.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5)
}

/** The unified box: its count, background and text color */
const unified = (page: Page, backend: Backend) => page.evaluate(b => {
  const boxes = [...document.querySelectorAll(b === 'svg' ? '.pltly-hover-unified' : '.hoverlayer .legend')]
  const bg = boxes[0]?.querySelector(b === 'svg' ? 'rect, path' : 'rect.bg')
  const text = boxes[0]?.querySelector('text')
  return { boxes: boxes.length, fill: bg && getComputedStyle(bg).fill, text: text && getComputedStyle(text).fill }
}, backend)

/** Per-point labels, by name: the box's fill and border, the numbers' color */
const points = (page: Page, backend: Backend) => page.evaluate(b => {
  const labels = [...document.querySelectorAll(b === 'svg' ? '.pltly-hover-label' : '.hoverlayer .hovertext')]
  return labels.map(g => {
    const path = g.querySelector(':scope > path')!
    return {
      name: g.querySelector('text.name')?.textContent,
      fill: getComputedStyle(path).fill,
      stroke: getComputedStyle(path).stroke,
      text: getComputedStyle(g.querySelector('text.nums')!).fill,
    }
  }).sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''))
}, backend)

/** The name tags' fills (their opacity in the color, or apart from it) */
const tags = (page: Page, backend: Backend) => page.evaluate(b => {
  const rects = [...document.querySelectorAll(`${b === 'svg' ? '.pltly-hover-label' : '.hoverlayer .hovertext'} > rect`)]
  return [...new Set(rects.map(r => `${getComputedStyle(r).fill} ${getComputedStyle(r).fillOpacity}`))]
}, backend)

for (const backend of ['svg', 'plotly'] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test.describe(`${backend}, ${theme}`, () => {
      test('no `hovermode`: a unified box, on the page\'s colors', async ({ page }) => {
        await hoverAt(page, 'hover-default', backend, theme)
        await expect.poll(() => unified(page, backend)).toEqual({ boxes: 1, fill: THEME[theme].bg, text: THEME[theme].font })
      })

      test("per-point boxes on the page's colors, bordered in their trace's", async ({ page }) => {
        await hoverAt(page, 'hover-point', backend, theme)
        const { bg, font } = THEME[theme]
        await expect.poll(() => points(page, backend)).toEqual([
          { name: 'Crashes', fill: bg, stroke: ORANGE, text: font },
          { name: 'Deaths', fill: bg, stroke: OLIVE, text: font },
          { name: 'Injuries', fill: bg, stroke: CYAN, text: font },
        ])
        // the names' tags: on the page's color too, where it shows through the plot (SVG); plotly's are white (the
        // plot's background, over white), which its `hoverlabel` doesn't reach
        expect(await tags(page, backend)).toEqual([backend === 'svg' ? `${bg.replace('rgb', 'rgba').replace(')', ', 0.8)')} 1` : 'rgb(255, 255, 255) 0.8'])
      })

      test("`hoverlabel.bgcolor: 'trace'`: boxes in their trace's color, text at 4.5:1 or better", async ({ page }) => {
        await hoverAt(page, 'hover-trace', backend, theme)
        // plotly's `contrast()` gives #444 on all three: 2.9:1 on the orange and 4.3:1 on the cyan, where black passes
        const BLACK = 'rgb(0, 0, 0)'
        const DARK = 'rgb(68, 68, 68)'
        const expected = [
          { name: 'Crashes', fill: ORANGE, stroke: DARK, text: BLACK },
          { name: 'Deaths', fill: OLIVE, stroke: DARK, text: DARK },
          { name: 'Injuries', fill: CYAN, stroke: DARK, text: BLACK },
        ]
        await expect.poll(() => points(page, backend)).toEqual(expected)
        expect(expected.map(e => contrastRatio(e.text, e.fill) >= 4.5)).toEqual([true, true, true])
      })
    })
  }
}
