/** `<PieChart>` (`pltly/pie`), on the demo's pie page: picking a wedge or legend row by hover, focus, click or tap, as
 *  we designed it (pies aren't plotly's, so there's no parity to check). */
import { expect, test, type Page } from '@playwright/test'

const DONUT = '[data-name="pie-donut"]'

interface State { pulled: string[], faded: string[], pinned: string[], bold: string[], center: string[] }
const IDLE: State = { pulled: [], faded: [], pinned: [], bold: [], center: ['$92k', 'Income'] }
const OTHERS = (but: string) => ['Donations', 'Grants', 'Events', 'Merch', 'Interest'].filter(l => l !== but)

/** The donut's wedges: pulled out (active), faded, pinned (`aria-pressed`); its bold legend rows; its middle's text. */
async function state(page: Page): Promise<State> {
  return page.locator(DONUT).evaluate(el => {
    const wedges = [...el.querySelectorAll<SVGPathElement>('.pltly-pie-wedge')]
    const label = (e: Element) => e.getAttribute('data-label')!
    return {
      pulled: wedges.filter(w => w.getAttribute('transform')).map(label),
      faded: wedges.filter(w => Number(w.getAttribute('opacity')) < 1).map(label),
      pinned: wedges.filter(w => w.getAttribute('aria-pressed') === 'true').map(label),
      bold: [...el.querySelectorAll('.pltly-pie-legend-row[font-weight="bold"]')].map(label),
      center: [...el.querySelectorAll('.pltly-pie-center tspan')].map(t => t.textContent!),
    }
  })
}

/** Where an inside label is drawn: on its wedge (labels don't take the pointer). */
async function onWedge(page: Page, text: string) {
  const box = (await page.locator(`${DONUT} .pltly-pie-label text`, { hasText: text }).boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

const away = (page: Page) => page.mouse.move(2, 2)
const settle = (page: Page) => page.waitForTimeout(100)

test.beforeEach(async ({ page }) => {
  await page.goto('/pie.html?q=pie-donut')
  await page.waitForSelector(`${DONUT} .pltly-pie-wedge`)
})

test('hovering a wedge picks it: it pulls out, the others fade, the middle shows it; leaving lets go', async ({ page }) => {
  const { x, y } = await onWedge(page, '33%')
  await page.mouse.move(x, y)
  await settle(page)
  expect(await state(page)).toEqual({ pulled: ['Grants'], faded: OTHERS('Grants'), pinned: [], bold: ['Grants'], center: ['Grants', '$30k · 33%'] })
  await away(page)
  await settle(page)
  expect(await state(page)).toEqual(IDLE)
})

test('a click pins a wedge until it\'s clicked again, or something else is', async ({ page }) => {
  const { x, y } = await onWedge(page, '33%')
  const pinned: State = { pulled: ['Grants'], faded: OTHERS('Grants'), pinned: ['Grants'], bold: ['Grants'], center: ['Grants', '$30k · 33%'] }
  await page.mouse.click(x, y)
  await away(page)
  await settle(page)
  expect(await state(page)).toEqual(pinned)
  // clicked again, it lets go at once, though the pointer is still on it; leaving and coming back picks it again
  await page.mouse.click(x, y)
  await settle(page)
  expect(await state(page)).toEqual(IDLE)
  await away(page)
  await settle(page) // (leaving and coming back within the 16ms mouseout debounce isn't leaving)
  await page.mouse.move(x, y)
  await settle(page)
  expect(await state(page)).toEqual({ ...pinned, pinned: [] })
  await away(page)

  await page.mouse.click(x, y)
  await page.locator('h1').click()
  await settle(page)
  expect(await state(page)).toEqual(IDLE)
})

test('Escape unpins, unless something else on the page took it first', async ({ page }) => {
  const { x, y } = await onWedge(page, '33%')
  await page.mouse.click(x, y)
  await away(page)
  await page.evaluate(() => document.addEventListener('keydown', e => e.preventDefault(), { capture: true, once: true }))
  await page.keyboard.press('Escape')
  await settle(page)
  expect((await state(page)).pinned).toEqual(['Grants'])
  await page.keyboard.press('Escape')
  await settle(page)
  expect(await state(page)).toEqual(IDLE)
})

test('a pinned wedge stays picked while another is hovered over', async ({ page }) => {
  const grants = await onWedge(page, '33%')
  const donations = await onWedge(page, '57%')
  await page.mouse.click(grants.x, grants.y)
  await page.mouse.move(donations.x, donations.y)
  await settle(page)
  expect((await state(page)).pulled).toEqual(['Grants'])
})

test('legend rows pick their wedges as the wedges do', async ({ page }) => {
  const row = page.locator(`${DONUT} .pltly-pie-legend-row[data-label="Events"]`)
  await row.hover()
  await settle(page)
  expect(await state(page)).toEqual({ pulled: ['Events'], faded: OTHERS('Events'), pinned: [], bold: ['Events'], center: ['Events', '$8.2k · 8.9%'] })
  await row.click()
  await away(page)
  await settle(page)
  expect((await state(page)).pinned).toEqual(['Events'])
})

test('keyboard: focus picks a wedge, Enter pins it', async ({ page }) => {
  const wedge = page.locator(`${DONUT} .pltly-pie-wedge[data-label="Merch"]`)
  await wedge.focus()
  await settle(page)
  expect((await state(page)).pulled).toEqual(['Merch'])
  await page.keyboard.press('Enter')
  await wedge.blur()
  await settle(page)
  expect(await state(page)).toEqual({ pulled: ['Merch'], faded: OTHERS('Merch'), pinned: ['Merch'], bold: ['Merch'], center: ['Merch', '$1.2k · 1.3%'] })
})

/** The focused element in the donut: its kind (wedge or legend row) and label. */
const focused = (page: Page) => page.evaluate(() => {
  const el = document.activeElement
  return el ? `${el.classList[0]}:${el.getAttribute('data-label')}` : null
})
const wedge = (page: Page, label: string) => page.locator(`${DONUT} .pltly-pie-wedge[data-label="${label}"]`)
const row = (page: Page, label: string) => page.locator(`${DONUT} .pltly-pie-legend-row[data-label="${label}"]`)

/** Presses each key, then notes where focus went and which wedges are pulled out and pinned. */
async function steps(page: Page, keys: string[]) {
  const seen: { key: string, focused: string | null, pulled: string[], pinned: string[] }[] = []
  for (const key of keys) {
    await page.keyboard.press(key)
    await settle(page)
    const { pulled, pinned } = await state(page)
    seen.push({ key, focused: await focused(page), pulled, pinned })
  }
  return seen
}

test.describe('arrow keys', () => {
  test('one tab stop among the wedges, one among the legend rows: the last focused (else the first); Tab goes from a wedge to its row', async ({ page }) => {
    const tabStops = () => page.locator(DONUT).evaluate(el => [...el.querySelectorAll('[tabindex="0"]')].map(e => `${e.classList[0]}:${e.getAttribute('data-label')}`))
    expect(await tabStops()).toEqual(['pltly-pie-wedge:Donations', 'pltly-pie-legend-row:Donations'])
    await wedge(page, 'Grants').focus()
    expect(await tabStops()).toEqual(['pltly-pie-wedge:Grants', 'pltly-pie-legend-row:Grants'])
    await page.keyboard.press('Tab')
    expect(await focused(page)).toBe('pltly-pie-legend-row:Grants')
    await page.keyboard.press('Shift+Tab')
    expect(await focused(page)).toBe('pltly-pie-wedge:Grants')
  })

  test('step through the wedges clockwise, and round; Home and End go to the ends; the focused wedge is picked', async ({ page }) => {
    await wedge(page, 'Donations').focus()
    const at = (key: string, label: string) => ({ key, focused: `pltly-pie-wedge:${label}`, pulled: [label], pinned: [] })
    expect(await steps(page, ['ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowDown', 'End', 'ArrowUp', 'Home'])).toEqual([
      at('ArrowRight', 'Grants'),
      at('ArrowLeft', 'Donations'),
      at('ArrowLeft', 'Interest'),
      at('ArrowDown', 'Donations'),
      at('End', 'Interest'),
      at('ArrowUp', 'Merch'),
      at('Home', 'Donations'),
    ])
  })

  test('a pin moves with them', async ({ page }) => {
    await wedge(page, 'Merch').focus()
    const at = (key: string, label: string) => ({ key, focused: `pltly-pie-wedge:${label}`, pulled: [label], pinned: [label] })
    expect(await steps(page, ['Enter', 'ArrowRight', 'ArrowRight', 'ArrowLeft'])).toEqual([
      at('Enter', 'Merch'),
      at('ArrowRight', 'Interest'),
      at('ArrowRight', 'Donations'),
      at('ArrowLeft', 'Interest'),
    ])
  })

  test('legend rows step down and up', async ({ page }) => {
    await row(page, 'Events').focus()
    const at = (key: string, label: string) => ({ key, focused: `pltly-pie-legend-row:${label}`, pulled: [label], pinned: [] })
    expect(await steps(page, ['ArrowDown', 'ArrowUp', 'ArrowUp'])).toEqual([
      at('ArrowDown', 'Merch'),
      at('ArrowUp', 'Events'),
      at('ArrowUp', 'Grants'),
    ])
  })
})

test.describe('tip', () => {
  const PIE = '[data-name="pie-expenses"]'
  /** The tip's lines, and whether its box is inside the chart's. */
  const tip = (page: Page) => page.locator(PIE).evaluate(el => {
    const g = el.querySelector('.pltly-pie-tip')
    if (!g) return null
    const svg = el.querySelector('svg')!
    const n = (e: Element, a: string) => Number(e.getAttribute(a))
    const rect = g.querySelector('rect')!
    return {
      lines: [...g.querySelectorAll('tspan')].map(t => t.textContent!),
      inside: n(rect, 'x') >= 0 && n(rect, 'y') >= 0 && n(rect, 'x') + n(rect, 'width') <= n(svg, 'width') && n(rect, 'y') + n(rect, 'height') <= n(svg, 'height'),
    }
  })
  const groceries = async (page: Page) => {
    const box = (await page.locator(`${PIE} .pltly-pie-label text`, { hasText: '19%' }).boundingBox())!
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }

  test('a pie with no hole or legend: the active wedge\'s name, value and percent, beside it; leaving hides it', async ({ page }) => {
    await page.goto('/pie.html?q=pie-expenses')
    await page.waitForSelector(`${PIE} .pltly-pie-wedge`)
    expect(await tip(page)).toBeNull()
    const { x, y } = await groceries(page)
    await page.mouse.move(x, y)
    await settle(page)
    expect(await tip(page)).toEqual({ lines: ['Groceries', '620 · 19%'], inside: true })
    await away(page)
    await settle(page)
    expect(await tip(page)).toBeNull()
  })

  test('a wedge labeled outside: the tip takes its label\'s place', async ({ page }) => {
    await page.goto('/pie.html?q=pie-expenses')
    await page.waitForSelector(`${PIE} .pltly-pie-wedge`)
    const outside = () => page.locator(PIE).evaluate(el => [...el.querySelectorAll('.pltly-pie-label')].filter(g => g.querySelector('polyline')).map(g => g.querySelector('text')?.textContent ?? null))
    // Which wedges are labeled outside depends on the font's widths; the smallest, last clockwise, is in any
    const before = await outside()
    expect(before.at(-1)).toBe('Streaming 0.9%')
    await page.locator(`${PIE} .pltly-pie-wedge[data-label="Streaming"]`).focus()
    await settle(page)
    expect(await tip(page)).toEqual({ lines: ['Streaming', '28 · 0.9%'], inside: true })
    expect(await outside()).toEqual([...before.slice(0, -1), null])
  })

  test('a donut shows it in its middle, with no tip', async ({ page }) => {
    const { x, y } = await onWedge(page, '33%')
    await page.mouse.move(x, y)
    await settle(page)
    expect(await page.locator(`${DONUT} .pltly-pie-tip`).count()).toBe(0)
    expect((await state(page)).center).toEqual(['Grants', '$30k · 33%'])
  })

  test.describe('touch', () => {
    test.use({ hasTouch: true })
    test('a tap shows it', async ({ page }) => {
      await page.goto('/pie.html?q=pie-expenses')
      await page.waitForSelector(`${PIE} .pltly-pie-wedge`)
      const { x, y } = await groceries(page)
      await page.touchscreen.tap(x, y)
      await settle(page)
      expect(await tip(page)).toEqual({ lines: ['Groceries', '620 · 19%'], inside: true })
    })
  })
})

test.describe('touch', () => {
  test.use({ hasTouch: true })

  test('a tap pins a wedge, and a tap elsewhere unpins it', async ({ page }) => {
    const { x, y } = await onWedge(page, '33%')
    await page.touchscreen.tap(x, y)
    await settle(page)
    expect(await state(page)).toEqual({ pulled: ['Grants'], faded: OTHERS('Grants'), pinned: ['Grants'], bold: ['Grants'], center: ['Grants', '$30k · 33%'] })
    const h1 = (await page.locator('h1').boundingBox())!
    await page.touchscreen.tap(h1.x + 10, h1.y + 10)
    await settle(page)
    expect(await state(page)).toEqual(IDLE)
  })
})

test('no `width`: as wide as its container, redrawn when that changes', async ({ page }) => {
  await page.goto('/pie.html?q=auto-width')
  const svg = page.locator('[data-name="auto-width"] svg.pltly-pie')
  const size = () => svg.evaluate(el => [el.getAttribute('width'), el.getAttribute('height')].map(Number))
  await expect.poll(size).toEqual([480, 300])
  await page.locator('[data-name="auto-width"] input[type="range"]').fill('300')
  await expect.poll(size).toEqual([300, 300])
})
