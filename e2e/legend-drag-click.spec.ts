import { test, expect, type Page, type Locator } from '@playwright/test'

// `onTraceReorder` makes legend items draggable. The drag hook must leave the
// browser's compatibility mouse events alone (canceling `pointerdown`
// suppresses `mousedown`/`mouseup`, which is what plotly's legend toggles
// listen for), so a plain click still pins, while a drag reorders without
// also clicking.

const card = (page: Page): Locator => page.locator('[data-plot="drag-reorder"]')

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

async function state(page: Page): Promise<State> {
  return card(page).evaluate(root => {
    const items = [...root.querySelectorAll<SVGGElement>('.legend .traces')]
    const texts = items.map(el => el.querySelector('.legendtext')!)
    return {
      legend: texts.map(el => el.textContent!.trim()),
      bold: texts.filter(el => parseInt(getComputedStyle(el).fontWeight) >= 600).map(el => el.textContent!.trim()),
      reorders: (window as any).reorders ?? [],
      selection: String(getSelection()),
      overlays: [...document.querySelectorAll<HTMLElement>('body > div')].filter(el => el.style.position === 'fixed').length,
      opacities: [...new Set(items.map(el => getComputedStyle(el).opacity))],
    }
  })
}

const IDLE: State = { legend: ['A', 'B', 'C'], bold: [], reorders: [], selection: '', overlays: 0, opacities: ['1'] }

/** Center of a legend item's click target, in viewport coordinates. */
async function itemCenter(page: Page, name: string): Promise<{ x: number; y: number }> {
  const box = await card(page).locator('.legend .traces', { hasText: new RegExp(`^${name}$`) }).locator('.legendtoggle').boundingBox()
  return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 }
}

/** Move the mouse off the plot, and let hover state settle. */
async function leave(page: Page) {
  await page.mouse.move(0, 0)
  await page.waitForTimeout(400)
}

/** Drag `name` onto the right half of `onto` (past its midpoint, so it lands after it). */
async function drag(page: Page, name: string, onto: string) {
  const from = await itemCenter(page, name)
  const to = await itemCenter(page, onto)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x + 4, to.y, { steps: 8 })
  await page.mouse.up()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.waitForSelector('[data-plot="drag-reorder"] .legend .traces')
  await card(page).scrollIntoViewIfNeeded()
})

test('clicking a legend item pins it', async ({ page }) => {
  const { x, y } = await itemCenter(page, 'B')
  await page.mouse.click(x, y)
  await leave(page)
  expect(await state(page)).toEqual({ ...IDLE, bold: ['B'] })
})

test('dragging a legend item reorders without pinning either item', async ({ page }) => {
  await drag(page, 'A', 'B')
  await leave(page)
  expect(await state(page)).toEqual({ ...IDLE, legend: ['B', 'A', 'C'], reorders: [['B', 'A', 'C']] })
})

test('a legend item can be pinned after a reorder', async ({ page }) => {
  await drag(page, 'A', 'B')
  await leave(page)
  const { x, y } = await itemCenter(page, 'A')
  await page.mouse.click(x, y)
  await leave(page)
  expect(await state(page)).toEqual({ ...IDLE, legend: ['B', 'A', 'C'], reorders: [['B', 'A', 'C']], bold: ['A'] })
})

test('dragging a legend item across the page selects no text', async ({ page }) => {
  const from = await itemCenter(page, 'B')
  const heading = (await card(page).locator('h2').boundingBox())!
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x, heading.y + heading.height / 2, { steps: 12 })
  const during = (await state(page)).selection
  // Back to where it started, so the order doesn't change
  await page.mouse.move(from.x - 1, from.y, { steps: 4 })
  await page.mouse.up()
  await leave(page)
  expect({ during, after: await state(page) }).toEqual({ during: '', after: IDLE })
})

test.describe('touch', () => {
  test.use({ hasTouch: true })

  test('tapping a legend item pins it', async ({ page }) => {
    const { x, y } = await itemCenter(page, 'B')
    await page.touchscreen.tap(x, y)
    await page.waitForTimeout(400)
    expect(await state(page)).toEqual({ ...IDLE, bold: ['B'] })
  })

  /** A one-finger swipe, as real (compositor-visible) touch input. */
  async function swipe(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
    const cdp = await page.context().newCDPSession(page)
    const STEPS = 10
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
    for (let i = 1; i <= STEPS; i++) {
      const at = { x: from.x + (to.x - from.x) * i / STEPS, y: from.y + (to.y - from.y) * i / STEPS }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at] })
      await page.waitForTimeout(16)
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForTimeout(400)
  }

  test('swiping a legend item sideways reorders without pinning', async ({ page }) => {
    const from = await itemCenter(page, 'A')
    const to = await itemCenter(page, 'B')
    await swipe(page, from, { x: to.x + 4, y: to.y })
    expect(await state(page)).toEqual({ ...IDLE, legend: ['B', 'A', 'C'], reorders: [['B', 'A', 'C']] })
  })

  test('swiping vertically from a legend item scrolls the page, and leaves no drag state behind', async ({ page }) => {
    // Center the card, so there's room to scroll either way
    await card(page).evaluate(el => el.scrollIntoView({ block: 'center' }))
    const scrollY = () => page.evaluate(() => window.scrollY)
    const before = await scrollY()
    const from = await itemCenter(page, 'B')
    await swipe(page, from, { x: from.x, y: from.y + 120 })
    expect({ scrolledUp: await scrollY() < before, state: await state(page) }).toEqual({ scrolledUp: true, state: IDLE })
  })
})
