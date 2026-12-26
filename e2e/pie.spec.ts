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
