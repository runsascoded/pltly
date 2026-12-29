/**
 * `legend.swatch` / `legend.label` (`specs/done/legend-targets.md`), on both backends: each part of a legend item with
 * its own click (pin, toggle) and hover (its trace, its `legendgroup`). A swatch's toggle hides its trace and draws the
 * swatch hollow; `showall` adds "Hide all" / "Show all"; `onLegendItem` hears each part's hover, unhover and click, and
 * returning `false` skips pltly's own action.
 */
import { test, expect, type Page } from '@playwright/test'

type Backend = 'plotly' | 'svg'
const BACKENDS: Backend[] = ['plotly', 'svg']
const ITEM = { plotly: '.infolayer .legend .traces', svg: '.pltly-legend-item' }
const TEXT = { plotly: '.legendtext', svg: 'text' }
const root = (id: string, backend: Backend) => `[data-plot="${id}"][data-backend="${backend}"]`

async function open(page: Page, id: string, backend: Backend) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=${backend}`)
  await page.locator(`${root(id, backend)} ${ITEM[backend]}`).first().waitFor()
}

/** A point on an item's swatch (left of its text) or its label */
async function part(page: Page, id: string, backend: Backend, name: string, target: 'swatch' | 'label') {
  const item = page.locator(`${root(id, backend)} ${ITEM[backend]}`).filter({ has: page.locator(TEXT[backend], { hasText: name }) })
  const text = (await item.locator(TEXT[backend]).first().boundingBox())!
  return { x: Math.round(target === 'swatch' ? text.x - 20 : text.x + 8), y: Math.round(text.y + text.height / 2) }
}

/** Point at an item's part, then click it (a pause between, as a pointer: plotly's legend redraws on a click) */
async function click(page: Page, id: string, backend: Backend, name: string, target: 'swatch' | 'label') {
  const p = await part(page, id, backend, name, target)
  await page.mouse.move(p.x, p.y)
  await page.waitForTimeout(120)
  await page.mouse.click(p.x, p.y)
  await page.waitForTimeout(120)
}

async function hover(page: Page, id: string, backend: Backend, name: string, target: 'swatch' | 'label') {
  const p = await part(page, id, backend, name, target)
  await page.mouse.move(p.x, p.y, { steps: 3 })
}

/** Off the legend and the plot */
const away = (page: Page) => page.mouse.move(5, 5)

/** Each trace: hidden (not drawn), faded, or on */
const looks = (page: Page, id: string, backend: Backend) => page.evaluate(([id, backend]) => {
  return window.interactState(id, backend as 'plotly' | 'svg').traces.map(t => !t.drawn ? 'hidden' : t.opacity === 1 ? 'on' : 'faded')
}, [id, backend])

/** The legend's items, in order: names, and whether each swatch is hollow (by its class, and as drawn: a line's
 *  dashes) */
const legend = (page: Page, id: string, backend: Backend) => page.evaluate(([id, backend]) => {
  const plotly = backend === 'plotly'
  const items = document.querySelectorAll(`[data-plot="${id}"][data-backend="${backend}"] ${plotly ? '.infolayer .legend .traces' : '.pltly-legend-item'}`)
  return [...items].map(it => {
    const name = it.querySelector(plotly ? '.legendtext' : 'text')!.textContent
    const marked = plotly ? it.classList.contains('pltly-legend-hollow') : !!it.querySelector('.pltly-legend-hollow')
    const line = it.querySelector(plotly ? '.legendlines path' : '.pltly-legend-hollow line')
    const dash = line ? (plotly ? (line as SVGElement).style.strokeDasharray : line.getAttribute('stroke-dasharray')) : null
    return marked ? `${name} (hollow, dash ${dash})` : name
  })
}, [id, backend])

const logs = (page: Page, key: string) => page.evaluate(k => window.legendItemLogs[k] ?? [], key)
/** `onActiveTraceChange`'s calls, after its first (`null`, at mount) */
const active = async (page: Page, key: string) => {
  const [first, ...rest] = await page.evaluate(k => window.interactLogs[k] ?? [], key)
  expect(first).toBeNull()
  return rest
}

for (const backend of BACKENDS) {
  test.describe(backend, () => {
    const id = 'legend-toggle'
    const key = `${id}:${backend}`

    test('a swatch click hides its trace (its swatch hollow), and shows it again', async ({ page }) => {
      await open(page, id, backend)
      await click(page, id, backend, 'Injuries', 'swatch')
      // (the pointer still on its swatch: a hidden trace isn't hovered, so the others don't fade)
      await expect.poll(() => looks(page, id, backend)).toEqual(['on', 'hidden', 'on'])
      await away(page)
      expect(await looks(page, id, backend)).toEqual(['on', 'hidden', 'on'])
      expect(await legend(page, id, backend)).toEqual(['Crashes', 'Injuries (hollow, dash 1, 3)', 'Deaths', 'Hide all'].map(s => backend === 'svg' ? s.replace('1, 3', '1 3') : s))
      expect(await logs(page, key)).toEqual(['hover swatch Injuries', 'click swatch Injuries', 'hidden: Injuries', 'unhover swatch Injuries'])
      // nothing pinned, the hover gone with the trace
      expect(await active(page, key)).toEqual(['Injuries', null])

      await click(page, id, backend, 'Injuries', 'swatch')
      await away(page)
      await expect.poll(() => looks(page, id, backend)).toEqual(['on', 'on', 'on'])
      expect(await legend(page, id, backend)).toEqual(['Crashes', 'Injuries', 'Deaths', 'Hide all'])
      expect((await logs(page, key)).slice(4)).toEqual(['hover swatch Injuries', 'click swatch Injuries', 'hidden: ', 'unhover swatch Injuries'])
    })

    test('a label click pins its trace', async ({ page }) => {
      await open(page, id, backend)
      await click(page, id, backend, 'Crashes', 'label')
      await away(page)
      await expect.poll(() => looks(page, id, backend)).toEqual(['on', 'faded', 'faded'])
      expect(await active(page, key)).toEqual(['Crashes'])
      expect(await logs(page, key)).toEqual(['hover label Crashes', 'click label Crashes', 'unhover label Crashes'])
    })

    test('the pointer from swatch to label: an unhover and a hover', async ({ page }) => {
      await open(page, id, backend)
      await hover(page, id, backend, 'Deaths', 'swatch')
      await hover(page, id, backend, 'Deaths', 'label')
      await away(page)
      await expect.poll(() => logs(page, key)).toEqual(['hover swatch Deaths', 'unhover swatch Deaths', 'hover label Deaths', 'unhover label Deaths'])
    })

    test('a label click on a hidden trace shows and pins it; hiding the pinned trace unpins it', async ({ page }) => {
      await open(page, id, backend)
      await click(page, id, backend, 'Injuries', 'swatch')
      await click(page, id, backend, 'Injuries', 'label')
      await away(page)
      await expect.poll(() => looks(page, id, backend)).toEqual(['faded', 'on', 'faded'])
      expect(await active(page, key)).toEqual(['Injuries', null, 'Injuries'])

      await click(page, id, backend, 'Injuries', 'swatch')
      await away(page)
      await expect.poll(() => looks(page, id, backend)).toEqual(['on', 'hidden', 'on'])
      expect(await active(page, key)).toEqual(['Injuries', null, 'Injuries', null])
    })

    test('"Hide all" hides every trace, "Show all" shows them', async ({ page }) => {
      await open(page, id, backend)
      await click(page, id, backend, 'Hide all', 'label')
      await away(page)
      await expect.poll(() => looks(page, id, backend)).toEqual(['hidden', 'hidden', 'hidden'])
      const dash = backend === 'svg' ? '1 3' : '1, 3'
      expect(await legend(page, id, backend)).toEqual(['Crashes', 'Injuries', 'Deaths'].map(n => `${n} (hollow, dash ${dash})`).concat('Show all'))
      // (no hover, click or pin of its own)
      expect(await logs(page, key)).toEqual(['hidden: Crashes, Injuries, Deaths'])
      expect(await active(page, key)).toEqual([])

      await click(page, id, backend, 'Show all', 'label')
      await away(page)
      await expect.poll(() => looks(page, id, backend)).toEqual(['on', 'on', 'on'])
      expect(await legend(page, id, backend)).toEqual(['Crashes', 'Injuries', 'Deaths', 'Hide all'])
      expect(await logs(page, key)).toEqual(['hidden: Crashes, Injuries, Deaths', 'hidden: '])
    })

    test("`itemclick: 'toggle'`: a label click hides its trace too", async ({ page }) => {
      const id = 'legend-toggle-all'
      const yRange = () => page.evaluate(([id, b]) => window.interactState(id, b as 'plotly' | 'svg').y.range.map(v => Math.round(v * 100) / 100), [id, backend])
      await open(page, id, backend)
      expect(await yRange()).toEqual([9.5, 39.5])
      await click(page, id, backend, 'Deaths', 'label')
      await away(page)
      await expect.poll(() => looks(page, id, backend)).toEqual(['on', 'on', 'hidden'])
      expect(await active(page, `${id}:${backend}`)).toEqual(['Deaths', null])
      // the y axis fits what's left (plotly pins its ranges after the hover's fade: a toggle undoes that)
      expect(await yRange()).toEqual([10.17, 26.83])
      if (backend === 'svg') {
        // the parts act the same: one hit region per item
        expect(await page.locator(`${root(id, backend)} .pltly-legend-hit`).count()).toBe(3)
        expect(await page.locator(`${root(id, backend)} .pltly-legend-swatch-hit`).count()).toBe(0)
      }
    })

    test("`label.hover: 'group'`: a label lights up its group, a swatch its own trace", async ({ page }) => {
      const id = 'legend-group-hover'
      await open(page, id, backend)
      await hover(page, id, backend, 'Office PM2.5', 'label')
      await expect.poll(() => looks(page, id, backend)).toEqual(['on', 'on', 'faded', 'faded'])
      await hover(page, id, backend, 'Office PM2.5', 'swatch')
      await expect.poll(() => looks(page, id, backend)).toEqual(['on', 'faded', 'faded', 'faded'])
      await hover(page, id, backend, 'Bedroom CO₂', 'label')
      await expect.poll(() => looks(page, id, backend)).toEqual(['faded', 'faded', 'on', 'on'])
      await away(page)
      await expect.poll(() => looks(page, id, backend)).toEqual(['on', 'on', 'on', 'on'])
    })

    test('`onLegendItem` returning false: the click does nothing of pltly\'s', async ({ page }) => {
      const id = 'legend-group-hover'
      const key = `${id}:${backend}`
      // (the fixture's swatch clicks are the app's)
      await open(page, id, backend)
      await click(page, id, backend, 'Bedroom PM2.5', 'swatch')
      await away(page)
      await expect.poll(() => looks(page, id, backend)).toEqual(['on', 'on', 'on', 'on'])
      expect(await active(page, key)).toEqual(['Bedroom PM2.5', null])
      expect(await logs(page, key)).toEqual(['hover swatch Bedroom PM2.5', 'click swatch Bedroom PM2.5', 'unhover swatch Bedroom PM2.5'])

      await click(page, id, backend, 'Bedroom PM2.5', 'label')
      await away(page)
      await expect.poll(() => looks(page, id, backend)).toEqual(['faded', 'faded', 'on', 'faded'])
      expect(await active(page, key)).toEqual(['Bedroom PM2.5', null, 'Bedroom PM2.5'])
    })
  })
}
