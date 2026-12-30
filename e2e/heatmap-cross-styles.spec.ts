/**
 * A heatmap's `hovercross` styles, mixed (`HoverCrossStyle`), on the demo's `heatmap-cross-styles`: crashes' /days
 * (days 0–365 along x, 2015–2024 up y, `ygap: 1`), a line under it on y2, and `hovercross: { fade: 0.25, brighten:
 * 0.15, widen: 5, outline: 1 }` (each from the page's URL: `0` turns it off). A hovered (or pinned) cell's column is
 * drawn 5px wider than a day (under 2px), its row 5px taller, both lightened, with rails along them; the column's band
 * down the line's panel widens too.
 */
import { test, expect, type Page } from '@playwright/test'

const id = 'heatmap-cross-styles'
const root = `[data-plot="${id}"][data-backend="svg"]`

async function open(page: Page, params = '') {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg${params}`)
  await page.locator(`${root} .pltly-plot-bg`).first().waitFor()
  await page.locator(root).scrollIntoViewIfNeeded()
}

const r1 = (v: number) => Math.round(v * 10) / 10

/** The heatmap's plot area, a cell's center, and what a cross at a cell should be: its column's and row's cells'
 *  edges (the column 5px wider than a day, the row 5px taller than its cells, which are 1px short of it: `ygap`),
 *  the rails 0.5px outside them, the band's x edges (the day's, 5px wider) */
async function cells(page: Page) {
  const b = (await page.locator(`${root} .pltly-plot-bg[data-subplot="xy"]`).boundingBox())!
  const dw = b.width / 366, rh = b.height / 10
  return {
    at: (day: number, year: number) => ({ x: b.x + (day + 0.5) * dw, y: b.y + (2024.5 - year) * rh }),
    /** The day and year a ring (a cell's outline, 2px out) is on */
    of: (x: number, y: number) => [Math.round((x - b.x) / dw - 0.5), Math.round(2024.5 - (y - b.y) / rh)] as const,
    cross: (day: number, year: number) => {
      const x = [b.x + day * dw - 2.5, b.x + (day + 1) * dw + 2.5].map(r1)
      const y = [b.y + (2024.5 - year - 0.5) * rh + 0.5 - 2.5, b.y + (2024.5 - year + 0.5) * rh - 0.5 + 2.5].map(r1)
      return {
        veil: [0.25, 0.25, 0.25, 0.25],
        // (a column cell a year; a row cell a day, but the last: the fixture's day 365 is empty)
        column: { n: 10, x },
        row: { n: 365, y },
        rails: { x: [x[0] - 0.5, x[1] + 0.5].map(r1), y: [y[0] - 0.5, y[1] + 0.5].map(r1), widths: [1, 1, 1, 1] },
        bands: [x],
      }
    },
  }
}

/** What the cross draws: the veil's opacities; its column's cells (as many as there are, and their x edges, all alike)
 *  and its row's (their y edges); the rails (vertical ones' x's, horizontal ones' y's, widths); the bands' x edges.
 *  `null` with none */
const drawn = (page: Page) => page.locator(root).evaluate(async r => {
  await new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f)))
  const g = r.querySelector('.pltly-heatmap-cross')
  if (!g) return null
  const r1 = (v: number) => Math.round(v * 10) / 10
  const boxes = (part: string) => [...g.querySelectorAll(`.pltly-heatmap-cross-${part}`)].map(e => e.getBoundingClientRect())
  const [column, row] = [boxes('column'), boxes('row')]
  const one = <T,>(vs: T[]) => [...new Set(vs.map(v => JSON.stringify(v)))].map(v => JSON.parse(v) as T)
  const lines = [...g.querySelectorAll('.pltly-heatmap-cross-rail')].map(l => l as SVGLineElement)
  const at = (l: SVGLineElement, a: 'x1' | 'y1') => r1(+l.getAttribute(a)! + (a === 'x1' ? r.querySelector('svg')!.getBoundingClientRect().x : r.querySelector('svg')!.getBoundingClientRect().y))
  return {
    veil: [...g.querySelectorAll('.pltly-heatmap-cross-veil')].map(e => +e.getAttribute('fill-opacity')!),
    column: column.length ? { n: column.length, x: one(column.map(b => [r1(b.x), r1(b.right)]))[0] } : null,
    row: row.length ? { n: row.length, y: one(row.map(b => [r1(b.y), r1(b.bottom)]))[0] } : null,
    rails: lines.length ? {
      x: lines.filter(l => l.getAttribute('x1') === l.getAttribute('x2')).map(l => at(l, 'x1')),
      y: lines.filter(l => l.getAttribute('y1') === l.getAttribute('y2')).map(l => at(l, 'y1')),
      widths: lines.map(l => +l.getAttribute('stroke-width')!),
    } : null,
    bands: [...g.querySelectorAll('.pltly-heatmap-cross-band')].map(e => { const b = e.getBoundingClientRect(); return [r1(b.x), r1(b.right)] }),
  }
})

/** The hovered (or pinned) cell: its ring's day and year */
const ringed = async (page: Page, of: (x: number, y: number) => readonly [number, number]) => {
  const b = (await page.locator(`${root} .pltly-heatmap-cell rect`).first().boundingBox())!
  return of(b.x + b.width / 2, b.y + b.height / 2)
}

/** The cross's cells' fills, in order */
const fills = (page: Page) => page.locator(root).evaluate(r => [...r.querySelectorAll('.pltly-heatmap-cross-cells rect')].map(e => e.getAttribute('fill')!))

test('a hovered cell: its column 5px wider than a day, its row 5px taller, rails along them, the rest faded; the band down the line widens too', async ({ page }) => {
  await open(page)
  const { at, of, cross } = await cells(page)
  const p = at(120, 2019)
  await page.mouse.move(p.x, p.y)
  // (days are under 2px: the cell hovered may be a day off the one aimed at)
  const [day, year] = await ringed(page, of)
  expect([Math.abs(day - 120) <= 1, year, await drawn(page)]).toEqual([true, 2019, cross(day, year)])
})

test('pinned (a click), it stays when the mouse leaves the plot', async ({ page }) => {
  await open(page)
  const { at, of, cross } = await cells(page)
  const p = at(200, 2016)
  await page.mouse.click(p.x, p.y)
  await page.mouse.move(5, 5)
  const [day, year] = await ringed(page, of)
  expect([Math.abs(day - 200) <= 1, year, await drawn(page)]).toEqual([true, 2016, cross(day, year)])
})

test("`brighten`: each cell 15% of the way to white from its own color (as drawn with `brighten: 0`)", async ({ page }) => {
  const hover = async (params: string) => {
    await open(page, params)
    const p = (await cells(page)).at(60, 2021)
    await page.mouse.move(p.x, p.y)
    await drawn(page)
    return fills(page)
  }
  const [plain, bright] = [await hover('&brighten=0'), await hover('')]
  const rgb = (c: string) => c.match(/[\d.]+/g)!.slice(0, 3).map(Number)
  const lighten = (c: string) => `rgb(${rgb(c).map(v => Math.round(v + (255 - v) * 0.15)).join(', ')})`
  expect([plain.length, bright]).toEqual([375, plain.map(lighten)])
})

test('each style off (`0`): without `widen` the cells are their own size; with none but the band, only it', async ({ page }) => {
  await open(page, '&widen=0&outline=0')
  const { at, of } = await cells(page)
  const p = at(120, 2019)
  await page.mouse.move(p.x, p.y)
  const [day] = await ringed(page, of)
  const b = (await page.locator(`${root} .pltly-plot-bg[data-subplot="xy"]`).boundingBox())!
  const dw = b.width / 366
  const own = [b.x + day * dw, b.x + (day + 1) * dw].map(r1)
  const d = (await drawn(page))!
  expect([d.column, d.rails, d.bands, d.veil.length]).toEqual([{ n: 10, x: own }, null, [own], 4])
  await open(page, '&fade=0&brighten=0&widen=0&outline=0')
  await page.mouse.move(p.x, p.y)
  expect(await drawn(page)).toEqual({ veil: [], column: null, row: null, rails: null, bands: [own] })
})
