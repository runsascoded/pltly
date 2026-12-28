/**
 * A by-month plot's means (`demo/means.html`; `specs/done/mean-picker.md`): `withMeans`' hover rows on both
 * backends, a trailing window counting the years before the first shown, the lines mode's mean line, and the picker
 * (`meanToggleOptions`) kept in the URL (`meanParam`). And the unified box's background in a dark theme
 * (`themedHoverLabel`).
 */
import { test, expect, type Page } from '@playwright/test'

type Backend = 'plotly' | 'svg'

const SEL = {
  plotly: { bar: '.bars .point > path', area: '.nsewdrag', unified: '.hoverlayer .legend' },
  svg: { bar: '.pltly-bars rect', area: '.pltly-plot-bg', unified: '.pltly-hover-unified' },
}

const FIVE = [
  '2021 : 45 (5-yr avg 47.4)',
  '2022 : 54 (5-yr avg 49.6)',
  '2023 : 46 (5-yr avg 48.4)',
  '2024 : 55 (5-yr avg 50.6)',
  '2025 : 64 (5-yr avg 52.8)',
  '2026 : 56 (5-yr avg 55.0)',
]

/** The unified hover box's lines, over January: its first bar's middle, or (lines) the plot area's left edge. */
async function january(page: Page, backend: Backend, lines = false): Promise<string[]> {
  const root = page.locator(`[data-plot="${backend}"]`)
  const target = root.locator(lines ? SEL[backend].area : SEL[backend].bar).first()
  await target.waitFor()
  const b = (await target.boundingBox())!
  await page.mouse.move(b.x + (lines ? 2 : b.width / 2), b.y + b.height / 2)
  const unified = root.locator(SEL[backend].unified)
  await expect(unified).toHaveCount(1)
  return (await unified.locator('text').allTextContents()).map(s => s.trim()).filter(Boolean)
}

for (const backend of ['plotly', 'svg'] as const) {
  test.describe(backend, () => {
    test("a 5-year window: each year's row its trailing mean, the 4 years before 2021 counted", async ({ page }) => {
      await page.goto(`/means.html?ma=5&backend=${backend}`)
      expect(await january(page, backend)).toEqual(['Jan', ...FIVE])
    })

    test('from 2016: the years without 4 before them have no mean; the rest are unchanged', async ({ page }) => {
      await page.goto(`/means.html?ma=5&from=2016&backend=${backend}`)
      expect(await january(page, backend)).toEqual(['Jan', '2016 : 34', '2017 : 43', '2018 : 52', '2019 : 44 (5-yr avg 43.0)', '2020 : 53 (5-yr avg 45.2)', ...FIVE])
    })

    test("the unified box on the theme's background, dark or light (`themedHoverLabel`; plotly: white over a transparent paper)", async ({ page }) => {
      const fills: string[] = []
      for (const theme of ['dark', 'light']) {
        await page.goto(`/means.html?ma=5&backend=${backend}&theme=${theme}`)
        await january(page, backend)
        const box = page.locator(`[data-plot="${backend}"] ${SEL[backend].unified} ${backend === 'plotly' ? 'rect.bg' : 'rect'}`).first()
        fills.push(await box.evaluate(r => getComputedStyle(r).fill))
      }
      // DARK_THEME.bg, LIGHT_THEME.bg
      expect(fills).toEqual(['rgb(26, 26, 46)', 'rgb(255, 255, 255)'])
    })

    test("lines: a row for the latest 5 years' mean", async ({ page }) => {
      await page.goto(`/means.html?ma=5&m=l&backend=${backend}`)
      expect(await january(page, backend, true)).toEqual(['Jan', ...FIVE, '5-yr avg : 55.0'])
    })
  })
}

test('the picker (svg): its mode in the URL, the lines and hover title following it', async ({ page }) => {
  await page.goto('/means.html?backend=svg')
  const lines = page.locator('[data-plot="svg"] .pltly-groupmeans path')
  const pressed = () => page.locator('[aria-label="means"] button[aria-pressed="true"]').allTextContents()
  const ma = () => new URL(page.url()).searchParams.get('ma')
  // the default: each month's mean over the years shown; an underlay and a line each
  expect([await pressed(), ma()]).toEqual([['All yrs'], null])
  await expect(lines).toHaveCount(24)
  expect(await january(page, 'svg')).toEqual(['Jan · avg 53.3', '2021 : 45', '2022 : 54', '2023 : 46', '2024 : 55', '2025 : 64', '2026 : 56'])

  await page.getByRole('button', { name: '5 yr' }).click()
  expect([await pressed(), ma()]).toEqual([['5 yr'], '5'])
  // each month: a segment between each year's means (5), but 4 in Oct–Dec ('26 has none), an underlay and a line each
  await expect(lines).toHaveCount(2 * (9 * 5 + 3 * 4))
  expect(await january(page, 'svg')).toEqual(['Jan', ...FIVE])

  await page.getByRole('button', { name: 'Off' }).click()
  expect([await pressed(), ma()]).toEqual([['Off'], '0'])
  await expect(lines).toHaveCount(0)

  await page.getByRole('button', { name: 'All yrs' }).click()
  expect([await pressed(), ma()]).toEqual([['All yrs'], 'a'])
  await expect(lines).toHaveCount(24)
})
