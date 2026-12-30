/**
 * `legend.poles: 'bent'` (specs/days-phone-review.md item 5), on crashes' /days: the strip in fewer rows than straight
 * poles' tiers, each pole dropping between the items below it to a band over the plot, across it to its day, then
 * down; no pole through an item, no two poles crossing.
 */
import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

/** The figures' font (plotly's `"Open Sans", verdana, …`) drawn as Inter (the repo's font fixtures, 400 and 600), so
 *  the text, and so the layouts and the counts below, are the same on every platform: a Mac has Verdana, CI's Linux
 *  neither (a `FontFace` from bytes is ready at once, before the page's first layout) */
const INTER = [400, 600].map(weight => ({ weight, data: readFileSync(new URL(`../src/svg/fixtures/Inter-${weight}.ttf`, import.meta.url)).toString('base64') }))
test.beforeEach(({ page }) => page.addInitScript(fonts => {
  for (const { weight, data } of fonts) document.fonts.add(new FontFace('Open Sans', Uint8Array.from(atob(data), c => c.charCodeAt(0)), { weight: String(weight) }))
}, INTER))

const id = 'legend-at-x-bent'
const root = `[data-plot="${id}"][data-backend="svg"]`

async function open(page: Page, fixture = id) {
  await page.goto(`/svg-interact.html?fixture=${fixture}&backend=svg`)
  await page.locator(`[data-plot="${fixture}"][data-backend="svg"] .pltly-legend-item`).first().waitFor()
}

type Seg = { x1: number, y1: number, x2: number, y2: number }
interface Item { name: string, trace: number, left: number, right: number, top: number, bottom: number, row: number, pole: Seg[] | null }

/** The plot's top, each mark (`[shape index, x]`), and each item as drawn (its box, from its symbol to its text's far
 *  end) with its pole's segments */
const strip = (page: Page, fixture = id) => page.evaluate(root => {
  const r = document.querySelector(root)!
  const plotTop = (r.querySelector('.pltly-plot-bg') as SVGGraphicsElement).getBBox().y
  const marks = [...r.querySelectorAll('.pltly-shapes-above path[data-index]')].map(p => [+p.getAttribute('data-index')!, +/^M([\d.]+)/.exec(p.getAttribute('d')!)![1]])
  const items = [...r.querySelectorAll('.pltly-legend-item')].map((g): Item => {
    const trace = +g.getAttribute('data-trace')!
    const text = (g.querySelector('text') as SVGGraphicsElement).getBBox()
    const box = (g.querySelector('.pltly-legend-symbol') as SVGGraphicsElement | null)?.getBBox()
    const sym = box && (box.width || box.height) ? box : undefined
    const pole = r.querySelector(`.pltly-legend-pole[data-trace="${trace}"]`)
    let segs: Seg[] | null = null
    if (pole?.tagName === 'line') segs = [{ x1: +pole.getAttribute('x1')!, y1: +pole.getAttribute('y1')!, x2: +pole.getAttribute('x2')!, y2: +pole.getAttribute('y2')! }]
    else if (pole) {
      // (`M x,y1 V y H x' V y2`)
      const [x, y1, y, x2, y2] = /^M([\d.-]+),([\d.-]+)V([\d.-]+)H([\d.-]+)V([\d.-]+)$/.exec(pole.getAttribute('d')!)!.slice(1).map(Number)
      segs = [{ x1: x, y1, x2: x, y2: y }, { x1: x, y1: y, x2, y2: y }, { x1: x2, y1: y, x2, y2 }]
    }
    return {
      name: g.getAttribute('data-name')!,
      trace,
      left: Math.min(text.x, sym?.x ?? Infinity),
      right: Math.max(text.x + text.width, sym ? sym.x + sym.width : -Infinity),
      top: Math.min(text.y, sym?.y ?? Infinity),
      bottom: Math.max(text.y + text.height, sym ? sym.y + sym.height : -Infinity),
      row: Math.round(text.y + text.height / 2),
      pole: segs,
    }
  })
  return { plotTop, marks, items }
}, `[data-plot="${fixture}"][data-backend="svg"]`)

/** A day's shapes: the item's (`-2 - index`) and the 9 after it, one per year */
const dayOf = (trace: number) => -2 - trace
const { abs, max, min } = Math

/** Whether a vertical segment and a horizontal one cross, strictly inside both */
const crosses = (v: Seg, h: Seg) => v.x1 > min(h.x1, h.x2) + 0.5 && v.x1 < max(h.x1, h.x2) - 0.5 && h.y1 > min(v.y1, v.y2) + 0.5 && h.y1 < max(v.y1, v.y2) - 0.5
const vertical = (s: Seg) => abs(s.x1 - s.x2) < 0.01

/** What's wrong with the strip: items that overlap, poles off their day's marks or the plot, a pole through an item,
 *  two poles crossing */
function problems({ plotTop, marks, items }: Awaited<ReturnType<typeof strip>>) {
  const out: string[] = []
  for (const a of items) {
    for (const b of items) {
      if (a.name < b.name && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) out.push(`${a.name} overlaps ${b.name}`)
    }
    if (!a.pole) continue
    const end = a.pole[a.pole.length - 1]
    const first = dayOf(a.trace)
    const own = marks.filter(([i]) => i >= first && i < first + 10)
    if (own.length && !own.some(([, x]) => abs(x - end.x2) < 0.01)) out.push(`${a.name}'s pole is off its marks`)
    if (abs(end.y2 - plotTop) > 0.01) out.push(`${a.name}'s pole ends off the plot`)
    for (const s of a.pole) {
      for (const b of items) {
        if (b === a) continue
        const through = vertical(s)
          ? s.x1 > b.left && s.x1 < b.right && min(s.y1, s.y2) < b.bottom && max(s.y1, s.y2) > b.top
          : s.y1 > b.top && s.y1 < b.bottom && min(s.x1, s.x2) < b.right && max(s.x1, s.x2) > b.left
        if (through) out.push(`${a.name}'s pole crosses ${b.name}`)
      }
    }
    for (const b of items) {
      if (!b.pole || b === a) continue
      if (a.pole.some(v => vertical(v) && b.pole!.some(h => !vertical(h) && crosses(v, h)))) out.push(`${a.name}'s pole crosses ${b.name}'s`)
    }
  }
  return out
}

/** How many rows the items are in, and how many poles bend */
const shape = (s: Awaited<ReturnType<typeof strip>>) => ({
  rows: new Set(s.items.map(i => i.row)).size,
  bent: s.items.filter(i => i.pole && i.pole.length > 1).length,
})

test("wide: one row, the crowd at the right end bent apart; nothing crosses", async ({ page }) => {
  await open(page)
  const s = await strip(page)
  expect(problems(s)).toEqual([])
  expect(shape(s)).toEqual({ rows: 1, bent: 4 })
})

test('lined up on Thanksgiving ("next"), the poles follow their new days; nothing crosses', async ({ page }) => {
  await open(page)
  await page.locator(root).locator('xpath=ancestor::*[contains(@class, "panel")]').locator('button.next').click()
  await expect.poll(async () => (await strip(page)).items.find(i => i.name === 'Thanksgiving')?.pole?.at(-1)?.x2).toBeGreaterThan(600)
  expect(problems(await strip(page))).toEqual([])
})

/** A fixture's "next" button (lines the days up on Thanksgiving, and back) */
const next = (page: Page, fixture = id) => page.locator(`[data-plot="${fixture}"][data-backend="svg"]`).locator('xpath=ancestor::*[contains(@class, "panel")]').locator('button.next').click()
/** The plot area's top and height */
const plotBox = (page: Page, fixture = id) => page.evaluate(root => {
  const b = (document.querySelector(`${root} .pltly-plot-bg`) as SVGGraphicsElement).getBBox()
  return [b.y, b.height]
}, `[data-plot="${fixture}"][data-backend="svg"]`)
/** Thanksgiving's pole's end */
const thanksgiving = async (page: Page, fixture = id) => (await strip(page, fixture)).items.find(i => i.name === 'Thanksgiving')!.pole!.at(-1)!.x2

/** The plot's box: as loaded, with the days lined up on Thanksgiving, and back; nothing crossing either way */
async function lineUp(page: Page, fixture = id) {
  await open(page, fixture)
  const at = await thanksgiving(page, fixture)
  const before = await plotBox(page, fixture)
  await next(page, fixture)
  await expect.poll(() => thanksgiving(page, fixture)).not.toEqual(at)
  const lined = await plotBox(page, fixture)
  expect(problems(await strip(page, fixture))).toEqual([])
  await next(page, fixture)
  await expect.poll(() => thanksgiving(page, fixture)).toEqual(at)
  expect(problems(await strip(page, fixture))).toEqual([])
  return { before, lined, back: await plotBox(page, fixture) }
}

// (lined up, the strip needs less: at 280px a lane fewer, at 410px a row fewer)
for (const width of [280, 410]) {
  test.describe(`${width}px wide`, () => {
    test.use({ viewport: { width, height: 800 } })
    test('the days lined up on Thanksgiving, and back: the strip keeps its height, and the plot stays put', async ({ page }) => {
      const { before, lined, back } = await lineUp(page)
      expect({ lined, back }).toEqual({ lined: before, back: before })
    })
  })
}

test.describe('370px wide (lined up, a lane more)', () => {
  test.use({ viewport: { width: 370, height: 800 } })
  test('the strip grows a lane (4px), and keeps it going back', async ({ page }) => {
    const { before: [top, height], lined, back } = await lineUp(page)
    expect({ lined, back }).toEqual({ lined: [top + 4, height - 4], back: [top + 4, height - 4] })
  })
  test('`legend.minlanes: 1` reserves it: the plot never moves', async ({ page }) => {
    const { before, lined, back } = await lineUp(page, 'legend-at-x-bent-lanes')
    expect({ lined, back }).toEqual({ lined: before, back: before })
  })
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 340, height: 800 } })

  test('fewer rows than straight poles take, and nothing crosses', async ({ page }) => {
    await open(page, 'legend-at-x')
    const straight = shape(await strip(page, 'legend-at-x'))
    await open(page)
    const s = await strip(page)
    expect(problems(s)).toEqual([])
    expect({ straight, bent: shape(s) }).toEqual({ straight: { rows: 6, bent: 0 }, bent: { rows: 4, bent: 5 } })
  })
})

test.describe('where bending saves no row', () => {
  test.use({ viewport: { width: 390, height: 800 } })

  test("straight poles, as `poles: 'straight'` draws them", async ({ page }) => {
    await open(page, 'legend-at-x')
    const straight = await strip(page, 'legend-at-x')
    await open(page)
    const s = await strip(page)
    expect(problems(s)).toEqual([])
    expect({ shape: shape(s), items: s.items.map(i => [i.name, i.left, i.row, i.pole]) }).toEqual({
      shape: { rows: 3, bent: 0 },
      items: straight.items.map(i => [i.name, i.left, i.row, i.pole]),
    })
  })
})
