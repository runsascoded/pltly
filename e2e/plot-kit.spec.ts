/**
 * The plot kit on both backends (`demo/plot-kit.html`): `usePlotAreaWidth` reports the drawn plot
 * area, the figure follows its container's height, and `legendBelow`'s margin holds the legend, so
 * the plot area keeps its height however many rows the legend takes.
 */
import { test, expect, type Page } from '@playwright/test'

type Backend = 'plotly' | 'svg'

const PLOT_AREA = { plotly: '.nsewdrag', svg: '.pltly-plot-bg' }

interface Drawn {
  /** What `usePlotAreaWidth` returned, and the plot area's actual size. */
  hook: number
  area: [number, number]
  figure: number
  container: number
  ticks: string[]
}

const drawn = (page: Page, backend: Backend): Promise<Drawn> => page.evaluate(([b, area]) => {
  const root = document.querySelector(`[data-plot="${b}"]`)!
  const { width, height } = root.querySelector(area)!.getBoundingClientRect()
  const labels = root.querySelectorAll(b === 'plotly' ? '.xtick > text' : '.pltly-xaxis text')
  return {
    hook: Number(document.querySelector(`[data-width="${b}"]`)!.textContent),
    area: [Math.round(width), Math.round(height)],
    figure: Math.round(root.querySelector(b === 'plotly' ? 'svg.main-svg' : 'svg')!.getBoundingClientRect().height),
    container: Math.round(root.firstElementChild!.getBoundingClientRect().height),
    ticks: Array.from(labels, l => l.textContent!),
  }
}, [backend, PLOT_AREA[backend]] as const)

async function open(page: Page, backend: Backend, params: string) {
  await page.goto(`/plot-kit.html?backend=${backend}&${params}`)
  await page.locator(`[data-plot="${backend}"] ${PLOT_AREA[backend]}`).first().waitFor()
}

const EVEN_YEARS = ["'14", "'16", "'18", "'20", "'22", "'24"]
const YEARS = Array.from({ length: 11 }, (_, i) => `'${14 + i}`)

for (const backend of ['plotly', 'svg'] as const) {
  test(`${backend}: ticks and legend fit the measured plot area, which keeps its height`, async ({ page }) => {
    await open(page, backend, 'w=600')
    await expect.poll(() => drawn(page, backend)).toEqual({ hook: 540, area: [540, 280], figure: 357, container: 357, ticks: YEARS })
    // narrower: the legend wraps to a second row, and the figure grows by it
    await page.locator('input[type=range]').fill('340')
    await expect.poll(() => drawn(page, backend)).toEqual({ hook: 280, area: [280, 280], figure: 376, container: 376, ticks: EVEN_YEARS })
    await page.locator('input[type=range]').fill('600')
    await expect.poll(() => drawn(page, backend)).toEqual({ hook: 540, area: [540, 280], figure: 357, container: 357, ticks: YEARS })
  })

  test(`${backend}: the figure follows a container height set by CSS alone`, async ({ page }) => {
    await open(page, backend, 'w=600')
    await expect.poll(async () => (await drawn(page, backend)).figure).toBe(357)
    await page.evaluate(b => { (document.querySelector(`[data-plot="${b}"]`)!.firstElementChild as HTMLElement).style.height = '457px' }, backend)
    // (`legend.y` is a share of the plot's height, so the legend moves 7px further down)
    await expect.poll(async () => { const { figure, area } = await drawn(page, backend); return [figure, area] }).toEqual([457, [540, 373]])
  })
}
