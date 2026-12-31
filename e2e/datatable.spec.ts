/**
 * `datatable` (`specs/data-table.md`), on both backends: under crashes' NJ crashes by severity, a "Table" toggle
 * shows the numbers plotted (a row per year, a column per legend item, the fatal rate with its axis' `%`, a Total over
 * the stack; 2025's projected part, of another name, stays out), scrolling under a sticky header past 15 rows; "CSV"
 * downloads them raw, or (`csv: 'rounded'`) as the table shows them. Neither button unpins the pinned trace.
 * `onOpenChange` follows the toggle, and with `open` the app keeps whether the table shows.
 *
 * `useDataTable` (`specs/datatable-placement.md`), on the plot kit's panels: the buttons, as icons, at the right end of
 * a row the page has (wrapping to the right end of the next line when it's full), named "Table" and "CSV", each with a
 * tooltip on hover or a keyboard's focus (a tap leaves none); the table under the plot.
 */
import { readFile } from 'node:fs/promises'
import { test, expect, type Page } from '@playwright/test'

const ID = 'datatable'
type Backend = 'plotly' | 'svg'

// demo/src/interact-fixtures.ts' SEVERITY
const YEARS = Array.from({ length: 16 }, (_, i) => 2010 + i)
const dip = (year: number) => year === 2020 ? 0.8 : 1
const FATAL = YEARS.map((y, i) => Math.round((550 + (i * 37) % 120) * dip(y)))
const INJURY = YEARS.map((y, i) => Math.round((62_000 + (i * 7919) % 23_000) * dip(y)))
const OTHER = YEARS.map((y, i) => Math.round((205_000 + (i * 104_729) % 35_000) * dip(y)))
const TOTAL = YEARS.map((_, i) => FATAL[i] + INJURY[i] + OTHER[i])
const RATE = YEARS.map((_, i) => FATAL[i] / TOTAL[i] * 100)

const COLUMNS = ['Year', 'Fatal', 'Injury', 'Other', 'Fatal rate (%)', 'Total']
const n = (v: number) => v.toLocaleString('en-US')

const root = (backend: Backend) => `[data-plot="${ID}"][data-backend="${backend}"]`
const LEGEND = { plotly: '.legend .traces', svg: '.pltly-legend-item' }

async function open(page: Page, backend: Backend, id = ID) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=${backend}`)
  const plot = `[data-plot="${id}"][data-backend="${backend}"]`
  const panel = page.locator('.panel').filter({ has: page.locator(plot) })
  await panel.locator(`${plot} ${LEGEND[backend]}`).first().waitFor()
  return panel
}
/** `onOpenChange`'s calls */
const opens = (page: Page, id: string, backend: Backend) => page.evaluate(key => window.tableOpenLogs[key] ?? [], `${id}:${backend}`)

for (const backend of ['svg', 'plotly'] as const) {
  test.describe(backend, () => {
    test('"Table" shows the numbers plotted, under a sticky header, scrolling past 15 rows', async ({ page }) => {
      const panel = await open(page, backend)
      const toggle = panel.locator('.pltly-datatable-toggle')
      expect([await toggle.textContent(), await toggle.getAttribute('aria-expanded'), await panel.locator('.pltly-datatable table').count()]).toEqual(['Table', 'false', 0])

      await toggle.click()
      expect([await toggle.textContent(), await toggle.getAttribute('aria-expanded')]).toEqual(['Table', 'true'])
      const table = panel.locator('.pltly-datatable table')
      expect(await table.locator('thead th').allTextContents()).toEqual(COLUMNS)
      expect(await table.locator('tbody tr').evaluateAll(trs => trs.map(tr => [...tr.children].map(c => c.textContent)))).toEqual(
        YEARS.map((y, i) => [`${y}`, n(FATAL[i]), n(INJURY[i]), n(OTHER[i]), RATE[i].toFixed(3), n(TOTAL[i])]),
      )

      // 15 rows show under the header; scrolled to the end, the header stays at the top
      const region = panel.locator('.pltly-datatable-scroll')
      const shown = () => region.evaluate(el => {
        const box = el.getBoundingClientRect()
        const head = el.querySelector('thead th')!.getBoundingClientRect()
        const rows = [...el.querySelectorAll('tbody tr')].map(tr => tr.getBoundingClientRect())
        return {
          // (not under the header)
          rows: rows.filter(r => r.top >= head.bottom - 0.5 && r.bottom <= box.bottom + 0.5).length,
          headTop: Math.round(head.top - box.top),
          last: rows.at(-1)!.bottom <= box.bottom + 0.5,
        }
      })
      expect(await shown()).toEqual({ rows: 15, headTop: 1, last: false })
      await region.evaluate(el => { el.scrollTop = el.scrollHeight })
      expect(await shown()).toEqual({ rows: 15, headTop: 1, last: true })

      await toggle.click()
      expect([await toggle.getAttribute('aria-expanded'), await table.count()]).toEqual(['false', 0])
    })

    test('`onOpenChange` follows the toggle', async ({ page }) => {
      const panel = await open(page, backend)
      const toggle = panel.locator('.pltly-datatable-toggle')
      await toggle.click()
      await expect(panel.locator('.pltly-datatable table')).toHaveCount(1)
      await toggle.click()
      await expect(panel.locator('.pltly-datatable table')).toHaveCount(0)
      expect(await opens(page, ID, backend)).toEqual([true, false])
    })

    test("`open`: the app keeps whether the table shows; its own button shows it, asking nothing; the toggle asks", async ({ page }) => {
      const id = 'datatable-open'
      const panel = await open(page, backend, id)
      const [toggle, table] = [panel.locator('.pltly-datatable-toggle'), panel.locator('.pltly-datatable table')]
      await panel.locator('button.app-table').click()
      await expect(table).toHaveCount(1)
      expect(await toggle.getAttribute('aria-expanded')).toEqual('true')
      await toggle.click()
      await expect(table).toHaveCount(0)
      expect([await toggle.getAttribute('aria-expanded'), await panel.locator('button.app-table').textContent()]).toEqual(['false', 'show the table (the app)'])
      expect(await opens(page, id, backend)).toEqual([false])
    })

    test('"CSV" downloads the raw numbers, named for the chart', async ({ page }) => {
      const panel = await open(page, backend)
      const [download] = await Promise.all([page.waitForEvent('download'), panel.locator('.pltly-datatable-csv').click()])
      expect(download.suggestedFilename()).toEqual('nj-crashes-by-severity.csv')
      expect(await readFile(await download.path(), 'utf8')).toEqual([
        COLUMNS.map(c => c.includes(',') ? `"${c}"` : c).join(','),
        ...YEARS.map((y, i) => [y, FATAL[i], INJURY[i], OTHER[i], RATE[i], TOTAL[i]].join(',')),
      ].join('\n') + '\n')
    })

    test("`csv: 'rounded'`: the numbers as the table shows them, without thousands separators", async ({ page }) => {
      const panel = await open(page, backend)
      await panel.locator('button.next').click()
      const [download] = await Promise.all([page.waitForEvent('download'), panel.locator('.pltly-datatable-csv').click()])
      expect(await readFile(await download.path(), 'utf8')).toEqual([
        COLUMNS.map(c => c.includes(',') ? `"${c}"` : c).join(','),
        ...YEARS.map((y, i) => [y, FATAL[i], INJURY[i], OTHER[i], RATE[i].toFixed(3), TOTAL[i]].join(',')),
      ].join('\n') + '\n')
    })

    test("the buttons keep the pinned trace pinned", async ({ page }) => {
      const panel = await open(page, backend)
      await panel.locator(`${root(backend)} ${LEGEND[backend]}`).filter({ hasText: 'Injury' }).click()
      await page.waitForTimeout(400)
      const last = () => page.evaluate(key => window.interactLogs[key]?.at(-1), `${ID}:${backend}`)
      expect(await last()).toEqual('Injury')
      await panel.locator('.pltly-datatable-toggle').click()
      await Promise.all([page.waitForEvent('download'), panel.locator('.pltly-datatable-csv').click()])
      await panel.locator('.pltly-datatable tbody tr').first().click()
      await page.waitForTimeout(400)
      expect(await last()).toEqual('Injury')
    })
  })
}

const KIT = (backend: Backend) => `/plot-kit.html?backend=${backend}`

for (const backend of ['svg', 'plotly'] as const) {
  test.describe(`${backend}: useDataTable`, () => {
    test("icons at the right end of the panel's row, named; a tooltip on hover; the table under the plot", async ({ page }) => {
      await page.goto(KIT(backend))
      const panel = page.locator('.panel')
      await panel.locator(`[data-plot="${backend}"] ${backend === 'svg' ? '.pltly-plot-bg' : '.nsewdrag'}`).first().waitFor()
      const toggle = panel.getByRole('button', { name: 'Table', exact: true })
      const csv = panel.getByRole('button', { name: 'CSV', exact: true })
      const tips = () => panel.locator('.pltly-datatable-tip').allTextContents()
      // the buttons' row is the tag's, and they end at its right; square
      const place = () => page.evaluate(() => {
        const row = document.querySelector('.tag-row')!.getBoundingClientRect()
        const tag = document.querySelector('.tag-row .tag')!.getBoundingClientRect()
        const [t, c] = [...document.querySelectorAll('.pltly-datatable-buttons button')].map(b => b.getBoundingClientRect())
        return {
          sameLine: t.top < tag.bottom && t.bottom > tag.top,
          right: Math.round(row.right - c.right),
          square: [Math.round(t.width), Math.round(t.height)],
          order: t.right <= c.left,
        }
      })
      expect(await place()).toEqual({ sameLine: true, right: 0, square: [21, 21], order: true })
      expect([await toggle.textContent(), await csv.textContent(), await tips()]).toEqual(['', '', []])

      await toggle.hover()
      expect(await tips()).toEqual(['Show the numbers as a table'])
      await csv.hover()
      expect(await tips()).toEqual(['Download the numbers (trips-by-mode-years.csv)'])
      await page.mouse.move(1, 1)
      expect(await tips()).toEqual([])

      // the table opens under the plot; the toggle shows pressed
      const bg = () => toggle.evaluate(b => getComputedStyle(b).backgroundColor)
      const rest = await bg()
      await toggle.click()
      expect(await toggle.getAttribute('aria-expanded')).toEqual('true')
      expect(await bg()).not.toEqual(rest)
      expect(await panel.locator('.pltly-datatable thead th').allTextContents()).toEqual(['Year', 'Subway', 'Rail', 'Bus', 'Bicycle', 'Total'])
      expect(await page.evaluate(b => {
        const plot = document.querySelector(`[data-plot="${b}"]`)!.getBoundingClientRect()
        return document.querySelector('.pltly-datatable')!.getBoundingClientRect().top >= plot.bottom
      }, backend)).toBe(true)
      await toggle.click()
      expect([await toggle.getAttribute('aria-expanded'), await panel.locator('.pltly-datatable').count()]).toEqual(['false', 0])
    })

    test('a keyboard focus shows the tooltip; a full row wraps them to the right end of its next line', async ({ page }) => {
      await page.goto(`${KIT(backend)}&w=340`)
      const toggle = page.getByRole('button', { name: 'Table', exact: true })
      await toggle.waitFor()
      await toggle.focus()
      await page.keyboard.press('Tab')
      expect(await page.locator('.pltly-datatable-tip').allTextContents()).toEqual(['Download the numbers (trips-by-mode-years.csv)'])
      await page.keyboard.press('Shift+Tab')
      expect(await page.locator('.pltly-datatable-tip').allTextContents()).toEqual(['Show the numbers as a table'])

      // a control (that doesn't wrap, as buttons don't) too wide to share its line
      await page.locator('.tag-row .tag').evaluate((t: HTMLElement) => {
        t.textContent = 'a control wide enough to fill the line, with no room for the buttons beside it'
        t.style.whiteSpace = 'nowrap'
      })
      expect(await page.evaluate(() => {
        const row = document.querySelector('.tag-row')!.getBoundingClientRect()
        const tag = document.querySelector('.tag-row .tag')!.getBoundingClientRect()
        const b = document.querySelector('.pltly-datatable-buttons')!.getBoundingClientRect()
        return { below: b.top >= tag.bottom, right: Math.round(row.right - b.right) }
      })).toEqual({ below: true, right: 0 })
    })
  })
}

test.describe('phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 412, height: 839 } })
  test('a tap opens the table with no tooltip', async ({ page }) => {
    await page.goto(`${KIT('svg')}&w=340`)
    const toggle = page.getByRole('button', { name: 'Table', exact: true })
    await toggle.tap()
    expect([await toggle.getAttribute('aria-expanded'), await page.locator('.pltly-datatable-tip').count(), await page.locator('.pltly-datatable tbody tr').count()]).toEqual(['true', 0, 11])
  })
})
