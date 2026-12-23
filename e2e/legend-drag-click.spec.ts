import { test, expect, type Page, type Locator } from '@playwright/test'

// `onTraceReorder` makes legend items draggable. The drag hook must leave the
// browser's compatibility mouse events alone (canceling `pointerdown`
// suppresses `mousedown`/`mouseup`, which is what plotly's legend toggles
// listen for), so a plain click still pins, while a drag reorders without
// also clicking. On touch, an item drags only after a long-press; any swipe
// before that scrolls the page. Both backends: the plotly one, and
// `backend={SvgBackend}`; legends in a row, a column, and wrapped in two rows.

const BACKENDS = {
  plotly: { id: 'drag-reorder', item: '.legend .traces', text: '.legendtext', hit: '.legendtoggle' },
  svg: { id: 'drag-reorder-svg', item: '.pltly-legend-item', text: 'text', hit: '.pltly-legend-hit' },
  // custom items (`legendItem`): chips whose text is the name, bold when active (demo/src/legend-chips.tsx)
  custom: { id: 'drag-reorder-custom-svg', item: '.pltly-legend-item', text: 'text', hit: '.pltly-legend-hit' },
}
type Backend = keyof typeof BACKENDS

interface State {
  /** Legend entries, in display order */
  legend: string[]
  /** Entries rendered bold (hovered or pinned; pltly's default `boldWeight` is 600) */
  bold: string[]
  /** Orders reported via `onTraceReorder` */
  reorders: string[][]
  /** Document text selection */
  selection: string
  /** Drag ghost / drop indicator elements left in the page */
  overlays: number
  /** Distinct legend-item opacities (the drag source is dimmed) */
  opacities: string[]
}

/** The demo's cards: a legend in a row (default), a column (`'v'`), or wrapped in two rows (`'wrap'`). */
type Variant = 'v' | 'wrap'
const cardId = (b: Backend, v?: Variant) => v ? `drag-reorder-${v}${b === 'svg' ? '-svg' : ''}` : BACKENDS[b].id
const card = (page: Page, b: Backend, v?: Variant): Locator => page.locator(`[data-plot="${cardId(b, v)}"]`)

async function state(page: Page, b: Backend, v?: Variant): Promise<State> {
  return card(page, b, v).evaluate((root, { id, item, text }) => {
    const items = [...root.querySelectorAll<SVGGElement>(item)]
    const texts = items.map(el => el.querySelector(text)!)
    return {
      legend: texts.map(el => el.textContent!.trim()),
      bold: texts.filter(el => parseInt(getComputedStyle(el).fontWeight) >= 600).map(el => el.textContent!.trim()),
      reorders: (window as any).reorders?.[id] ?? [],
      selection: String(getSelection()),
      overlays: [...document.querySelectorAll<HTMLElement>('body > div')].filter(el => el.style.position === 'fixed').length,
      opacities: [...new Set(items.map(el => getComputedStyle(el).opacity))],
    }
  }, { ...BACKENDS[b], id: cardId(b, v) })
}

const IDLE: State = { legend: ['A', 'B', 'C'], bold: [], reorders: [], selection: '', overlays: 0, opacities: ['1'] }

/** Wait until the page stops growing: the demo's plots render one by one, and on a slow machine (CI) the ones above
 *  a card can push it down after it's been scrolled into view, so mouse input at measured coordinates misses. */
async function settleLayout(page: Page) {
  let [prev, same] = [-1, 0]
  while (same < 3) {
    const h = await page.evaluate(() => document.documentElement.scrollHeight)
    same = h === prev ? same + 1 : 0
    prev = h
    await page.waitForTimeout(100)
  }
}

/** Center of a legend item's click target, in viewport coordinates (scrolled into view). */
async function itemCenter(page: Page, b: Backend, name: string, v?: Variant): Promise<{ x: number; y: number }> {
  const { item, hit } = BACKENDS[b]
  const target = card(page, b, v).locator(item, { hasText: new RegExp(`^${name}$`) }).locator(hit)
  await target.scrollIntoViewIfNeeded()
  const box = await target.boundingBox()
  return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 }
}

/** Move the mouse off the plot, and let hover state settle. */
async function leave(page: Page) {
  await page.mouse.move(0, 0)
  await page.waitForTimeout(400)
}

/** Drag `name` onto the right half of `onto` (past its midpoint, so it lands after it). */
async function drag(page: Page, b: Backend, name: string, onto: string, v?: Variant) {
  const from = await itemCenter(page, b, name, v)
  const to = await itemCenter(page, b, onto, v)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x + 4, to.y, { steps: 8 })
  await page.mouse.up()
}

for (const b of ['plotly', 'svg'] as const) test.describe(b, () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.waitForSelector(`[data-plot="${BACKENDS[b].id}"] ${BACKENDS[b].item}`)
    await settleLayout(page)
    await card(page, b).scrollIntoViewIfNeeded()
  })

  test('clicking a legend item pins it', async ({ page }) => {
    const { x, y } = await itemCenter(page, b, 'B')
    await page.mouse.click(x, y)
    await leave(page)
    expect(await state(page, b)).toEqual({ ...IDLE, bold: ['B'] })
  })

  test('dragging a legend item reorders without pinning either item', async ({ page }) => {
    await drag(page, b, 'A', 'B')
    await leave(page)
    expect(await state(page, b)).toEqual({ ...IDLE, legend: ['B', 'A', 'C'], reorders: [['B', 'A', 'C']] })
  })

  test('a drag that ends on its own item neither reorders nor pins it', async ({ page }) => {
    // past the 5px drag threshold, but still on A (and short of B's midpoint)
    const { x, y } = await itemCenter(page, b, 'A')
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 10, y, { steps: 4 })
    await page.mouse.up()
    await leave(page)
    expect(await state(page, b)).toEqual(IDLE)
  })

  test('in a wrapped legend, a drop lands in reading order: after A, in its row', async ({ page }) => {
    await card(page, b, 'wrap').scrollIntoViewIfNeeded()
    await drag(page, b, 'C', 'A', 'wrap')
    await leave(page)
    expect(await state(page, b, 'wrap')).toEqual({ ...IDLE, legend: ['A', 'C', 'B'], reorders: [['A', 'C', 'B']] })
  })

  test('a legend item can be pinned after a reorder', async ({ page }) => {
    await drag(page, b, 'A', 'B')
    await leave(page)
    const { x, y } = await itemCenter(page, b, 'A')
    await page.mouse.click(x, y)
    await leave(page)
    expect(await state(page, b)).toEqual({ ...IDLE, legend: ['B', 'A', 'C'], reorders: [['B', 'A', 'C']], bold: ['A'] })
  })

  test('dragging a legend item across the page selects no text', async ({ page }) => {
    const from = await itemCenter(page, b, 'B')
    const heading = (await card(page, b).locator('h2').boundingBox())!
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x, heading.y + heading.height / 2, { steps: 12 })
    const during = (await state(page, b)).selection
    // Back to where it started, so the order doesn't change
    await page.mouse.move(from.x - 1, from.y, { steps: 4 })
    await page.mouse.up()
    await leave(page)
    expect({ during, after: await state(page, b) }).toEqual({ during: '', after: IDLE })
  })

  test.describe('touch', () => {
    test.use({ hasTouch: true })

    test('tapping a legend item pins it', async ({ page }) => {
      const { x, y } = await itemCenter(page, b, 'B')
      await page.touchscreen.tap(x, y)
      await page.waitForTimeout(400)
      expect(await state(page, b)).toEqual({ ...IDLE, bold: ['B'] })
    })

    /** A one-finger swipe, as real (compositor-visible) touch input; `holdMs` before it moves (a long-press). */
    async function swipe(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, holdMs = 0) {
      const cdp = await page.context().newCDPSession(page)
      const STEPS = 10
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
      if (holdMs) await page.waitForTimeout(holdMs)
      for (let i = 1; i <= STEPS; i++) {
        const at = { x: from.x + (to.x - from.x) * i / STEPS, y: from.y + (to.y - from.y) * i / STEPS }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at] })
        await page.waitForTimeout(16)
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await page.waitForTimeout(400)
    }

    test('a quick swipe along the legend neither reorders nor pins', async ({ page }) => {
      const from = await itemCenter(page, b, 'A')
      const to = await itemCenter(page, b, 'B')
      await swipe(page, from, { x: to.x + 4, y: to.y })
      expect(await state(page, b)).toEqual(IDLE)
    })

    test('a long-press, then a swipe, reorders without pinning', async ({ page }) => {
      const from = await itemCenter(page, b, 'A')
      const to = await itemCenter(page, b, 'B')
      await swipe(page, from, { x: to.x + 4, y: to.y }, 600)
      expect(await state(page, b)).toEqual({ ...IDLE, legend: ['B', 'A', 'C'], reorders: [['B', 'A', 'C']] })
    })

    for (const v of ['v', 'wrap'] as const) {
      test(`swiping vertically from an item of a ${v === 'v' ? 'vertical' : 'wrapped'} legend scrolls the page`, async ({ page }) => {
        await card(page, b, v).evaluate(el => el.scrollIntoView({ block: 'center' }))
        const scrollY = () => page.evaluate(() => window.scrollY)
        const before = await scrollY()
        const from = await itemCenter(page, b, 'B', v)
        await swipe(page, from, { x: from.x, y: from.y + 120 })
        expect({ scrolledUp: await scrollY() < before, state: await state(page, b, v) }).toEqual({ scrolledUp: true, state: IDLE })
      })
    }

    test('swiping vertically from a legend item scrolls the page, and leaves no drag state behind', async ({ page }) => {
      // Center the card, so there's room to scroll either way
      await card(page, b).evaluate(el => el.scrollIntoView({ block: 'center' }))
      const scrollY = () => page.evaluate(() => window.scrollY)
      const before = await scrollY()
      const from = await itemCenter(page, b, 'B')
      await swipe(page, from, { x: from.x, y: from.y + 120 })
      expect({ scrolledUp: await scrollY() < before, state: await state(page, b) }).toEqual({ scrolledUp: true, state: IDLE })
    })
  })
})

test.describe('svg, custom items (`legendItem`)', () => {
  const b = 'custom'
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.waitForSelector(`[data-plot="${BACKENDS[b].id}"] ${BACKENDS[b].item}`)
    await settleLayout(page)
    await card(page, b).scrollIntoViewIfNeeded()
  })

  test('clicking an item pins it', async ({ page }) => {
    const { x, y } = await itemCenter(page, b, 'B')
    await page.mouse.click(x, y)
    await leave(page)
    expect(await state(page, b)).toEqual({ ...IDLE, bold: ['B'] })
  })

  test('dragging an item reorders without pinning either item', async ({ page }) => {
    await drag(page, b, 'A', 'C')
    await leave(page)
    expect(await state(page, b)).toEqual({ ...IDLE, legend: ['B', 'C', 'A'], reorders: [['B', 'C', 'A']] })
  })
})
