/**
 * `<Plot>`'s default x ticks on both backends (`demo/fit-ticks.html`): year and date axes that set no ticks get as
 * many labels as fit the plot area, unrotated, re-fit after a zoom or pan, and hover labels keep the full value.
 */
import { test, expect, type Page } from '@playwright/test'

type Backend = 'plotly' | 'svg'

const PLOT_AREA = { plotly: '.nsewdrag', svg: '.pltly-plot-bg' }

const ticks = (page: Page, b: Backend) => page.evaluate(b => Array.from(
  document.querySelectorAll(`[data-plot="${b}"] ${b === 'plotly' ? '.xtick > text' : '.pltly-xaxis text'}`),
  t => t.textContent,
).join(' '), b)

async function open(page: Page, backend: Backend, params: string) {
  await page.goto(`/fit-ticks.html?backend=${backend}&${params}`)
  await page.locator(`[data-plot="${backend}"] ${PLOT_AREA[backend]}`).first().waitFor()
}

async function plotArea(page: Page, b: Backend) {
  return (await page.locator(`[data-plot="${b}"] ${PLOT_AREA[b]}`).first().boundingBox())!
}

/** Drag across the plot area, from fraction `from` of its width to `to`, at mid-height. */
async function drag(page: Page, b: Backend, from: number, to: number) {
  const { x, y, width, height } = await plotArea(page, b)
  await page.mouse.move(x + width * from, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(x + width * to, y + height / 2 + 1, { steps: 10 })
  await page.mouse.up()
}

const frames = (page: Page) => page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))))

const EVERY_2ND = "'02 '04 '06 '08 '10 '12 '14 '16 '18 '20 '22 '24 '26"

for (const backend of ['plotly', 'svg'] as const) {
  test(`${backend}: as many labels as fit, on year and date axes`, async ({ page }) => {
    await open(page, backend, 'w=600')
    // 550px of plot area for 26 years
    await expect.poll(() => ticks(page, backend)).toBe(EVERY_2ND)
    await page.locator('input[type=range]').fill('330')
    await expect.poll(() => ticks(page, backend)).toBe("'05 '10 '15 '20 '25")
    await page.getByRole('button', { name: 'months' }).click()
    await expect.poll(() => ticks(page, backend)).toBe("Jan '24 Jul Jan '25 Jul")
    // monthly lines over 32 years: the full year at the start and at the century
    await page.getByRole('button', { name: 'decades' }).click()
    await expect.poll(() => ticks(page, backend)).toBe("1995 2000 '05 '10 '15 '20 '25")
    await page.locator('input[type=range]').fill('600')
    await page.getByRole('button', { name: 'days' }).click()
    await expect.poll(() => ticks(page, backend)).toBe("Jan '24 Feb Mar Apr")
  })

  test(`${backend}: \`fitTicks={false}\` leaves them to plotly`, async ({ page }) => {
    await open(page, backend, 'w=600&fit=0')
    await expect.poll(() => ticks(page, backend)).toBe('2005 2010 2015 2020 2025')
  })

  test(`${backend}: a pan re-fits them to the range shown; a double-click goes back`, async ({ page }) => {
    await open(page, backend, 'w=600&drag=pan')
    await expect.poll(() => ticks(page, backend)).toBe(EVERY_2ND)
    // half the width left: 13 years past the data
    await drag(page, backend, 0.75, 0.25)
    await expect.poll(() => ticks(page, backend)).toBe("'14 '16 '18 '20 '22 '24 '26 '28 '30 '32 '34 '36 '38")
    const { x, y, width, height } = await plotArea(page, backend)
    await page.mouse.dblclick(x + width / 2, y + height / 2)
    await expect.poll(() => ticks(page, backend)).toBe(EVERY_2ND)
  })
}

test('plotly: a zoom re-fits them, and keeps its range as they redraw', async ({ page }) => {
  await open(page, 'plotly', 'w=600&drag=zoom')
  await expect.poll(() => ticks(page, 'plotly')).toBe(EVERY_2ND)
  await drag(page, 'plotly', 0.3, 0.55)
  await expect.poll(() => ticks(page, 'plotly')).toBe("'09 '10 '11 '12 '13 '14")
  const range = () => page.evaluate(() => {
    const gd = document.querySelector('[data-plot="plotly"] .js-plotly-plot') as unknown as { _fullLayout: { xaxis: { range: number[] } } }
    return gd._fullLayout.xaxis.range.map(v => Math.round(v * 10) / 10)
  })
  expect(await range()).toEqual([2008.3, 2014.8])
  const { x, y, width, height } = await plotArea(page, 'plotly')
  await page.mouse.dblclick(x + width / 2, y + height / 2)
  await expect.poll(() => ticks(page, 'plotly')).toBe(EVERY_2ND)
  expect(await range()).toEqual([2000.5, 2026.5])
})

for (const backend of ['plotly', 'svg'] as const) {
  test(`${backend}: zoomed under two months, the dates' own ticks (days, weeks), and the range stays`, async ({ page }) => {
    await open(page, backend, 'x=days&w=600&drag=zoom')
    await expect.poll(() => ticks(page, backend)).toBe("Jan '24 Feb Mar Apr")
    // about 5 weeks of the 4 months: a tick a week, the year under the first
    await drag(page, backend, 0.3, 0.6)
    await expect.poll(() => ticks(page, backend)).toBe('Feb 112024 Feb 18 Feb 25 Mar 3 Mar 10')
    if (backend === 'plotly') {
      const range = await page.evaluate(() => {
        const gd = document.querySelector('[data-plot="plotly"] .js-plotly-plot') as unknown as { _fullLayout: { xaxis: { range: string[] } } }
        return gd._fullLayout.xaxis.range.map(v => v.slice(0, 10))
      })
      expect(range).toEqual(['2024-02-05', '2024-03-12'])
    }
    await frames(page)
    expect(await ticks(page, backend)).toBe('Feb 112024 Feb 18 Feb 25 Mar 3 Mar 10')
  })

  test(`${backend}: zoomed under two months, the hover keeps the data's format (a month's, not a day's)`, async ({ page }) => {
    await open(page, backend, 'x=months&w=600&drag=zoom')
    const MONTHS = "Jan '24 Mar May Jul Sep Nov Jan '25 Mar May Jul Sep Nov"
    await expect.poll(() => ticks(page, backend)).toBe(MONTHS)
    // about a month and a half of the 2 years
    await drag(page, backend, 0.48, 0.54)
    // (the SVG backend follows the fork, plotly 3.3.1: no step finer than stacked bars' spacing, 28 days from the first;
    // stock 2.35.3 forces that for grouped bars only)
    await expect.poll(() => ticks(page, backend)).toBe(backend === 'svg' ? 'Dec 22024 Dec 30' : 'Dec 82024 Dec 15 Dec 22 Dec 29 Jan 52025 Jan 12')
    const { x, y, width, height } = await plotArea(page, backend)
    await page.mouse.move(x + width / 2, y + height / 2)
    const unified = page.locator(`[data-plot="${backend}"] ${backend === 'svg' ? '.pltly-hover-unified' : '.hoverlayer .legend'}`)
    await expect(unified).toHaveCount(1)
    expect((await unified.locator('text').allTextContents()).map(s => s.trim()).filter(Boolean)[0]).toBe('Jan 2025')
  })
}
