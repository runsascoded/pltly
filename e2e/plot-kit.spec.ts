/**
 * The plot kit on both backends (`demo/plot-kit.html`): `usePlotAreaWidth` reports the drawn plot
 * area, the figure follows its container's height, and `legendBelow`'s margin holds the legend, so
 * the plot area keeps its height however many rows the legend takes. `seriesTraces`' value labels fit
 * narrow bars: turned, then only where they stand clear.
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

  test(`${backend}: measures a plot that mounts after a "Loading…" state`, async ({ page }) => {
    await open(page, backend, 'w=600&late=300')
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

interface Labels {
  /** Each drawn label's text, and its font px as drawn. */
  labels: [string, number][]
  /** Labels over another label, or over a bar they aren't centered on. */
  overlaps: [string, string][]
  /** The label buttons: the pressed one, and those disabled. */
  pressed: string
  disabled: string[]
}

const valueLabels = (page: Page, backend: Backend): Promise<Labels> => page.evaluate(b => {
  const root = document.querySelector(`[data-plot="${b}"]`)!
  const [texts, bars] = (b === 'plotly' ? ['.bartext, .annotation-text', '.bars .point > path'] : ['.pltly-bartext, .pltly-annotation-text text', '.pltly-bars path'])
    .map(css => Array.from(root.querySelectorAll<SVGGraphicsElement>(css), el => ({ el, text: el.textContent!, box: el.getBoundingClientRect() })).filter(d => d.box.width > 0))
  const overlap = ({ box: p }: typeof texts[0], { box: q }: typeof texts[0]) =>
    Math.min(p.right, q.right) - Math.max(p.left, q.left) > 0.5 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 0.5
  const centered = ({ box: p }: typeof texts[0], { box: q }: typeof texts[0]) => Math.abs(p.left + p.right - q.left - q.right) < 1
  const buttons = Array.from(document.querySelectorAll('[aria-label="labels"] button')) as HTMLButtonElement[]
  return {
    labels: texts.map(({ el, text }) => { const { a, b } = el.getScreenCTM()!; return [text, Math.round(parseFloat(getComputedStyle(el).fontSize) * Math.hypot(a, b) * 10) / 10] }),
    overlaps: texts.flatMap((t, i) => [
      ...texts.slice(i + 1).filter(u => overlap(t, u)).map((u): [string, string] => [t.text, u.text]),
      ...bars.filter(bar => !centered(t, bar) && overlap(t, bar)).map((): [string, string] => [t.text, 'bar']),
    ]),
    pressed: buttons.find(x => x.getAttribute('aria-pressed') === 'true')!.getAttribute('aria-label')!,
    disabled: buttons.filter(x => x.disabled).map(x => x.getAttribute('aria-label')!),
  }
}, backend)

/** The labels, all at their full 11px. */
const fullSize = (texts: string): [string, number][] => texts.split(' ').map(t => [t, 11])

for (const backend of ['plotly', 'svg'] as const) {
  test(`${backend}: on bars too narrow for labels inside, the totals that stand clear`, async ({ page }) => {
    await open(page, backend, 'x=hours&t=i&w=390')
    await expect.poll(() => valueLabels(page, backend)).toEqual({
      labels: fullSize('2.9M 2.8M 2.8M 2.8M 2.8M 2.7M 2.8M 2.7M 2.8M'),
      overlaps: [],
      pressed: 'out',
      disabled: ['in'],
    })
  })

  test(`${backend}: grouped bars' labels, turned at full size, then only those that stand clear`, async ({ page }) => {
    await open(page, backend, 'm=g&t=o&w=900')
    await expect.poll(() => valueLabels(page, backend)).toEqual({
      labels: fullSize([
        '1.9M 2.1M 2.3M 2M 2.2M 1.9M 880k 2.3M 2M 2.2M 1.9M',
        '310k 334k 358k 350k 318k 342k 310k 334k 358k 326k',
        '240k 231k 222k 213k 204k 195k 186k 177k 168k 159k 150k',
        '30k 36k 42k 48k 54k 60k 66k 72k 78k 84k 90k',
      ].join(' ')),
      overlaps: [],
      pressed: 'out',
      disabled: ['in'],
    })
    await page.locator('input[type=range]').fill('500')
    await expect.poll(() => valueLabels(page, backend)).toEqual({
      labels: fullSize('1.9M 2.1M 2.3M 2M 2.2M 1.9M 880k 2.3M 2M 2.2M 1.9M'),
      overlaps: [],
      pressed: 'out',
      disabled: ['in'],
    })
  })
}

/** The label buttons (`[mode, disabled]`), why those disabled are, and where the next control group starts. */
const labelButtons = (page: Page) => page.evaluate(() => ({
  buttons: Array.from(document.querySelectorAll<HTMLButtonElement>('[aria-label="labels"] button'), b => [b.getAttribute('aria-label'), b.disabled]),
  off: document.querySelector('[aria-label="labels off"]')!.textContent,
  nextX: Math.round(document.querySelector('[aria-label="legend click"]')!.getBoundingClientRect().left),
}))

test("label buttons stay put: those a plot can't draw are disabled, saying why", async ({ page }) => {
  await open(page, 'plotly', 'w=900')
  const { nextX } = await labelButtons(page)
  await expect.poll(() => labelButtons(page)).toEqual({ buttons: [['off', false], ['in', false], ['out', false]], off: '', nextX })
  await page.locator('[aria-label="values"] button[aria-label="pct"]').click()
  await expect.poll(() => labelButtons(page)).toEqual({ buttons: [['off', false], ['in', false], ['out', true]], off: 'Above: every stack is 100%', nextX })
  await page.locator('[aria-label="mode"] button[aria-label="lines"]').click()
  await expect.poll(() => labelButtons(page)).toEqual({
    buttons: [['off', false], ['in', true], ['out', true]],
    off: 'Inside: lines have no value labels; Above: lines have no value labels',
    nextX,
  })
})
