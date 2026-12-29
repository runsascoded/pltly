/**
 * `useCustomHover` gives the same state (hovered x, groups, tooltip position) on both backends, for
 * both ways of wiring it up: `<Plot customHover>`, and by hand via `onHover` / `onUnhover`.
 * `demo/src/custom-hover.tsx` renders one plot per page load; see there.
 *
 * Touch is compared with the fork only (3.3.1, what consumers run): stock plotly 2.35.3 emits
 * `plotly_click` twice per tap (from the touch, then from the browser's emulated mouse events), so
 * tap-to-toggle turns itself straight back off there.
 */
import { test, expect, type Page } from '@playwright/test'
import { CUSTOM_HOVER_FIXTURES } from '../demo/src/custom-hover-configs'
import type { CustomHoverC } from '../demo/src/custom-hover'

type Backend = 'plotly' | 'svg'
type Wiring = 'prop' | 'events'

const plotSelector = (b: Backend) => b === 'plotly' ? '.nsewdrag' : '.pltly-plot-bg'
/** Past plotly's 50ms hover throttle and the hook's 50ms unhover delay. */
const SETTLE_MS = 150
const IDLE: CustomHoverC = { isActive: false, x: null, groups: [], position: null }

/** Fractions of the plot area's width, hovered at mid-height: near (not on) the 10-point line
 *  fixtures' points 1, 3, 6, 8 and 10, within plotly's 20px `hoverdistance`. */
const AT = [0.02, 0.24, 0.54, 0.79, 0.98]

async function open(page: Page, id: string, backend: Backend, wiring: Wiring, query = '') {
  await page.goto(`/custom-hover.html?fixture=${id}&backend=${backend}&wiring=${wiring}${query}`)
  const plot = page.locator(plotSelector(backend)).first()
  await plot.waitFor()
  const box = (await plot.boundingBox())!
  return {
    at: (f: number) => [box.x + f * box.width, box.y + box.height / 2] as const,
    /** The hook's state, with the position rounded (plotly's scales and ours agree to < 0.01px). */
    state: async (): Promise<CustomHoverC> => {
      await page.waitForTimeout(SETTLE_MS)
      const s = await page.evaluate(k => window.customHover[k], `${id}:${backend}:${wiring}`)
      const round = (v: number) => Math.round(v * 10) / 10
      return { ...s, position: s.position && { x: round(s.position.x), y: round(s.position.y) } }
    },
  }
}

async function mouseRun(page: Page, id: string, backend: Backend, wiring: Wiring) {
  const { at, state } = await open(page, id, backend, wiring)
  const states: CustomHoverC[] = []
  for (const f of AT) {
    await page.mouse.move(...at(f))
    states.push(await state())
  }
  await page.mouse.move(1, 1)
  const after = await state()
  const native = await page.locator(backend === 'plotly' ? '.hoverlayer > *' : '.pltly-hover > *').count()
  return { states, after, native }
}

for (const { id } of CUSTOM_HOVER_FIXTURES) {
  for (const wiring of ['prop', 'events'] as const) {
    test(`mouse: ${id}, via ${wiring}`, async ({ page }) => {
      const plotly = await mouseRun(page, id, 'plotly', wiring)
      const svg = await mouseRun(page, id, 'svg', wiring)
      expect(plotly.states.map(s => s.isActive && s.position !== null)).toEqual(AT.map(() => true))
      expect({ after: plotly.after, native: plotly.native }).toEqual({ after: IDLE, native: 0 })
      expect(svg).toEqual(plotly)
    })
  }
}

test.describe('touch', () => {
  test.use({ hasTouch: true })
  /** Past Chrome's native double-tap window. */
  const RETAP_MS = 450

  /** Tap a point, another, the same one again (toggles off), one more, then off the plot. */
  async function touchRun(page: Page, backend: Backend) {
    const { at, state } = await open(page, 'lines', backend, 'prop')
    const states: CustomHoverC[] = []
    for (const f of [0.24, 0.79, 0.79, 0.54]) {
      await page.touchscreen.tap(...at(f))
      states.push(await state())
      await page.waitForTimeout(RETAP_MS)
    }
    await page.touchscreen.tap(3, 3)
    return { states, tapOff: await state() }
  }

  test('tap shows, moves, toggles off; tap off the plot dismisses', async ({ page }) => {
    const svg = await touchRun(page, 'svg')
    expect(svg.states.map(s => s.x)).toEqual([3, 8, null, 6])
    expect(svg.tapOff).toEqual(IDLE)
    const plotly = await touchRun(page, 'plotly')
    const isStock = await page.evaluate(() => window.plotlyVersion!.startsWith('2.'))
    if (isStock) expect(plotly.states.map(s => s.x)).toEqual([null, null, null, null])
    else expect(svg).toEqual(plotly)
  })
})

test('`HoverBox`: the page\'s colors, light or dark (following a change); `--pltly-hover-*` override them', async ({ page }) => {
  const { at } = await open(page, CUSTOM_HOVER_FIXTURES[0].id, 'svg', 'prop', '&theme=light')
  await page.mouse.move(...at(AT[2]))
  const box = page.locator('.tooltip')
  const colors = () => box.evaluate(e => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color])
  // (`LIGHT_THEME`'s `bg` and `font`, then `DARK_THEME`'s)
  expect(await colors()).toEqual(['rgb(255, 255, 255)', 'rgb(33, 37, 41)'])
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark' })
  await expect.poll(colors).toEqual(['rgb(26, 26, 46)', 'rgb(228, 228, 228)'])
  await page.evaluate(() => document.documentElement.style.setProperty('--pltly-hover-bg', 'rgb(1, 2, 3)'))
  expect(await colors()).toEqual(['rgb(1, 2, 3)', 'rgb(228, 228, 228)'])
})
