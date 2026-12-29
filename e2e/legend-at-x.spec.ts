/**
 * `legend.placement: 'x'` (specs/legend-at-x.md), on crashes' /days: each moving day's legend item over its median
 * column, a pole down to the rows, crowded items in tiers (some flipped, their text before their x) with no pole
 * across an item; the row legend's clicks, tips and keys, and items that follow their x as it changes.
 */
import { test, expect, type Page } from '@playwright/test'

const id = 'legend-at-x'
const root = `[data-plot="${id}"][data-backend="svg"]`

async function open(page: Page, n = 0) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg${n ? `&n=${n}` : ''}`)
  await page.locator(`${root} .pltly-legend-item`).first().waitFor()
}

interface Item { name: string, trace: number, left: number, right: number, top: number, bottom: number, row: number, flipped: boolean, opacity: string | null, pole: { x: number, y1: number, y2: number, opacity: string | null } | null }

/** The plot's top, each mark (`[shape index, x]`), and each item as drawn (its box from its symbol to its text's end)
 *  with its pole */
const strip = (page: Page) => page.evaluate(root => {
  const r = document.querySelector(root)!
  const plotTop = (r.querySelector('.pltly-plot-bg') as SVGGraphicsElement).getBBox().y
  const marks = [...r.querySelectorAll('.pltly-shapes-above path[data-index]')].map(p => [+p.getAttribute('data-index')!, +/^M([\d.]+)/.exec(p.getAttribute('d')!)![1]])
  const items = [...r.querySelectorAll('.pltly-legend-item')].map((g): Item => {
    const trace = +g.getAttribute('data-trace')!
    const text = (g.querySelector('text') as SVGGraphicsElement).getBBox()
    // (none drawn: "Hide all"'s group is empty)
    const box = (g.querySelector('.pltly-legend-symbol') as SVGGraphicsElement | null)?.getBBox()
    const sym = box && (box.width || box.height) ? box : undefined
    const pole = r.querySelector(`.pltly-legend-pole[data-trace="${trace}"]`)
    const top = Math.min(text.y, sym?.y ?? Infinity)
    return {
      name: g.getAttribute('data-name')!,
      trace,
      left: sym ? sym.x : text.x,
      right: text.x + text.width,
      top,
      bottom: Math.max(text.y + text.height, sym ? sym.y + sym.height : -Infinity),
      row: Math.round(text.y + text.height / 2),
      flipped: !!sym && sym.x > text.x,
      opacity: g.getAttribute('opacity'),
      pole: pole && { x: +pole.getAttribute('x1')!, y1: +pole.getAttribute('y1')!, y2: +pole.getAttribute('y2')!, opacity: pole.getAttribute('opacity') },
    }
  })
  return { plotTop, marks, items }
}, root)

/** A day's shapes: the item's (`-2 - index`) and the 9 after it, one per year */
const dayOf = (trace: number) => -2 - trace

/** What's wrong with the strip: items that overlap, poles off their day's marks or the plot, poles across an item */
function problems({ plotTop, marks, items }: Awaited<ReturnType<typeof strip>>) {
  const out: string[] = []
  for (const a of items) {
    for (const b of items) {
      if (a.name < b.name && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) out.push(`${a.name} overlaps ${b.name}`)
    }
    if (!a.pole) continue
    const first = dayOf(a.trace)
    const own = marks.filter(([i]) => i >= first && i < first + 10)
    // (a hidden day has no marks)
    if (own.length && !own.some(([, x]) => Math.abs(x - a.pole!.x) < 0.01)) out.push(`${a.name}'s pole is off its marks`)
    if (Math.abs(a.pole.y2 - plotTop) > 0.01) out.push(`${a.name}'s pole ends off the plot`)
    for (const b of items) {
      if (b !== a && b.top >= a.pole.y1 && b.bottom <= a.pole.y2 && a.pole.x > b.left && a.pole.x < b.right) out.push(`${a.name}'s pole crosses ${b.name}`)
    }
  }
  return out
}

test("each day's item over its median column, its pole down to the rows; the crowd in tiers, no pole across an item", async ({ page }) => {
  await open(page)
  const s = await strip(page)
  expect(problems(s)).toEqual([])
  // (left to right, as the keys step; "Hide all", with no x, at the left)
  expect(s.items.map(i => [i.name, !!i.pole])).toEqual([
    ['Hide all', false], ['DST starts', true], ['Memorial Day', true], ['Labor Day', true], ['Halloween', true], ['DST ends', true], ['Thanksgiving', true],
  ])
  // (two tiers: Labor Day and Halloween flipped, their text before their x, DST ends over Halloween; the rest in the
  // lowest)
  const rows = [...new Set(s.items.map(i => i.row))].sort((a, b) => b - a)
  expect(s.items.map(i => [i.name, rows.indexOf(i.row), i.flipped])).toEqual([
    ['Hide all', 0, false], ['DST starts', 0, false], ['Memorial Day', 0, false], ['Labor Day', 1, true], ['Halloween', 0, true], ['DST ends', 1, false], ['Thanksgiving', 0, false],
  ])
})

test("the swatch hides a day's marks (hollow, its pole faded with it), its tip saying what a click does; again shows them", async ({ page }) => {
  await open(page)
  const item = page.locator(`${root} .pltly-legend-item`).filter({ has: page.locator('text', { hasText: 'Halloween' }) })
  // (its symbol, where it's drawn: after its text, flipped, else before)
  const sym = (await item.locator('.pltly-legend-symbol').boundingBox())!
  const swatch = { x: sym.x + sym.width / 2, y: sym.y + sym.height / 2 }
  const halloween = async () => {
    const s = await strip(page)
    const it = s.items.find(i => i.name === 'Halloween')!
    return { opacity: it.opacity, pole: it.pole?.opacity, marks: s.marks.filter(([i]) => i >= dayOf(it.trace) && i < dayOf(it.trace) + 10).length, problems: problems(s) }
  }
  const tips = () => page.locator('.pltly-legend-tip').allTextContents()
  await page.mouse.move(swatch.x, swatch.y)
  await expect.poll(tips).toEqual(["Hide Halloween's marks"])
  await page.mouse.click(swatch.x, swatch.y)
  await expect.poll(halloween).toEqual({ opacity: '0.5', pole: '0.5', marks: 0, problems: [] })
  await expect.poll(tips).toEqual(['Mark Halloween on each row'])
  expect(await item.locator('.pltly-legend-hollow').count()).toEqual(1)
  await page.mouse.click(swatch.x, swatch.y)
  await expect.poll(halloween).toEqual({ opacity: null, pole: null, marks: 10, problems: [] })
  expect(await page.evaluate(() => window.legendItemLogs['legend-at-x:svg'])).toEqual([
    'hover swatch Halloween (shape 30, curve -1)', 'click swatch Halloween (shape 30, curve -1)', 'hidden: Halloween',
    'click swatch Halloween (shape 30, curve -1)', 'hidden: ',
  ])
})

test('arrow keys step across the strip, left to right', async ({ page }) => {
  await open(page)
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? null)
  for (let i = 0; i < 30 && !(await focused())?.length; i++) await page.keyboard.press('Tab')
  const names = [await focused()]
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('ArrowRight')
    names.push(await focused())
  }
  expect(names).toEqual(['Hide all', 'DST starts', 'Memorial Day', 'Labor Day', 'Halloween', 'DST ends', 'Thanksgiving'])
})

test('lined up on Thanksgiving ("next"), the items follow their new x, and still clear each other', async ({ page }) => {
  await open(page)
  const poles = async () => Object.fromEntries((await strip(page)).items.filter(i => i.pole).map(i => [i.name, Math.round(i.pole!.x)]))
  const before = await poles()
  await page.locator(`${root}`).locator('xpath=ancestor::*[contains(@class, "panel")]').locator('button.next').click()
  await expect.poll(async () => (await poles())['Thanksgiving']).not.toEqual(before['Thanksgiving'])
  const s = await strip(page)
  expect(problems(s)).toEqual([])
  // (each row's Thanksgiving at column 330: every mark of it there)
  const t = s.items.find(i => i.name === 'Thanksgiving')!
  expect([...new Set(s.marks.filter(([i]) => i >= dayOf(t.trace) && i < dayOf(t.trace) + 10).map(([, x]) => x))]).toEqual([t.pole!.x])
})

test("an item's x moving a little keeps the tiers (\"next\" twice: Halloween's and DST ends' marks 4 columns apart); afresh, two would swap", async ({ page }) => {
  const rows = async () => Object.fromEntries((await strip(page)).items.map(i => [i.name, i.row]))
  const next = () => page.locator(`${root}`).locator('xpath=ancestor::*[contains(@class, "panel")]').locator('button.next').click()
  await open(page, 2)
  const fresh = await rows()
  await open(page, 1)
  const before = await rows()
  const pole = async () => (await strip(page)).items.find(i => i.name === 'Halloween')!.pole!.x
  const at = await pole()
  await next()
  await expect.poll(pole).not.toEqual(at)
  const s = await strip(page)
  expect([await rows(), problems(s)]).toEqual([before, []])
  // (opened there: Labor Day down a tier, Halloween up one)
  const [top, low] = [Math.min(...Object.values(before)), Math.max(...Object.values(before))]
  expect([before['Labor Day'], before['Halloween'], fresh['Labor Day'], fresh['Halloween']]).toEqual([top, low, low, top])
})

test("hovered, the swatch (a click hides the day) is tinted, the label (a click does nothing) isn't; a tip goes over the whole strip, covering no item", async ({ page }) => {
  await open(page)
  const item = page.locator(`${root} .pltly-legend-item[data-name="Halloween"]`)
  const tint = () => page.locator(`${root} .pltly-legend-hit--hover`).evaluateAll(es => es.map(e => [e.getAttribute('class')!.split(' ')[1], e.getAttribute('fill-opacity')]))
  await item.locator('.pltly-legend-swatch-hit').hover()
  const tip = await page.locator('.pltly-legend-tip').boundingBox()
  const swatch = await tint()
  await item.locator('.pltly-legend-label-hit').hover()
  const label = await tint()
  await page.mouse.move(2, 2)
  const away = await tint()
  const legendTop = (await page.locator(`${root} .pltly-legend-bg`).boundingBox())!.y
  const boxes = await page.locator(`${root} .pltly-legend-item`).evaluateAll(es => es.map(e => { const b = e.getBoundingClientRect(); return { name: e.getAttribute('data-name'), top: b.top, bottom: b.bottom, left: b.left, right: b.right } }))
  const covered = boxes.filter(b => tip!.y < b.bottom && tip!.y + tip!.height > b.top && tip!.x < b.right && tip!.x + tip!.width > b.left).map(b => b.name)
  expect([swatch, label, away, tip!.y + tip!.height <= legendTop, covered]).toEqual([[['pltly-legend-swatch-hit', '0.14']], [['pltly-legend-label-hit', null]], [], true, []])
})

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true })

  test("a tap on the swatch hides the day's marks, and leaves no tint (the finger's gone)", async ({ page }) => {
    await open(page)
    const marks = async () => {
      const s = await strip(page)
      const first = dayOf(s.items.find(i => i.name === 'Halloween')!.trace)
      return s.marks.filter(([i]) => i >= first && i < first + 10).length
    }
    const before = await marks()
    await page.locator(`${root} .pltly-legend-item[data-name="Halloween"] .pltly-legend-swatch-hit`).tap()
    await expect.poll(marks).toEqual(0)
    expect([before, await page.locator(`${root} .pltly-legend-hit--hover`).count()]).toEqual([10, 0])
  })
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 800 } })

  test('more tiers, the same rules: no overlap, no pole across an item, each over its marks', async ({ page }) => {
    await open(page)
    const s = await strip(page)
    expect(problems(s)).toEqual([])
    const rows = new Set(s.items.map(i => i.row))
    expect(rows.size).toEqual(3)
  })
})
