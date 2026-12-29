/**
 * `legendButtons` (specs/colorbar-h-legend-parts.md, item 2), on the demo's `legend-buttons` fixture: crashes' /days
 * strip (six moving days, each a legend item over its column; its marks, shapes 10 per day, a `legendgroup`), each
 * item with an eye (`click: 'toggle'`, built in) and an "align" button (the page's: one day at a time, pressed while
 * the rows line up on it), in place of its swatch; the label acts as "align". "next": the buttons on an ordinary
 * legend.
 */
import { test, expect, devices, type Page } from '@playwright/test'

const id = 'legend-buttons'
const root = `[data-plot="${id}"][data-backend="svg"]`
const key = `${id}:svg`
const DAYS = ['DST starts', 'Memorial Day', 'Labor Day', 'Halloween', 'DST ends', 'Thanksgiving']

async function open(page: Page) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
  await page.locator(`${root} g.pltly-legend`).waitFor()
}

const item = (page: Page, name: string) => page.locator(`${root} g.pltly-legend-item[data-name="${name}"]`)
const hitOf = (page: Page, name: string, part: 'marks' | 'align' | 'label') =>
  item(page, name).locator(part === 'label' ? '.pltly-legend-label-hit' : `.pltly-legend-button[data-button="${part}"] .pltly-legend-hit`)
const logs = (page: Page) => page.evaluate(k => window.legendItemLogs[k] ?? [], key)
const tip = (page: Page) => page.evaluate(() => document.querySelector('.pltly-legend-tip')?.textContent ?? null)
/** The marks drawn: each day's count (its shapes, by `data-index`: 10 a day) */
const marks = (page: Page) => page.evaluate(root => {
  const n = [0, 0, 0, 0, 0, 0]
  for (const p of document.querySelectorAll(`${root} .pltly-shapes-below path, ${root} .pltly-shapes-above path`)) n[Math.floor(Number(p.getAttribute('data-index')) / 10)]++
  return n
}, root)

/** Each item: its role, and its buttons in the DOM's order (each `key=pressed`, its `aria-label`), whether it draws a
 *  symbol; and the buttons' order left to right */
const items = (page: Page) => page.evaluate(root => [...document.querySelectorAll(`${root} g.pltly-legend-item`)].map(g => {
  const buttons = [...g.querySelectorAll('.pltly-legend-button')]
  const x = (b: Element) => b.querySelector('.pltly-legend-icon')!.getBoundingClientRect().left
  return {
    name: g.getAttribute('data-name'),
    role: g.getAttribute('role'),
    buttons: buttons.map(b => `${b.getAttribute('data-button')}=${b.getAttribute('aria-pressed')} (${b.getAttribute('aria-label')})`),
    leftToRight: [...buttons].sort((a, b) => x(a) - x(b)).map(b => b.getAttribute('data-button')),
    symbol: g.querySelectorAll('.pltly-legend-symbol').length,
  }
}), root)

/** Each pole's x less its item's eye's middle (px, to a tenth), and whether it's on the eye (an item pushed in from
 *  the strip's end keeps its pole at its x) */
const poles = (page: Page) => page.evaluate(root => [...document.querySelectorAll(`${root} .pltly-legend-pole`)].map(l => {
  const g = document.querySelector(`${root} g.pltly-legend-item[data-trace="${l.getAttribute('data-trace')}"]`)!
  const eye = g.querySelector('.pltly-legend-button[data-button="marks"] .pltly-legend-icon')!.getBoundingClientRect()
  const pole = l.getBoundingClientRect()
  const x = pole.left + pole.width / 2
  return { name: g.getAttribute('data-name'), dx: Math.round((x - (eye.left + eye.width / 2)) * 10) / 10, onEye: x >= eye.left && x <= eye.right }
}), root)

const expected = (pressed: Record<string, { marks?: boolean, align?: boolean }> = {}) => [
  { name: 'Hide all', role: 'button', buttons: [], leftToRight: [], symbol: 1 },
  ...DAYS.map(d => ({
    name: d,
    role: 'group',
    buttons: [`marks=${pressed[d]?.marks ?? true} (${d}: marks)`, `align=${pressed[d]?.align ?? false} (${d}: line up)`],
    leftToRight: ['marks', 'align'],
    symbol: 0,
  })),
]

/** An item's hit regions, left to right, as `[left, right]` (px, to a tenth), and the middle of the gap between its
 *  icons' boxes */
const hits = (page: Page, name: string) => page.evaluate(([root, name]) => {
  const g = document.querySelector(`${root} g.pltly-legend-item[data-name="${name}"]`)!
  const r = (v: number) => Math.round(v * 10) / 10
  const box = (e: Element) => { const b = e.getBoundingClientRect(); return [r(b.left), r(b.right)] }
  // (each icon's box is 16px, centered where it draws)
  const [eye, align] = ['marks', 'align'].map(k => g.querySelector(`.pltly-legend-button[data-button="${k}"] .pltly-legend-icon`)!.getBoundingClientRect())
  return {
    hits: [...['marks', 'align'].map(k => box(g.querySelector(`.pltly-legend-button[data-button="${k}"] .pltly-legend-hit`)!)), box(g.querySelector('.pltly-legend-label-hit')!)],
    gap: r((eye.left + eye.width / 2 + 8 + align.left + align.width / 2 - 8) / 2),
  }
}, [root, name] as const)

test("each day's item: a group of two buttons in place of its swatch, an eye and \"line up\", each named for its day; \"Hide all\" stays a button; each pole meets its eye", async ({ page }) => {
  await open(page)
  expect(await items(page)).toEqual(expected())
  expect(await poles(page)).toEqual(DAYS.map(name => ({ name, dx: 0, onEye: true })))
  // (the swatch's region split halfway between the buttons; the label's from where it ends)
  const { hits: [[, eyeRight], [alignLeft, alignRight], [labelLeft]], gap } = await hits(page, 'Labor Day')
  expect([eyeRight, alignLeft, alignRight]).toEqual([gap, gap, labelLeft])
})

test("the eye shows or hides its day's marks (built in: pressed while they show); its tip says what a click will do", async ({ page }) => {
  await open(page)
  expect(await marks(page)).toEqual([10, 10, 10, 10, 10, 10])
  await hitOf(page, 'Labor Day', 'marks').hover()
  await expect.poll(() => tip(page)).toEqual("Hide Labor Day's marks")
  // (a click it acts on: tinted)
  expect(await hitOf(page, 'Labor Day', 'marks').getAttribute('fill-opacity')).toEqual('0.14')
  await hitOf(page, 'Labor Day', 'marks').click()
  await expect.poll(() => marks(page)).toEqual([10, 10, 0, 10, 10, 10])
  expect([await tip(page), (await logs(page)).slice(-2)]).toEqual(['Mark Labor Day on each row', ['click swatch:marks Labor Day (shape 20, curve -1)', 'hidden: Labor Day']])
  expect(await items(page)).toEqual(expected({ 'Labor Day': { marks: false } }))
  // (struck through)
  expect(await item(page, 'Labor Day').locator('.pltly-legend-button[data-button="marks"] line').count()).toEqual(1)
  await hitOf(page, 'Labor Day', 'marks').click()
  await expect.poll(() => marks(page)).toEqual([10, 10, 10, 10, 10, 10])
})

test("\"line up\" is the app's (`onClick`, `pressed`): pressed while the rows line up on its day; the label acts as it (its tip, its tint)", async ({ page }) => {
  await open(page)
  await hitOf(page, 'Halloween', 'align').hover()
  await expect.poll(() => tip(page)).toEqual('Line the rows up on Halloween')
  await hitOf(page, 'Halloween', 'align').click()
  await expect.poll(async () => (await logs(page)).slice(-2)).toEqual(['click swatch:align Halloween (shape 30, curve -1)', 'aligned: Halloween'])
  expect([await tip(page), await items(page)]).toEqual(['Back to columns by date', expected({ Halloween: { align: true } })])
  // the label: as the align button
  await hitOf(page, 'Halloween', 'label').hover()
  expect([await tip(page), await hitOf(page, 'Halloween', 'label').getAttribute('fill-opacity')]).toEqual(['Back to columns by date', '0.14'])
  await hitOf(page, 'Halloween', 'label').click()
  await expect.poll(async () => (await logs(page)).slice(-2)).toEqual(['click label:align Halloween (shape 30, curve -1)', 'aligned: by date'])
  expect(await items(page)).toEqual(expected())
  // (one day at a time: another's press lets this one's go)
  await hitOf(page, 'Halloween', 'align').click()
  await hitOf(page, 'DST ends', 'align').click()
  expect(await items(page)).toEqual(expected({ 'DST ends': { align: true } }))
})

test('"Hide all" hides every day\'s marks (a button toggles, so `showall` offers it), and "Show all" brings them back', async ({ page }) => {
  await open(page)
  await item(page, 'Hide all').click()
  await expect.poll(() => marks(page)).toEqual([0, 0, 0, 0, 0, 0])
  expect(await items(page)).toEqual(expected(Object.fromEntries(DAYS.map(d => [d, { marks: false }]))).map(i => i.name === 'Hide all' ? { ...i, name: 'Show all' } : i))
  await item(page, 'Show all').click()
  await expect.poll(() => marks(page)).toEqual([10, 10, 10, 10, 10, 10])
})

test('the keyboard: the buttons are the stops (after "Hide all"); arrows step through them, Enter / Space press one, its tip shows, and a ring', async ({ page }) => {
  await open(page)
  let label = null
  for (let i = 0; i < 20 && label !== 'Hide all'; i++) {
    await page.keyboard.press('Tab')
    label = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? null)
  }
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? null)
  const steps: (string | null)[] = []
  for (const k of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'End', 'Home']) {
    await page.keyboard.press(k)
    steps.push(await focused())
  }
  expect(steps).toEqual(['DST starts: marks', 'DST starts: line up', 'Memorial Day: marks', 'DST starts: line up', 'Thanksgiving: line up', 'Hide all'])
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => tip(page)).toEqual("Hide DST starts's marks")
  expect(await item(page, 'DST starts').locator('.pltly-legend-button[data-button="marks"] .pltly-legend-focus').count()).toEqual(1)
  await page.keyboard.press('Enter')
  await expect.poll(() => marks(page)).toEqual([0, 10, 10, 10, 10, 10])
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press(' ')
  await expect.poll(async () => (await logs(page)).slice(-1)).toEqual(['aligned: DST starts'])
  expect(await items(page)).toEqual(expected({ 'DST starts': { marks: false, align: true } }))
  // (Tab leaves the legend, and comes back to the last stop)
  await page.keyboard.press('Escape')
  expect(await page.evaluate(root => document.querySelector(root)!.querySelector('[data-pltly-focus][tabindex="0"]')?.getAttribute('aria-label'), root)).toEqual('DST starts: line up')
})

test('an ordinary legend ("next"): the same buttons, each line\'s eye hides it', async ({ page }) => {
  await open(page)
  await page.locator('.panel').filter({ has: page.locator(root) }).locator('button.next').click()
  await expect.poll(async () => (await items(page)).map(i => [i.name, i.buttons.length])).toEqual([['Crashes', 2], ['Injuries', 2], ['Deaths', 2], ['Hide all', 0]])
  await hitOf(page, 'Injuries', 'marks').click()
  await expect.poll(async () => (await logs(page)).slice(-1)).toEqual(['hidden: Injuries'])
  // (the lines drawn: Crashes' and Deaths')
  expect(await page.locator(`${root} g.pltly-scatter`).evaluateAll(ts => ts.map(t => t.getAttribute('data-trace')))).toEqual(['0', '2'])
})

test.describe('on a phone', () => {
  const { defaultBrowserType: _, ...pixel7 } = devices['Pixel 7']
  test.use(pixel7)

  test('flipped items (their label first: all six, on 412px) have the buttons mirrored, the eye on the pole; hit regions 24px tall; a tap toggles, with no tip', async ({ page }) => {
    await open(page)
    const all = await items(page)
    const flipped = all.filter(i => i.leftToRight[0] === 'align').map(i => i.name)
    expect({
      flipped,
      // (in the DOM as they read: the keys step through them so)
      order: all.filter(i => flipped.includes(i.name)).map(i => i.buttons.map(b => b.split('=')[0])),
      poles: (await poles(page)).map(({ name, onEye }) => ({ name, onEye })),
      heights: await page.locator(`${root} .pltly-legend-button-hit`).evaluateAll(rs => [...new Set(rs.map(r => r.getBoundingClientRect().height))]),
    }).toEqual({
      flipped: DAYS,
      order: DAYS.map(() => ['align', 'marks']),
      poles: DAYS.map(name => ({ name, onEye: true })),
      heights: [24],
    })
    await hitOf(page, 'Thanksgiving', 'marks').tap()
    await expect.poll(() => marks(page)).toEqual([10, 10, 10, 10, 10, 0])
    expect(await tip(page)).toEqual(null)
  })
})
