/**
 * A legend taller than the plot (`svg-interact.html`'s `tall-legend` fixture, 26 entries): which
 * entries can be reached, and that they still hover and pin. Both backends show the same ones at
 * either end. In between, the SVG backend's entries follow the wheel and finger 1:1, so those are
 * tested on it alone.
 *
 * In the plotly fork (3.3.1), entries of a scrolling legend can't be clicked: `legend/draw.ts`'s
 * `scrollBoxTouchDrag` takes mouse gestures too, and d3-drag 3 (unlike stock's d3 3) keeps their
 * `mouseup` from `traceToggle`.
 */
import { test, expect, type Page } from '@playwright/test'

type Backend = 'plotly' | 'svg'
const ID = 'tall-legend'
const ALL = Array.from({ length: 26 }, (_, i) => `${2001 + i}`)
/** How many entries fit. */
const SHOWN = 9
const ITEM = { plotly: '.infolayer .legend .traces', svg: '.pltly-legend-item' }
const BAR = { plotly: '.infolayer .legend .scrollbar', svg: '.pltly-legend-scrollbar' }

test.use({ hasTouch: true })

const root = (b: Backend) => `[data-plot="${ID}"][data-backend="${b}"]`

async function open(page: Page, backend: Backend) {
  await page.goto(`/svg-interact.html?fixture=${ID}&backend=${backend}`)
  await page.locator(`${root(backend)} ${ITEM[backend]}`).first().waitFor()
  // the plotly backend attaches its handlers after the render settles
  await page.waitForTimeout(200)
  await page.addStyleTag({ content: 'body { height: 3000px }' })
}

/** The entries under the pointer at their own center: what's scrolled into view. */
const reachable = (page: Page, backend: Backend) => page.evaluate(sel => Array.from(document.querySelectorAll(sel)).flatMap(item => {
  const r = item.querySelector('rect')!.getBoundingClientRect()
  return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest(sel) === item ? [item.querySelector('text')!.textContent!] : []
}), `${root(backend)} ${ITEM[backend]}`)

async function center(page: Page, backend: Backend, name: string): Promise<[number, number]> {
  const box = (await page.locator(`${root(backend)} ${ITEM[backend]}`).filter({ hasText: name }).locator('rect').first().boundingBox())!
  return [box.x + box.width / 2, box.y + box.height / 2]
}

const log = (page: Page, backend: Backend) => page.evaluate(key => window.interactLogs[key] ?? [], `${ID}:${backend}`)
const pageY = (page: Page) => page.evaluate(() => window.scrollY)
/** Scrolled pixels (svg). */
const top = (page: Page) => page.evaluate(() => -new DOMMatrix(getComputedStyle(document.querySelector('.pltly-legend-items')!).transform).f)

for (const backend of ['plotly', 'svg'] as const) {
  test(`${backend}: wheel to the end, then hover and pin the last entry`, async ({ page }) => {
    await open(page, backend)
    expect(await reachable(page, backend)).toEqual(ALL.slice(0, SHOWN))
    await page.mouse.move(...await center(page, backend, '2003'))
    // (plotly scrolls a fraction of the wheel's distance; once at the end, the page scrolls)
    for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 400)
    await page.waitForTimeout(100)
    // the wheel's page scroll can still be settling: measure once the page rests at the top
    await expect.poll(async () => {
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.waitForTimeout(50)
      return pageY(page)
    }).toBe(0)
    expect(await reachable(page, backend)).toEqual(ALL.slice(-SHOWN))
    const last = await center(page, backend, '2026')
    await page.mouse.move(...last)
    // (let the hover render first: a click right after the move can be handled before it, as React runs the discrete
    // click ahead of the continuous mouseover)
    await page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
    await page.mouse.click(...last)
    await page.mouse.move(5, 5)
    await page.waitForTimeout(100)
    const forkBug = backend === 'plotly' && await page.evaluate(() => window.plotlyVersion) === '3.3.1'
    expect((await log(page, backend)).slice(-1)).toEqual([forkBug ? null : '2026'])
  })

  test(`${backend}: drag the scrollbar to the end`, async ({ page }) => {
    await open(page, backend)
    const box = (await page.locator(`${root(backend)} ${BAR[backend]}`).boundingBox())!
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y + 60, { steps: 4 })
    await page.mouse.move(x, y + 400, { steps: 4 })
    await page.mouse.up()
    expect(await reachable(page, backend)).toEqual(ALL.slice(-SHOWN))
  })
}

test('svg: the wheel scrolls the legend, then the page', async ({ page }) => {
  await open(page, 'svg')
  await page.mouse.move(...await center(page, 'svg', '2003'))
  await page.mouse.wheel(0, 50)
  await page.waitForTimeout(100)
  const some = [await top(page), await pageY(page)]
  await page.mouse.wheel(0, 2000)
  await page.waitForTimeout(100)
  const end = [await top(page) > 50, await pageY(page)]
  await page.mouse.wheel(0, 100)
  await expect.poll(() => pageY(page)).toBe(100)
  expect({ some, end }).toEqual({ some: [50, 0], end: [true, 0] })
})

test('svg: a swipe scrolls the legend and keeps the pin; at the end, the page', async ({ page }) => {
  await open(page, 'svg')
  const cdp = await page.context().newCDPSession(page)
  const swipe = async ([x, y]: [number, number], dy: number) => {
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', d: number) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + d }] })
    await touch('touchStart', 0)
    for (let i = 1; i <= 5; i++) await touch('touchMove', dy * i / 5)
    await touch('touchEnd', dy)
    await page.waitForTimeout(400)
  }
  await page.touchscreen.tap(...await center(page, 'svg', '2002'))
  await swipe(await center(page, 'svg', '2006'), -60)
  const some = { top: await top(page), page: await pageY(page), active: (await log(page, 'svg')).slice(-1) }
  expect(some).toEqual({ top: 60, page: 0, active: ['2002'] })
  for (let i = 0; i < 5 && (await reachable(page, 'svg')).slice(-1)[0] !== '2026'; i++) await swipe(await center(page, 'svg', (await reachable(page, 'svg')).slice(-1)[0]), -100)
  expect([await reachable(page, 'svg'), await pageY(page)]).toEqual([ALL.slice(-SHOWN), 0])
  await page.touchscreen.tap(...await center(page, 'svg', '2025'))
  await page.waitForTimeout(400)
  expect((await log(page, 'svg')).slice(-1)).toEqual(['2025'])
  const before = await pageY(page)
  await swipe(await center(page, 'svg', '2025'), -100)
  expect(await pageY(page)).toBeGreaterThan(before)
})

test("svg: `scrollstart: 'end'` starts at the last entries; the wheel goes back up", async ({ page }) => {
  await page.goto('/svg-interact.html?fixture=tall-legend-end&backend=svg')
  const sel = '[data-plot="tall-legend-end"][data-backend="svg"] .pltly-legend-item'
  await page.locator(sel).first().waitFor()
  const shown = () => page.evaluate(s => Array.from(document.querySelectorAll(s)).flatMap(item => {
    const r = item.querySelector('rect')!.getBoundingClientRect()
    return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest(s) === item ? [item.querySelector('text')!.textContent!] : []
  }), sel)
  const atEnd = await shown()
  const box = (await page.locator(sel).filter({ hasText: '2024' }).locator('rect').first().boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -400)
  await page.waitForTimeout(100)
  expect([atEnd, await shown()]).toEqual([ALL.slice(-SHOWN), ALL.slice(0, SHOWN)])
})

test("svg: `overflow: 'shrink'` fits 14 entries without scrolling, in a smaller font", async ({ page }) => {
  await page.goto('/svg-interact.html?fixture=tall-legend-shrink&backend=svg')
  const root = '[data-plot="tall-legend-shrink"][data-backend="svg"]'
  await page.locator(`${root} .pltly-legend-item`).first().waitFor()
  const { names, scrollbars, sizes } = await page.evaluate(r => ({
    names: Array.from(document.querySelectorAll(`${r} .pltly-legend-item text`), t => t.textContent),
    scrollbars: document.querySelectorAll(`${r} .pltly-legend-scrollbar`).length,
    sizes: [...new Set(Array.from(document.querySelectorAll(`${r} .pltly-legend-item text`), t => parseFloat(getComputedStyle(t).fontSize)))],
  }), root)
  expect({ names, scrollbars, small: sizes.length === 1 && sizes[0] < 12 && sizes[0] >= 9 }).toEqual({
    names: Array.from({ length: 14 }, (_, i) => `${2013 + i}`), scrollbars: 0, small: true,
  })
})

test('svg: the keyboard scrolls the focused entry into view', async ({ page }) => {
  await open(page, 'svg')
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? null)
  for (let i = 0; i < 30 && await focused() !== '2001'; i++) await page.keyboard.press('Tab')
  expect(await focused()).toBe('2001')
  await page.keyboard.press('End')
  expect(await focused()).toBe('2026')
  await expect.poll(() => reachable(page, 'svg')).toEqual(ALL.slice(-SHOWN))
  // past the last, the first
  await page.keyboard.press('ArrowDown')
  await expect.poll(() => reachable(page, 'svg')).toEqual(ALL.slice(0, SHOWN))
  // a step past the last shown scrolls the least that shows it (the first entry, partly out, is still in reach)
  for (let i = 0; i < SHOWN; i++) await page.keyboard.press('ArrowDown')
  expect(await focused()).toBe(ALL[SHOWN])
  await expect.poll(() => reachable(page, 'svg')).toEqual(ALL.slice(0, SHOWN + 1))
  await page.keyboard.press('ArrowDown')
  await expect.poll(() => reachable(page, 'svg')).toEqual(ALL.slice(1, SHOWN + 2))
})
