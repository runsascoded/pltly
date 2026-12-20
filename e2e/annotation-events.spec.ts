/**
 * Annotation events and `hovertext` labels, on both backends (`svg-interact.html`'s
 * `annotation-events` fixture: annotation 1 has `captureevents` and `hovertext`, annotation 0
 * neither). Each gesture must give the same events on both.
 */
import { test, expect, type Page } from '@playwright/test'

type Backend = 'plotly' | 'svg'
const BACKENDS: Backend[] = ['plotly', 'svg']
const ID = 'annotation-events'

test.use({ hasTouch: true })

const root = (b: Backend) => `[data-plot="${ID}"][data-backend="${b}"]`
const SELECTORS = {
  plotly: { annotation: (i: number) => `.infolayer .annotation[data-index="${i}"] .annotation-text-g rect.bg`, label: '.hoverlayer .hovertext', pointHover: '.hoverlayer .hovertext, .hoverlayer .legend', legend: '.legend .traces .legendtoggle' },
  svg: { annotation: (i: number) => `.pltly-annotation[data-index="${i}"] rect`, label: '.pltly-annotations .pltly-hover-label', pointHover: '.pltly-hover > *', legend: '.pltly-legend-hit' },
}

async function open(page: Page, backend: Backend) {
  await page.goto(`/svg-interact.html?fixture=${ID}&backend=${backend}`)
  await page.locator(`${root(backend)} ${SELECTORS[backend].annotation(1)}`).waitFor()
  // the plotly backend attaches its handlers after the render settles
  await page.waitForTimeout(200)
}

async function center(page: Page, backend: Backend, i: number) {
  const box = (await page.locator(`${root(backend)} ${SELECTORS[backend].annotation(i)}`).boundingBox())!
  return [box.x + box.width / 2, box.y + box.height / 2] as const
}

const log = (page: Page, backend: Backend) => page.evaluate(key => window.annotationLogs[key] ?? [], `${ID}:${backend}`)

for (const backend of BACKENDS) {
  test.describe(backend, () => {
    test.beforeEach(({ page }) => open(page, backend))

    test('mouse: hover, click, unhover; nothing without `captureevents`', async ({ page }) => {
      await page.mouse.move(...await center(page, backend, 0))
      await page.mouse.down()
      await page.mouse.up()
      const [x, y] = await center(page, backend, 1)
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.up()
      await page.mouse.move(x, y + 60)
      expect(await log(page, backend)).toEqual(['hover 1 (1)', 'click 1 (1)', 'unhover 1 (1)'])
    })

    test('touch: a tap clicks once', async ({ page }) => {
      await page.touchscreen.tap(...await center(page, backend, 1))
      await page.waitForTimeout(400)
      expect((await log(page, backend)).filter(e => e.startsWith('click'))).toEqual(['click 1 (1)'])
    })

    test('touch: a scroll starting on it does not click', async ({ page }) => {
      const [x, y] = await center(page, backend, 1)
      const cdp = await page.context().newCDPSession(page)
      const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', dy: number) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + dy }] })
      await touch('touchStart', 0)
      for (const dy of [-15, -40, -80]) await touch('touchMove', dy)
      await touch('touchEnd', -80)
      await page.waitForTimeout(400)
      expect((await log(page, backend)).filter(e => e.startsWith('click'))).toEqual([])
    })

    test('clicking an annotation keeps the pinned trace', async ({ page }) => {
      await page.locator(`${root(backend)} ${SELECTORS[backend].legend}`).first().click()
      await page.waitForTimeout(400)
      await page.mouse.move(...await center(page, backend, 1))
      await page.mouse.down()
      await page.mouse.up()
      await page.waitForTimeout(400)
      expect(await page.evaluate(key => window.interactLogs[key].at(-1), `${ID}:${backend}`)).toEqual('A')
    })

    test('`hovertext` shows in place of the point hover, until the mouse leaves', async ({ page }) => {
      const { label, pointHover } = SELECTORS[backend]
      const counts = async () => {
        await page.waitForTimeout(200)
        const n = (sel: string) => page.locator(`${root(backend)} ${sel.split(', ').join(`, ${root(backend)} `)}`).count()
        return { label: await n(label), labelOrPoint: backend === 'svg' ? await n(label) + await n(pointHover) : await n(pointHover) }
      }
      const [x, y] = await center(page, backend, 1)
      await page.mouse.move(x, y)
      const on = await counts()
      await page.mouse.move(5, 5)
      expect([on, await counts()]).toEqual([{ label: 1, labelOrPoint: 1 }, { label: 0, labelOrPoint: 0 }])
    })
  })
}

test('the `hovertext` label looks the same on both', async ({ page }) => {
  const label = async (backend: Backend) => {
    await open(page, backend)
    await page.mouse.move(...await center(page, backend, 1))
    await page.waitForTimeout(200)
    return page.evaluate(([root, sel]) => {
      const origin = document.querySelector(root)!.getBoundingClientRect()
      const g = document.querySelector(`${root} ${sel}`)!
      const path = g.querySelector('path')!
      const text = g.querySelector('text.nums')!
      const rel = (el: Element) => {
        const { left, right, top, bottom } = el.getBoundingClientRect()
        return [left - origin.left, right - origin.left, top - origin.top, bottom - origin.top]
      }
      const { fill, stroke } = getComputedStyle(path)
      const { fontSize, fill: color } = getComputedStyle(text)
      return { rects: [...rel(path), ...rel(text)], lines: Array.from(text.querySelectorAll('tspan.line'), t => t.textContent), fill, stroke, fontSize, color }
    }, [root(backend), SELECTORS[backend].label])
  }
  const { rects: plotlyRects, ...plotly } = await label('plotly')
  const { rects, ...svg } = await label('svg')
  expect(plotly.lines).toEqual(['A note', 'on two lines'])
  expect(svg).toEqual(plotly)
  // text measures up to 1px apart on Linux (see `TEXT_SLOP` in `svg-scene-parity.spec.ts`)
  const tolerance = process.platform === 'linux' ? 1.5 : 0.5
  expect(rects.map((v, i) => Math.abs(v - plotlyRects[i]) <= tolerance ? plotlyRects[i] : v)).toEqual(plotlyRects)
})
