/**
 * A pinned legend item looks pinned (a box behind it, `.pltly-legend-pin`, and `pltly-legend-item--pinned`), and a
 * hovered one doesn't: crashes' review (`specs/done/crashes-plot-polish.md` §2).
 */
import { test, expect, type Page } from '@playwright/test'

const plot = '[data-plot="default-fade"][data-backend="svg"]'

/** The pinned items' names, and how many pin boxes are drawn. */
const state = (page: Page) => page.locator(plot).evaluate(el => ({
  pinned: [...el.querySelectorAll('.pltly-legend-item--pinned')].map(g => g.getAttribute('data-name')),
  boxes: el.querySelectorAll('.pltly-legend-pin').length,
}))
const item = (page: Page, name: string) => page.locator(`${plot} .pltly-legend-item[data-name="${name}"] .pltly-legend-hit`)

test('click pins (a box behind the item); hovering another leaves it on the pinned one; a click elsewhere unpins', async ({ page }) => {
  await page.goto('/svg-interact.html?fixture=default-fade&backend=svg')
  await item(page, 'B').waitFor()
  expect(await state(page)).toEqual({ pinned: [], boxes: 0 })
  await item(page, 'C').hover()
  expect(await state(page)).toEqual({ pinned: [], boxes: 0 })
  await item(page, 'B').click()
  expect(await state(page)).toEqual({ pinned: ['B'], boxes: 1 })
  await item(page, 'C').hover()
  expect(await state(page)).toEqual({ pinned: ['B'], boxes: 1 })
  await page.locator('h1').click()
  expect(await state(page)).toEqual({ pinned: [], boxes: 0 })
})
