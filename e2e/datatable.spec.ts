/**
 * `datatable` (`specs/data-table.md`), on both backends: under crashes' NJ crashes by severity, a "Table" toggle
 * shows the numbers plotted (a row per year, a column per legend item, the fatal rate with its axis' `%`, a Total over
 * the stack; 2025's projected part, of another name, stays out), scrolling under a sticky header past 15 rows; "CSV"
 * downloads them raw, or (`csv: 'rounded'`) as the table shows them. Neither button unpins the pinned trace.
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

async function open(page: Page, backend: Backend) {
  await page.goto(`/svg-interact.html?fixture=${ID}&backend=${backend}`)
  const panel = page.locator('.panel').filter({ has: page.locator(root(backend)) })
  await panel.locator(`${root(backend)} ${LEGEND[backend]}`).first().waitFor()
  return panel
}

for (const backend of ['svg', 'plotly'] as const) {
  test.describe(backend, () => {
    test('"Table" shows the numbers plotted, under a sticky header, scrolling past 15 rows', async ({ page }) => {
      const panel = await open(page, backend)
      const toggle = panel.locator('.pltly-datatable-toggle')
      expect([await toggle.textContent(), await toggle.getAttribute('aria-expanded'), await panel.locator('.pltly-datatable table').count()]).toEqual(['▸ Table', 'false', 0])

      await toggle.click()
      expect([await toggle.textContent(), await toggle.getAttribute('aria-expanded')]).toEqual(['▾ Table', 'true'])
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
