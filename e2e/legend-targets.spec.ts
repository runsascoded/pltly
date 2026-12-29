/**
 * `legend.swatch` / `legend.label` (`specs/done/legend-targets.md`), on both backends: each part of a legend item with
 * its own click (pin, toggle) and hover (its trace, its `legendgroup`). A swatch's toggle hides its trace and draws the
 * swatch hollow; `showall` adds "Hide all" / "Show all"; `onLegendItem` hears each part's hover, unhover and click, and
 * returning `false` skips pltly's own action. Shapes with `showlegend` are items too: a swatch hides the shape and its
 * `legendgroup`'s. The SVG legend takes the keyboard (one tab stop), and its hit regions are 24px tall on touch; the
 * HTML `<LegendItem onTarget>` splits its parts the same way.
 */
import { test, expect, devices, type Page } from '@playwright/test'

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
    return marked ? `${name} (hollow${dash ? `, dash ${dash}` : ''})` : name
  })
}, [id, backend])

/** The shapes drawn: their indices in `layout.shapes` */
const shapes = (page: Page, id: string, backend: Backend) => page.evaluate(([id, backend]) => {
  const paths = document.querySelectorAll(`[data-plot="${id}"][data-backend="${backend}"] ${backend === 'plotly' ? '.shapelayer path' : '.pltly-shapes-below path, .pltly-shapes-above path'}`)
  return [...paths].map(p => Number(p.getAttribute('data-index'))).sort((a, b) => a - b)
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

    test('"Hide all" unpins the pinned trace', async ({ page }) => {
      await open(page, id, backend)
      await click(page, id, backend, 'Crashes', 'label')
      await click(page, id, backend, 'Hide all', 'label')
      await away(page)
      await expect.poll(() => looks(page, id, backend)).toEqual(['hidden', 'hidden', 'hidden'])
      expect(await active(page, key)).toEqual(['Crashes', null])
      await click(page, id, backend, 'Show all', 'label')
      await away(page)
      await expect.poll(() => looks(page, id, backend)).toEqual(['on', 'on', 'on'])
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

    test('tips: each part its own (split by them alone), over the part, in its text color; leaving hides it', async ({ page }) => {
      const id = 'legend-tips'
      await open(page, id, backend)
      /** The tip: its text, whether it's over the part (its middle within it, its bottom above the item), and in the
       *  item's text color */
      const tip = (name: string, target: 'swatch' | 'label') => page.evaluate(([root, item, text, name, target]) => {
        const t = document.querySelector('.pltly-legend-tip')
        if (!t) return null
        const it = [...document.querySelectorAll(`${root} ${item}`)].find(e => e.querySelector(text)!.textContent === name)!
        const [ib, tb] = [it.getBoundingClientRect(), it.querySelector(text)!.getBoundingClientRect()]
        const [lo, hi] = target === 'swatch' ? [ib.left, tb.left] : [tb.left, ib.right]
        const b = t.getBoundingClientRect()
        const mid = b.left + b.width / 2
        const color = getComputedStyle(t).backgroundColor === getComputedStyle(it.querySelector(text)!).fill
        return { text: t.textContent, over: lo <= mid && mid <= hi && b.bottom <= ib.top, color }
      }, [root(id, backend), ITEM[backend], TEXT[backend], name, target] as const)
      await hover(page, id, backend, 'Injuries', 'swatch')
      await expect.poll(() => tip('Injuries', 'swatch')).toEqual({ text: "Injuries's line", over: true, color: true })
      await hover(page, id, backend, 'Injuries', 'label')
      await expect.poll(() => tip('Injuries', 'label')).toEqual({ text: 'Click to pin Injuries', over: true, color: true })
      await hover(page, id, backend, 'Deaths', 'swatch')
      await expect.poll(() => tip('Deaths', 'swatch')).toEqual({ text: "Deaths's line", over: true, color: true })
      await away(page)
      await expect(page.locator('.pltly-legend-tip')).toHaveCount(0)
    })

    test("tips from `legendTip`: by each item's state, asked again as it changes", async ({ page }) => {
      const id = 'legend-tips-fn'
      await open(page, id, backend)
      const tips = () => page.locator('.pltly-legend-tip').allTextContents()
      await hover(page, id, backend, 'Easter', 'swatch')
      await expect.poll(tips).toEqual(["Hide Easter's marks"])
      // (the pointer stays on it)
      await click(page, id, backend, 'Easter', 'swatch')
      await expect.poll(tips).toEqual(['Mark Easter on each row'])
      expect(await shapes(page, id, backend)).toEqual([3])
      await hover(page, id, backend, 'Thanksgiving', 'label')
      await expect.poll(tips).toEqual(['Line the rows up on Thanksgiving'])
      await away(page)
      await expect.poll(tips).toEqual([])
      if (backend === 'svg') {
        expect(await page.evaluate(r => [...document.querySelectorAll(`${r} .pltly-legend-item`)].map(g => g.getAttribute('aria-description')), root(id, backend))).toEqual([
          'Line the rows up on Easter. Shift+Enter: Mark Easter on each row', "Line the rows up on Thanksgiving. Shift+Enter: Hide Thanksgiving's marks", null,
        ])
      }
    })

    test('a `legendTip` splits parts that act alike', async ({ page }) => {
      const id = 'legend-tips-fn-alike'
      await open(page, id, backend)
      const tips = () => page.locator('.pltly-legend-tip').allTextContents()
      await hover(page, id, backend, 'Injuries', 'swatch')
      await expect.poll(tips).toEqual(['The swatch: hide Injuries'])
      await hover(page, id, backend, 'Injuries', 'label')
      await expect.poll(tips).toEqual(['The label: hide Injuries'])
      await click(page, id, backend, 'Injuries', 'label')
      await expect.poll(tips).toEqual(['The label: show Injuries'])
      await expect.poll(() => looks(page, id, backend)).toEqual(['on', 'hidden', 'on'])
    })

    test.describe('shapes as legend items', () => {
      const id = 'legend-shapes'
      const key = `${id}:${backend}`
      const dash = backend === 'svg' ? '1 3' : '1, 3'

      test("a swatch hides its shape and its group's; the label is the app's", async ({ page }) => {
        await open(page, id, backend)
        expect(await shapes(page, id, backend)).toEqual([0, 1, 2, 3])
        expect(await legend(page, id, backend)).toEqual(['Easter', 'Thanksgiving', 'Hide all'])

        // (Easter's three ticks: the first has its item, the others share its `legendgroup`)
        await click(page, id, backend, 'Easter', 'swatch')
        await away(page)
        await expect.poll(() => shapes(page, id, backend)).toEqual([3])
        expect(await legend(page, id, backend)).toEqual([`Easter (hollow, dash ${dash})`, 'Thanksgiving', 'Hide all'])
        await click(page, id, backend, 'Thanksgiving', 'swatch')
        await away(page)
        await expect.poll(() => shapes(page, id, backend)).toEqual([])
        expect(await legend(page, id, backend)).toEqual([`Easter (hollow, dash ${dash})`, 'Thanksgiving (hollow)', 'Show all'])

        // the label: the app's (`label.click: false`), and a shape's item lights nothing up
        await hover(page, id, backend, 'Easter', 'label')
        expect(await looks(page, id, backend)).toEqual(['on'])
        await click(page, id, backend, 'Easter', 'label')
        await away(page)
        expect(await shapes(page, id, backend)).toEqual([])
        expect(await looks(page, id, backend)).toEqual(['on'])
        expect(await active(page, key)).toEqual([])

        await click(page, id, backend, 'Easter', 'swatch')
        await away(page)
        await expect.poll(() => shapes(page, id, backend)).toEqual([0, 1, 2])
        const item = (name: string, i: number) => (e: string) => `${e} ${name} (shape ${i}, curve -1)`
        expect(await logs(page, key)).toEqual([
          ...['hover swatch', 'click swatch'].map(item('Easter', 0)), 'hidden: Easter', 'unhover swatch Easter (shape 0, curve -1)',
          ...['hover swatch', 'click swatch'].map(item('Thanksgiving', 3)), 'hidden: Easter, Thanksgiving', 'unhover swatch Thanksgiving (shape 3, curve -1)',
          ...['hover label', 'click label', 'unhover label'].map(item('Easter', 0)),
          ...['hover swatch', 'click swatch'].map(item('Easter', 0)), 'hidden: Thanksgiving', 'unhover swatch Easter (shape 0, curve -1)',
        ])
      })

      test("a label that pins (the default) doesn't pin a shape", async ({ page }) => {
        const id = 'legend-shapes-pin'
        await open(page, id, backend)
        // (Easter is shape 0: on plotly, its item's `curveNumber` is 0, the line's)
        for (const name of ['Easter', 'Thanksgiving']) {
          await click(page, id, backend, name, 'label')
          await away(page)
        }
        await page.waitForTimeout(100)
        expect(await shapes(page, id, backend)).toEqual([0, 1, 2, 3])
        expect(await legend(page, id, backend)).toEqual(['Easter', 'Thanksgiving', 'Hide all'])
        expect(await looks(page, id, backend)).toEqual(['on'])
        expect(await active(page, `${id}:${backend}`)).toEqual([])
        expect(await logs(page, `${id}:${backend}`)).toEqual([
          ...['hover label', 'click label', 'unhover label'].map(e => `${e} Easter (shape 0, curve -1)`),
          ...['hover label', 'click label', 'unhover label'].map(e => `${e} Thanksgiving (shape 3, curve -1)`),
        ])
      })

      test('"Hide all" hides the shapes; "Show all" shows them', async ({ page }) => {
        await open(page, id, backend)
        await click(page, id, backend, 'Hide all', 'label')
        await away(page)
        await expect.poll(() => shapes(page, id, backend)).toEqual([])
        expect(await legend(page, id, backend)).toEqual([`Easter (hollow, dash ${dash})`, 'Thanksgiving (hollow)', 'Show all'])
        // (the line has no item)
        expect(await looks(page, id, backend)).toEqual(['on'])
        await click(page, id, backend, 'Show all', 'label')
        await away(page)
        await expect.poll(() => shapes(page, id, backend)).toEqual([0, 1, 2, 3])
        expect(await logs(page, key)).toEqual(['hidden: Easter, Thanksgiving', 'hidden: '])
      })
    })
  })
}

/** Tab until a legend item has the focus; its name */
async function tabTo(page: Page, sel: string) {
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab')
    const name = await page.evaluate(sel => {
      const el = document.activeElement
      return el?.matches(sel) ? el.getAttribute('aria-label') ?? el.textContent : null
    }, sel)
    if (name !== null) return name
  }
  throw new Error(`no ${sel} in the tab order`)
}

test.describe('svg: the keyboard', () => {
  const backend = 'svg'
  const id = 'legend-toggle'
  const key = `${id}:${backend}`
  /** The items' `tabindex`es, and which has the focus ring */
  const focus = (page: Page) => page.evaluate(root => [...document.querySelectorAll(`${root} .pltly-legend-item`)].map(g =>
    `${g.getAttribute('data-name')} ${g.getAttribute('tabindex')}${g.querySelector('.pltly-legend-focus') ? ' (ring)' : ''}`,
  ), root(id, backend))

  test('one tab stop; focus hovers the label, arrows step, Shift+Enter clicks the swatch, Enter the label', async ({ page }) => {
    await open(page, id, backend)
    expect(await tabTo(page, `${root(id, backend)} .pltly-legend-item`)).toBe('Crashes')
    await expect.poll(() => looks(page, id, backend)).toEqual(['on', 'faded', 'faded'])
    expect(await focus(page)).toEqual(['Crashes 0 (ring)', 'Injuries -1', 'Deaths -1', 'Hide all -1'])

    await page.keyboard.press('ArrowDown')
    await expect.poll(() => looks(page, id, backend)).toEqual(['faded', 'on', 'faded'])
    expect(await focus(page)).toEqual(['Crashes -1', 'Injuries 0 (ring)', 'Deaths -1', 'Hide all -1'])

    // the swatch: a toggle
    await page.keyboard.press('Shift+Enter')
    await expect.poll(() => looks(page, id, backend)).toEqual(['on', 'hidden', 'on'])
    // the label: a pin (which shows it); the pinned item is the tab stop
    await page.keyboard.press('Enter')
    await expect.poll(() => looks(page, id, backend)).toEqual(['faded', 'on', 'faded'])
    expect(await active(page, key)).toEqual(['Crashes', 'Injuries', null, 'Injuries'])

    // End: "Hide all", which Space clicks (and the pinned trace, hidden, is unpinned)
    await page.keyboard.press('End')
    expect(await focus(page)).toEqual(['Crashes -1', 'Injuries 0', 'Deaths -1', 'Hide all -1 (ring)'])
    await page.keyboard.press(' ')
    await expect.poll(() => looks(page, id, backend)).toEqual(['hidden', 'hidden', 'hidden'])
    expect(await active(page, key)).toEqual(['Crashes', 'Injuries', null, 'Injuries', null])
    // past the last, the first; Escape leaves the legend
    await page.keyboard.press('ArrowDown')
    expect(await focus(page)).toEqual(['Crashes 0 (ring)', 'Injuries -1', 'Deaths -1', 'Show all -1'])
    await page.keyboard.press('Escape')
    expect(await focus(page)).toEqual(['Crashes 0', 'Injuries -1', 'Deaths -1', 'Show all -1'])

    expect(await logs(page, key)).toEqual([
      'hover label Crashes', 'unhover label Crashes', 'hover label Injuries',
      'click swatch Injuries', 'hidden: Injuries', 'click label Injuries', 'hidden: ',
      'unhover label Injuries', 'hidden: Crashes, Injuries, Deaths', 'hover label Crashes', 'unhover label Crashes',
    ])
  })

  /** Each item's accessible name, and `aria-pressed` (`-`: none) */
  const aria = (page: Page, id: string) => page.evaluate(root => [...document.querySelectorAll(`${root} .pltly-legend-item`)].map(g =>
    `${g.getAttribute('aria-label')}: ${g.getAttribute('aria-pressed') ?? '-'}`,
  ), root(id, backend))

  test('what each item says: pressed when pinned (where a part pins), else when shown (where one toggles)', async ({ page }) => {
    await open(page, id, backend)
    expect(await aria(page, id)).toEqual(['Crashes: false', 'Injuries: false', 'Deaths: false', 'Hide all: -'])
    // (the pin says pressed; a hidden item's name says so)
    await click(page, id, backend, 'Injuries', 'swatch')
    await expect.poll(() => aria(page, id)).toEqual(['Crashes: false', 'Injuries, hidden: false', 'Deaths: false', 'Hide all: -'])
    await click(page, id, backend, 'Injuries', 'label')
    await expect.poll(() => aria(page, id)).toEqual(['Crashes: false', 'Injuries: true', 'Deaths: false', 'Hide all: -'])

    // shapes' items, which only toggle (the label: the app's)
    await open(page, 'legend-shapes', backend)
    expect(await aria(page, 'legend-shapes')).toEqual(['Easter: true', 'Thanksgiving: true', 'Hide all: -'])
    await click(page, 'legend-shapes', backend, 'Thanksgiving', 'swatch')
    await expect.poll(() => aria(page, 'legend-shapes')).toEqual(['Easter: true', 'Thanksgiving: false', 'Hide all: -'])
    // (and where the label pins a trace's item: a shape's can't be)
    await open(page, 'legend-shapes-pin', backend)
    await click(page, 'legend-shapes-pin', backend, 'Thanksgiving', 'swatch')
    await expect.poll(() => aria(page, 'legend-shapes-pin')).toEqual(['Easter: true', 'Thanksgiving: false', 'Hide all: -'])
  })

  test("tips: keyboard focus shows the label's; each item's `aria-description` has both", async ({ page }) => {
    const id = 'legend-tips'
    await open(page, id, backend)
    expect(await tabTo(page, `${root(id, backend)} .pltly-legend-item`)).toBe('Crashes')
    await expect.poll(() => page.locator('.pltly-legend-tip').allTextContents()).toEqual(['Click to pin Crashes'])
    expect(await page.evaluate(r => [...document.querySelectorAll(`${r} .pltly-legend-item`)].map(g => g.getAttribute('aria-description')), root(id, backend))).toEqual([
      "Click to pin Crashes. Shift+Enter: Crashes's line", "Click to pin Injuries. Shift+Enter: Injuries's line", "Click to pin Deaths. Shift+Enter: Deaths's line",
    ])
    await page.keyboard.press('ArrowDown')
    await expect.poll(() => page.locator('.pltly-legend-tip').allTextContents()).toEqual(['Click to pin Injuries'])
    await page.keyboard.press('Escape')
    await expect(page.locator('.pltly-legend-tip')).toHaveCount(0)
  })

  test("a click focuses an item, but isn't a hover of its label", async ({ page }) => {
    await open(page, id, backend)
    await click(page, id, backend, 'Deaths', 'swatch')
    await away(page)
    await expect.poll(() => looks(page, id, backend)).toEqual(['on', 'on', 'hidden'])
    expect(await logs(page, key)).toEqual(['hover swatch Deaths', 'click swatch Deaths', 'hidden: Deaths', 'unhover swatch Deaths'])
    expect(await focus(page)).toEqual(['Crashes 0', 'Injuries -1', 'Deaths -1', 'Hide all -1'])
  })
})

test.describe('svg: touch', () => {
  // (a phone, as Chromium emulates it: a coarse pointer)
  const { defaultBrowserType: _, ...phone } = devices['Pixel 7']
  test.use(phone)
  test('hit regions are at least 24px tall', async ({ page }) => {
    const id = 'legend-toggle'
    await open(page, id, 'svg')
    const heights = await page.evaluate(root => [...document.querySelectorAll(`${root} .pltly-legend-item`)].map(g =>
      [...g.querySelectorAll('.pltly-legend-hit')].map(r => Number(r.getAttribute('height'))),
    ), root(id, 'svg'))
    // (a swatch and a label each, and "Hide all"'s one)
    expect(heights).toEqual([[24, 24], [24, 24], [24, 24], [24]])
  })
})

for (const backend of BACKENDS) {
  test.describe(`${backend}: \`<LegendItem onTarget>\` (an HTML legend)`, () => {
    const id = 'custom-legend-targets'
    const key = `${id}:${backend}`
    const ITEMS = '.custom-legend .pltly-legend-item'
    let base: (string | null)[] = []
    /** Each trace: hidden, faded (its line color not its own: `fadeTraces`), or on */
    const looksCustom = (page: Page) => page.evaluate(([id, backend]) =>
      window.interactState(id, backend as 'plotly' | 'svg').traces.map(t => ({ drawn: t.drawn, color: t.lineColor })), [id, backend],
    ).then(ts => ts.map((t, i) => !t.drawn ? 'hidden' : t.color === base[i] ? 'on' : 'faded'))
    const openCustom = async (page: Page) => {
      await page.goto(`/svg-interact.html?fixture=${id}&backend=${backend}`)
      await page.locator(ITEMS).first().waitFor()
      // (each trace's own color, once drawn)
      const colors = () => page.evaluate(([id, backend]) => {
        try { return window.interactState(id, backend as 'plotly' | 'svg').traces.map(t => t.lineColor) } catch { return null }
      }, [id, backend])
      await expect.poll(async () => (await colors())?.every(c => c !== null) ?? false).toBe(true)
      base = (await colors())!
    }
    /** The items: names, and states (hidden: by its class, and as drawn: a line swatch dotted, unfilled) */
    const items = (page: Page) => page.evaluate(sel => [...document.querySelectorAll(sel)].map(e => {
      const swatch = getComputedStyle(e.querySelector('.pltly-legend-swatch > span')!)
      const hollow = swatch.borderTopStyle === 'dotted' && swatch.backgroundColor === 'rgba(0, 0, 0, 0)'
      return [e.textContent, e.classList.contains('pltly-legend-item--hidden') && '(hidden)', hollow && '(hollow)', e.getAttribute('aria-pressed') === 'true' && '(pinned)'].filter(Boolean).join(' ')
    }), ITEMS)
    const at = async (page: Page, name: string, target: 'swatch' | 'label') => {
      const b = (await page.locator(ITEMS, { hasText: name }).locator(`.pltly-legend-${target}`).boundingBox())!
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
    }

    test('the swatch toggles its trace (hollow), the label hovers and pins it', async ({ page }) => {
      await openCustom(page)
      const swatch = await at(page, 'B', 'swatch')
      await page.mouse.move(swatch.x, swatch.y)
      await page.mouse.click(swatch.x, swatch.y)
      await away(page)
      await expect.poll(() => looksCustom(page)).toEqual(['on', 'hidden', 'on'])
      expect(await items(page)).toEqual(['A', 'B (hidden) (hollow)', 'C'])

      const label = await at(page, 'C', 'label')
      await page.mouse.move(label.x, label.y)
      await expect.poll(() => looksCustom(page)).toEqual(['faded', 'hidden', 'on'])
      await page.mouse.click(label.x, label.y)
      await away(page)
      await expect.poll(() => looksCustom(page)).toEqual(['faded', 'hidden', 'on'])
      expect(await items(page)).toEqual(['A', 'B (hidden) (hollow)', 'C (pinned)'])
      expect(await logs(page, key)).toEqual(['hover swatch B', 'click swatch B', 'hidden: B', 'unhover swatch B', 'hover label C', 'click label C', 'unhover label C'])
    })

    test('the keyboard: a tab stop each, focus hovers the label, Shift+Enter clicks the swatch, Enter the label', async ({ page }) => {
      await openCustom(page)
      expect(await tabTo(page, ITEMS)).toBe('A')
      await expect.poll(() => looksCustom(page)).toEqual(['on', 'faded', 'faded'])
      await page.keyboard.press('Tab')
      await expect.poll(() => looksCustom(page)).toEqual(['faded', 'on', 'faded'])
      await page.keyboard.press('Shift+Enter')
      await expect.poll(() => items(page)).toEqual(['A', 'B (hidden) (hollow)', 'C'])
      await page.keyboard.press('Tab')
      await page.keyboard.press('Enter')
      await expect.poll(() => items(page)).toEqual(['A', 'B (hidden) (hollow)', 'C (pinned)'])
      await expect.poll(() => looksCustom(page)).toEqual(['faded', 'hidden', 'on'])
      expect(await logs(page, key)).toEqual([
        'hover label A', 'unhover label A', 'hover label B', 'click swatch B', 'hidden: B', 'unhover label B', 'hover label C', 'click label C',
      ])
    })
  })
}
