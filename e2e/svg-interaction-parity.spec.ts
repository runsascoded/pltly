/**
 * Interaction parity: the same gestures on `<Plot>` (plotly backend) and `<Plot backend="svg">`,
 * with the same props (`demo/src/interact-fixtures.ts`), must give EQUAL results after every step:
 * - the `onActiveTraceChange` log (every call, in order), and
 * - the effective per-trace styles, read from each backend's rendered DOM: which traces are drawn,
 *   trace-group opacity, line color + width, bar fill + pixel width; legend entries (order, text,
 *   `legendonly` dimming, symbol opacity, bold pin); the y axis's resolved range and tick labels
 *   (what `soloMode: 'hide'` changes).
 *
 * Each backend renders alone (`svg-interact.html?fixture=…&backend=…`), so clicks in one can't
 * dismiss the other's pin. Gestures are real Playwright mouse/touch input at each backend's own
 * legend item (their geometry is itself at parity, `svg-scene-parity`), except the page-level touch
 * drag/tap, which are synthetic `TouchEvent`s on `document.body` (as in `scroll-solo-dismiss`).
 */
import { test, expect, type Page } from '@playwright/test'
import { FIXTURES as ALL_FIXTURES } from '../demo/src/interact-fixtures'
import type { InteractState } from '../demo/src/svg-interact'

/** The SVG-only fixtures (`legend-scroll.spec.ts` covers their legends) differ from plotly on purpose; the
 *  custom-legend ones (`highlight`) have their own steps, below. */
const FIXTURES = ALL_FIXTURES.filter(fx => !fx.svgOnly && !fx.customLegend)

type Backend = 'plotly' | 'svg'
type Step =
  | { kind: 'hover' | 'click' | 'tap', item: number }
  /** Leave the hovered item and enter `item` 5ms later, as when the pointer crosses a gap
   *  between items (shorter than the 16ms mouseout debounce: no intermediate "no hover"). */
  | { kind: 'glide', from: number, item: number }
  | { kind: 'out' | 'plotClick' | 'pageClick' | 'escape' | 'touchDrag' | 'touchTap' }
interface Snapshot { step: string, log: (string | null)[], state: InteractState }

/**
 * Settling after a gesture: a short minimum wait (the effect can't be observed before it starts),
 * then poll until two consecutive snapshots `STABLE_MS` apart agree. Minimums: `MIN_MS` covers a
 * hover's render + plotly restyle; `OUT_MIN_MS` also the 16ms mouseout debounce; `CLICK_MIN_MS`
 * stays past the fixtures' 50ms `config.doubleClickDelay`, so consecutive clicks on different items
 * aren't a plotly legend double-click.
 */
const MIN_MS = 30
const OUT_MIN_MS = 45
const CLICK_MIN_MS = 70
const STABLE_MS = 25
/** Consecutive real taps must fall outside Chrome's native double-tap window (~400ms, and generous
 *  in distance: adjacent legend items count), or the second synthesizes a `dblclick`, which the SVG
 *  legend handles (plotly's legend times double-clicks itself, from `doubleClickDelay`). */
const RETAP_GAP_MS = 450
/** Last real tap per page, kept across `run`s: each test runs the plotly backend, then the svg
 *  backend, on the same page, and parity puts their legend items at identical positions. With a
 *  2-entry legend the plotly run's last tap is item 0 (`2 % 2`), the svg run's first tap is item
 *  0 again, and a per-run gap let the two land inside Chrome's double-tap window: a native
 *  `dblclick` then reset the svg pin (~3% of 2-entry touch runs). */
const lastTapByPage = new WeakMap<Page, number>()

const itemSelector = (b: Backend) => b === 'plotly' ? '.legend .traces' : '.pltly-legend-item'

async function open(page: Page, id: string, backend: Backend) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=${backend}`)
  await page.locator(`[data-plot="${id}"] ${itemSelector(backend)}`).first().waitFor()
}

async function snapshot(page: Page, id: string, backend: Backend, step: string): Promise<Snapshot> {
  return page.evaluate(({ id, backend, step }) => ({
    step,
    log: window.interactLogs[`${id}:${backend}`] ?? [],
    state: window.interactState(id, backend),
  }), { id, backend, step })
}

/** Wait `minMs`, then poll until the snapshot stops changing (see `MIN_MS`). */
async function settle(page: Page, id: string, backend: Backend, step: string, minMs: number): Promise<Snapshot> {
  await page.waitForTimeout(minMs)
  let prev = await snapshot(page, id, backend, step)
  for (;;) {
    await page.waitForTimeout(STABLE_MS)
    const cur = await snapshot(page, id, backend, step)
    if (JSON.stringify(cur) === JSON.stringify(prev)) return cur
    prev = cur
  }
}

/** Center of the plot area (plotly's drag cover / our plot background). */
async function plotCenter(page: Page, id: string, backend: Backend): Promise<[number, number]> {
  const sel = `[data-plot="${id}"] ${backend === 'plotly' ? '.nsewdrag' : '.pltly-plot-bg'}`
  const box = (await page.locator(sel).first().boundingBox())!
  return [box.x + box.width / 2, box.y + box.height / 2]
}

async function touchGesture(page: Page, from: [number, number], to: [number, number]) {
  await page.evaluate(([[x0, y0], [x1, y1]]) => {
    const target = document.body
    const touch = (x: number, y: number) => new Touch({ identifier: 1, target, clientX: x, clientY: y })
    const start = touch(x0, y0)
    target.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [start], changedTouches: [start] }))
    const end = touch(x1, y1)
    target.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, touches: [end], changedTouches: [end] }))
    target.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [end] }))
  }, [from, to] as const)
}

async function run(page: Page, id: string, backend: Backend, steps: Step[]): Promise<Snapshot[]> {
  await open(page, id, backend)
  const out = [await settle(page, id, backend, 'initial', MIN_MS)]
  const names = out[0].state.legend.map(l => l.name)
  const items = page.locator(`[data-plot="${id}"] ${itemSelector(backend)}`)
  for (const s of steps) {
    let label: string = s.kind
    if ('item' in s) {
      const k = s.item % names.length
      label = `${s.kind} ${names[k]}`
      if (s.kind === 'tap') {
        const wait = (lastTapByPage.get(page) ?? -Infinity) + RETAP_GAP_MS - Date.now()
        if (wait > 0) await page.waitForTimeout(wait)
      }
      if (s.kind === 'hover') await items.nth(k).hover({ force: true })
      else if (s.kind === 'click') await items.nth(k).click({ force: true })
      else if (s.kind === 'tap') {
        await items.nth(k).tap({ force: true })
        lastTapByPage.set(page, Date.now()) // not before: on a busy machine `tap` can take most of the gap
      }
      else {
        // at each item's center, on what's there (a legend with a swatch and a label region has its events on
        // those)
        const from = await items.nth(s.from % names.length).elementHandle()
        const to = await items.nth(k).elementHandle()
        await page.evaluate(async ([a, b]) => {
          const at = (item: Element) => {
            const r = item.getBoundingClientRect()
            const [x, y] = [r.left + r.width / 2, r.top + r.height / 2]
            return { el: document.elementFromPoint(x, y)!, x, y }
          }
          const ev = (type: string, { x, y }: { x: number, y: number }) => new MouseEvent(type, { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y })
          const [p, q] = [at(a!), at(b!)]
          p.el.dispatchEvent(ev('mouseout', p))
          await new Promise(r => setTimeout(r, 5))
          q.el.dispatchEvent(ev('mouseover', q))
        }, [from, to] as const)
      }
    } else if (s.kind === 'out') {
      await page.mouse.move(0, 0)
    } else if (s.kind === 'plotClick') {
      const [x, y] = await plotCenter(page, id, backend)
      await page.mouse.click(x, y)
    } else if (s.kind === 'pageClick') {
      await page.mouse.click(5, 5)
    } else if (s.kind === 'escape') {
      await page.keyboard.press('Escape')
    } else if (s.kind === 'touchDrag') {
      await touchGesture(page, [100, 100], [100, 130])
    } else {
      await touchGesture(page, [100, 100], [102, 101])
    }
    const minMs = s.kind === 'hover' || s.kind === 'glide' || s.kind === 'touchDrag' ? MIN_MS : s.kind === 'out' ? OUT_MIN_MS : CLICK_MIN_MS
    out.push(await settle(page, id, backend, label, minMs))
  }
  return out
}

const MOUSE: Step[] = [
  { kind: 'hover', item: 0 },
  { kind: 'out' },
  { kind: 'hover', item: 1 },
  { kind: 'glide', from: 1, item: 0 },
  { kind: 'click', item: 0 }, // pin
  { kind: 'hover', item: 1 }, // preview while pinned: active stays pinned
  { kind: 'out' },
  { kind: 'click', item: 1 }, // switch pin
  { kind: 'click', item: 1 }, // unpin (hover suppressed until it leaves)
  { kind: 'out' },
  { kind: 'click', item: 2 },
  { kind: 'out' },
  { kind: 'plotClick' }, // dismiss: plot area counts as outside
  { kind: 'click', item: 0 },
  { kind: 'out' },
  { kind: 'pageClick' }, // dismiss: empty page
  { kind: 'click', item: 0 },
  { kind: 'out' },
  { kind: 'escape' }, // Escape unpins
  { kind: 'click', item: 1 },
  { kind: 'escape' }, // with the pointer still on it: unpinned at once (hover suppressed until it leaves)
  { kind: 'out' },
]

const TOUCH: Step[] = [
  { kind: 'tap', item: 0 }, // tap = synthesized mouseover + click: pins
  { kind: 'touchDrag' }, // scroll: keeps the pin
  { kind: 'touchTap' }, // tap elsewhere: dismisses
  { kind: 'tap', item: 1 },
  { kind: 'tap', item: 1 }, // unpin
  { kind: 'tap', item: 2 },
  { kind: 'touchDrag' },
  { kind: 'touchTap' },
]

/**
 * Expected to differ, per fixture: fields stripped before comparing, and asserted to still differ
 * somewhere (so a fix surfaces as a failure prompting removal). Empty since `51e014e` fixed the
 * two plotly-backend divergences this held (pinned bold wiped by the fade restyle; axis ranges
 * pinned after a calc-changing restyle had already re-autoranged).
 */
const EXPECTED_DIFFS: Record<string, { strip: (s: Snapshot) => Snapshot, differs: (p: Snapshot, s: Snapshot) => boolean, reason: string }> = {}

function expectParity(plotly: Snapshot[], svg: Snapshot[], id: string) {
  expect(svg.map(s => s.step)).toEqual(plotly.map(s => s.step))
  const expected = EXPECTED_DIFFS[id]
  if (expected) {
    expect(plotly.some((p, k) => expected.differs(p, svg[k])), `expected diff no longer occurs (${expected.reason}); remove it`).toBe(true)
    plotly = plotly.map(expected.strip)
    svg = svg.map(expected.strip)
  }
  plotly.forEach((p, k) => expect(svg[k], `after "${p.step}"`).toEqual(p))
}

let plotlyVersion: string
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  await page.goto('/svg-interact.html?fixture=default-fade&backend=plotly')
  await page.waitForFunction(() => !!window.plotlyVersion)
  plotlyVersion = await page.evaluate(() => window.plotlyVersion!)
  await page.close()
})

test('plotly build under test', async () => {
  console.log(`plotly under test: ${plotlyVersion}`)
  const expected = process.env.PLOTLY_EXPECT_VERSION
  if (expected) expect(plotlyVersion).toBe(expected)
  expect(plotlyVersion).toMatch(/^\d+\.\d+\.\d+/)
})

test.describe('mouse', () => {
  for (const fx of FIXTURES) {
    test(`interaction parity (mouse): ${fx.id}`, async ({ page }) => {
      test.skip(fx.id === 'tall-legend' && plotlyVersion === '3.3.1', "the fork's scrolling legends can't be clicked (see `legend-scroll.spec.ts`)")
      const plotly = await run(page, fx.id, 'plotly', MOUSE)
      const svg = await run(page, fx.id, 'svg', MOUSE)
      expectParity(plotly, svg, fx.id)
    })
  }

  // Parity alone would pass if both backends were wrong the same way; pin the expected state
  // machine once, on the simplest fixture.
  test('state machine (default-fade, svg)', async ({ page }) => {
    const svg = await run(page, 'default-fade', 'svg', MOUSE)
    expect(svg.map(s => [s.step, s.log.at(-1) ?? null, s.state.traces.map(t => t.opacity), s.state.legend.map(l => l.bold)])).toEqual([
      ['initial', null, [1, 1, 1], [false, false, false]],
      ['hover A', 'A', [1, 0.3, 0.3], [false, false, false]],
      ['out', null, [1, 1, 1], [false, false, false]],
      ['hover B', 'B', [0.3, 1, 0.3], [false, false, false]],
      ['glide A', 'A', [1, 0.3, 0.3], [false, false, false]],
      ['click A', 'A', [1, 0.3, 0.3], [true, false, false]],
      ['hover B', 'A', [1, 0.3, 0.3], [true, false, false]],
      ['out', 'A', [1, 0.3, 0.3], [true, false, false]],
      ['click B', 'B', [0.3, 1, 0.3], [false, true, false]],
      ['click B', null, [1, 1, 1], [false, false, false]],
      ['out', null, [1, 1, 1], [false, false, false]],
      ['click C', 'C', [0.3, 0.3, 1], [false, false, true]],
      ['out', 'C', [0.3, 0.3, 1], [false, false, true]],
      ['plotClick', null, [1, 1, 1], [false, false, false]],
      ['click A', 'A', [1, 0.3, 0.3], [true, false, false]],
      ['out', 'A', [1, 0.3, 0.3], [true, false, false]],
      ['pageClick', null, [1, 1, 1], [false, false, false]],
      ['click A', 'A', [1, 0.3, 0.3], [true, false, false]],
      ['out', 'A', [1, 0.3, 0.3], [true, false, false]],
      ['escape', null, [1, 1, 1], [false, false, false]],
      ['click B', 'B', [0.3, 1, 0.3], [false, true, false]],
      ['escape', null, [1, 1, 1], [false, false, false]],
      ['out', null, [1, 1, 1], [false, false, false]],
    ])
    // Every call, in order: gliding between items (`glide A`) never reports an intermediate
    // `null` (the 16ms mouseout debounce).
    expect(svg.at(-1)!.log).toEqual([null, 'A', null, 'B', 'A', 'B', null, 'C', null, 'A', null, 'A', null, 'B', null])
  })

  test('`legend.itemclick: false`: a click pins nothing (item-click-off, svg)', async ({ page }) => {
    const svg = await run(page, 'item-click-off', 'svg', [{ kind: 'click', item: 0 }, { kind: 'out' }, { kind: 'click', item: 1 }, { kind: 'out' }])
    expect(svg.map(s => [s.step, s.log.at(-1) ?? null, s.state.traces.map(t => t.opacity), s.state.legend.map(l => l.bold)])).toEqual([
      ['initial', null, [1, 1, 1], [false, false, false]],
      ['click A', 'A', [1, 0.3, 0.3], [false, false, false]],
      ['out', null, [1, 1, 1], [false, false, false]],
      ['click B', 'B', [0.3, 1, 0.3], [false, false, false]],
      ['out', null, [1, 1, 1], [false, false, false]],
    ])
  })
})

test('svg pins axis ranges across a layout-affecting active style (bar-active-wide)', async ({ page }) => {
  // Inactive traces' bars keep their pixel width while A is widened: x doesn't re-autorange.
  const svg = await run(page, 'bar-active-wide', 'svg', MOUSE.slice(0, 2))
  expect(svg.map(s => [s.step, s.state.traces.map(t => t.barWidth)])).toEqual([
    ['initial', [14.61, 14.62, 14.61]],
    ['hover A', [87.68, 14.62, 14.61]],
    ['out', [14.61, 14.62, 14.61]],
  ])
})

for (const backend of ['plotly', 'svg'] as const) {
  const hovers: Step[] = [0, 1, 2].map(item => ({ kind: 'hover', item }))
  const FULL = [[0, 2, 4, 6, 8], [100, 200, 300, 400]].map(l => l.map(String))

  test(`\`linkedTraces\` follow the active trace (${backend})`, async ({ page }) => {
    // `linked-fade`'s dashed line (trace 3), in y units: its height in the plot area, over the axis's range
    const level = () => page.evaluate(b => {
      const root = document.querySelector(`[data-plot="linked-fade"][data-backend="${b}"]`)!
      const line = root.querySelector(b === 'plotly' ? '.scatterlayer .trace:nth-child(4) path.js-line' : 'g.pltly-scatter[data-trace="3"] polyline')!
      const area = root.querySelector(b === 'plotly' ? '.nsewdrag' : '.pltly-plot-bg')!.getBoundingClientRect()
      const [r0, r1] = window.interactState('linked-fade', b).y.range
      return r1 - (line.getBoundingClientRect().top - area.top) / area.height * (r1 - r0)
    }, backend)
    await open(page, 'linked-fade', backend)
    const items = page.locator(`[data-plot="linked-fade"] ${itemSelector(backend)}`)
    // the means of A (with none active), B, C (`x` is 1…10; B is 1.5x, C 0.5x + 2)
    await expect.poll(level).toBeCloseTo(5.5, 1)
    await items.nth(1).hover({ force: true })
    await expect.poll(level).toBeCloseTo(8.25, 1)
    await items.nth(2).hover({ force: true })
    await expect.poll(level).toBeCloseTo(4.75, 1)
    await page.mouse.move(0, 0)
    await expect.poll(level).toBeCloseTo(5.5, 1)
  })

  test(`an axis that solo empties keeps its ticks; the others autorange (${backend})`, async ({ page }) => {
    const steps = await run(page, 'dual-axis-hide', backend, hovers)
    expect(steps.map(({ step, state }) => [step, state.y.labels, state.y2!.labels])).toEqual([
      ['initial', ...FULL],
      ['hover A', ...FULL],
      ['hover B', ['3', '4', '5', '6', '7'], FULL[1]],
      ['hover C', ...FULL],
    ])
  })

  test(`\`fadeInactiveAxis\` dims the axis the active trace isn't on (${backend})`, async ({ page }) => {
    const all = (v: number) => ({ labels: v, grid: v, title: v })
    const steps = await run(page, 'dual-axis-fade', backend, hovers)
    expect(steps.map(({ step, state }) => [step, state.y.opacity, state.y2!.opacity])).toEqual([
      ['initial', all(1), all(1)],
      ['hover A', all(1), all(0.2)],
      ['hover B', all(1), all(0.2)],
      ['hover C', all(0.2), all(1)],
    ])
  })
}

/** A mouse drag of `[dx, dy]` px from the plot area's center, in 10 moves. */
async function dragPlot(page: Page, id: string, backend: Backend, [dx, dy]: [number, number]) {
  const [x, y] = await plotCenter(page, id, backend)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 10 })
  await page.mouse.up()
}

const plotSize = (page: Page, id: string, backend: Backend) =>
  page.locator(`[data-plot="${id}"] ${backend === 'plotly' ? '.nsewdrag' : '.pltly-plot-bg'}`).first().boundingBox().then(b => [b!.width, b!.height])
const relayouts = (page: Page, id: string, backend: Backend) =>
  page.evaluate(k => window.relayoutLogs[k] ?? [], `${id}:${backend}`)
/** `range` moved by a drag of `px` along `length` px (x: right shows lower values; y: down shows higher). */
const panned = ([r0, r1]: [number, number], px: number, length: number, sign: 1 | -1): [number, number] =>
  [r0 + sign * px * (r1 - r0) / length, r1 + sign * px * (r1 - r0) / length]
const DATE_STR = /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}(:\d{2}(\.\d{1,4})?)?)?$/

test.describe("`dragmode: 'pan'`", () => {
  for (const backend of ['plotly', 'svg'] as const) {
    test(`x pans, a \`fixedrange\` y doesn't; a double-click autoranges (${backend})`, async ({ page }) => {
      const id = 'pan-x'
      await open(page, id, backend)
      const before = await settle(page, id, backend, 'initial', MIN_MS)
      const [w] = await plotSize(page, id, backend)
      await dragPlot(page, id, backend, [-100, 40])
      await expect.poll(() => relayouts(page, id, backend).then(l => l.length)).toBe(1)
      const [update] = await relayouts(page, id, backend) as Record<string, number>[]
      const [e0, e1] = panned(before.state.x.range, 100, w, 1)
      expect(Object.keys(update)).toEqual(['xaxis.range[0]', 'xaxis.range[1]'])
      expect(update['xaxis.range[0]']).toBeCloseTo(e0, 2)
      expect(update['xaxis.range[1]']).toBeCloseTo(e1, 2)
      const after = await settle(page, id, backend, 'panned', MIN_MS)
      expect(after.state.x.range[0]).toBeCloseTo(e0, 2)
      expect(after.state.x.range[1]).toBeCloseTo(e1, 2)
      expect(after.state.y.range).toEqual(before.state.y.range)

      const [x, y] = await plotCenter(page, id, backend)
      await page.mouse.dblclick(x, y)
      await expect.poll(() => relayouts(page, id, backend).then(l => l.length)).toBe(2)
      expect((await relayouts(page, id, backend))[1]).toEqual({ 'xaxis.autorange': true })
      const reset = await settle(page, id, backend, 'reset', MIN_MS)
      expect(reset.state.x.range).toEqual(before.state.x.range)
    })

    test(`a later change to y's \`uirevision\` and range keeps the x pan (${backend})`, async ({ page }) => {
      const id = 'pan-uirevision'
      await open(page, id, backend)
      const before = await settle(page, id, backend, 'initial', MIN_MS)
      const [w] = await plotSize(page, id, backend)
      await dragPlot(page, id, backend, [-100, 0])
      await expect.poll(() => relayouts(page, id, backend).then(l => l.length)).toBe(1)
      const [e0, e1] = panned(before.state.x.range, 100, w, 1)
      await page.locator('button.next').click()
      const after = await settle(page, id, backend, 'next', MIN_MS)
      expect(after.state.y.range).toEqual([-5, 30])
      expect(after.state.x.range[0]).toBeCloseTo(e0, 2)
      expect(after.state.x.range[1]).toBeCloseTo(e1, 2)
    })

    test(`a date axis's range comes as date strings; y pans too (${backend})`, async ({ page }) => {
      const id = 'pan-date'
      await open(page, id, backend)
      const before = await settle(page, id, backend, 'initial', MIN_MS)
      const [w, h] = await plotSize(page, id, backend)
      await dragPlot(page, id, backend, [120, 60])
      await expect.poll(() => relayouts(page, id, backend).then(l => l.length)).toBe(1)
      const [update] = await relayouts(page, id, backend) as Record<string, string | number>[]
      expect(Object.keys(update)).toEqual(['xaxis.range[0]', 'xaxis.range[1]', 'yaxis.range[0]', 'yaxis.range[1]'])
      const [x0, x1] = [update['xaxis.range[0]'], update['xaxis.range[1]']] as string[]
      expect([x0, x1].map(v => DATE_STR.test(v))).toEqual([true, true])
      const [e0, e1] = panned(before.state.x.range, 120, w, -1)
      const ms = (v: string) => Date.parse(`${v.replace(' ', 'T')}Z`)
      expect(Math.abs(ms(x0) - e0)).toBeLessThan(1)
      expect(Math.abs(ms(x1) - e1)).toBeLessThan(1)
      const [y0, y1] = panned(before.state.y.range, 60, h, 1)
      expect(update['yaxis.range[0]']).toBeCloseTo(y0, 2)
      expect(update['yaxis.range[1]']).toBeCloseTo(y1, 2)
      // drawn where the update says (in any time zone: a range of ms fed back into the layout reads as local time)
      const after = await settle(page, id, backend, 'panned', MIN_MS)
      // (`Date.parse` drops the strings' tenths of a ms)
      expect(Math.abs(after.state.x.range[0] - ms(x0))).toBeLessThan(1)
      expect(Math.abs(after.state.x.range[1] - ms(x1))).toBeLessThan(1)
    })
  }
})

/** The plot area's page box (stacked panels: `subplot`'s). */
const plotBox = (page: Page, id: string, backend: Backend, subplot?: 'xy' | 'xy2' | 'x2y') =>
  page.locator(`[data-plot="${id}"] ${backend === 'plotly' ? '.nsewdrag' : '.pltly-plot-bg'}${subplot ? `[data-subplot="${subplot}"]` : ''}`).first().boundingBox().then(b => b!)
type Box = { x: number, y: number, width: number, height: number }
/** A drag by `[dx, dy]` from the whole px nearest the plot area's center (mouse events report whole px), and the
 *  fractions of the axes it spans: x from the left, y from the bottom. */
async function zoomDrag(page: Page, box: Box, [dx, dy]: [number, number]) {
  const [x0, y0] = [Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2)]
  await page.mouse.move(x0, y0)
  await page.mouse.down()
  await page.mouse.move(x0 + dx, y0 + dy, { steps: 10 })
  await page.mouse.up()
  const fx = (px: number) => (px - box.x) / box.width
  const fy = (py: number) => (box.y + box.height - py) / box.height
  return { x: [fx(Math.min(x0, x0 + dx)), fx(Math.max(x0, x0 + dx))], y: [fy(Math.max(y0, y0 + dy)), fy(Math.min(y0, y0 + dy))] }
}
const part = ([r0, r1]: [number, number], [f0, f1]: number[]): [number, number] => [r0 + (r1 - r0) * f0, r0 + (r1 - r0) * f1]

/** plotly `zoomWheelOneAxis`: `range` scaled by `zoom` about the value at fraction `f` of it. */
const zoomedAbout = ([r0, r1]: [number, number], f: number, zoom: number): [number, number] => {
  const v0 = r0 + (r1 - r0) * f
  return [v0 + (r0 - v0) * zoom, v0 + (r1 - v0) * zoom]
}

test.describe('wheel zoom (`config.scrollZoom`)', () => {
  /** A wheel turn of `deltaY` over the plot area, at fractions `[fx, fy]` of it (x from the left, y from the
   *  bottom; whole px), and the fractions the pointer was at. */
  async function wheelAt(page: Page, box: Box, [fx, fy]: [number, number], deltaY: number) {
    const [px, py] = [Math.round(box.x + box.width * fx), Math.round(box.y + box.height * (1 - fy))]
    await page.mouse.move(px, py)
    await page.mouse.wheel(0, deltaY)
    return [(px - box.x) / box.width, (box.y + box.height - py) / box.height]
  }
  const close = (a: number[], b: number[]) => a.map((v, i) => Math.abs(v - b[i]) < 1e-6)
  for (const backend of ['plotly', 'svg'] as const) {
    test(`zooms both axes about the pointer; \`onRelayout\` gets them once the wheel stops (${backend})`, async ({ page }) => {
      const id = 'zoom-wheel'
      await open(page, id, backend)
      const before = await settle(page, id, backend, 'initial', MIN_MS)
      // in (deltaY clamped to -20: exp(-0.1)), then out by more than it came in
      const [fx, fy] = await wheelAt(page, await plotBox(page, id, backend), [0.25, 0.25], -100)
      await expect.poll(() => relayouts(page, id, backend).then(l => l.length)).toBe(1)
      const [u] = await relayouts(page, id, backend) as Record<string, number>[]
      const [ex, ey] = [zoomedAbout(before.state.x.range, fx, Math.exp(-0.1)), zoomedAbout(before.state.y.range, fy, Math.exp(-0.1))]
      expect(Object.keys(u)).toEqual(['xaxis.range[0]', 'xaxis.range[1]', 'yaxis.range[0]', 'yaxis.range[1]'])
      expect(close([u['xaxis.range[0]'], u['xaxis.range[1]'], u['yaxis.range[0]'], u['yaxis.range[1]']], [...ex, ...ey])).toEqual([true, true, true, true])
      const zoomed = await settle(page, id, backend, 'zoomed in', MIN_MS)
      expect([...close(zoomed.state.x.range, ex), ...close(zoomed.state.y.range, ey)]).toEqual([true, true, true, true])

      const [gx, gy] = await wheelAt(page, await plotBox(page, id, backend), [0.75, 0.5], 15)
      await expect.poll(() => relayouts(page, id, backend).then(l => l.length)).toBe(2)
      const v = (await relayouts(page, id, backend))[1] as Record<string, number>
      const [ex2, ey2] = [zoomedAbout(zoomed.state.x.range, gx, Math.exp(0.075)), zoomedAbout(zoomed.state.y.range, gy, Math.exp(0.075))]
      expect(close([v['xaxis.range[0]'], v['xaxis.range[1]'], v['yaxis.range[0]'], v['yaxis.range[1]']], [...ex2, ...ey2])).toEqual([true, true, true, true])
    })

    test(`a controlled x: the wheel asks for x's range, y \`fixedrange\` stays (${backend})`, async ({ page }) => {
      const id = 'zoom-wheel-x'
      await open(page, id, backend)
      const before = await settle(page, id, backend, 'initial', MIN_MS)
      expect(before.state.x.range).toEqual([2, 8])
      const [fx] = await wheelAt(page, await plotBox(page, id, backend), [0.5, 0.5], 20)
      await expect.poll(() => xRanges(page, id, backend).then(l => l.length)).toBe(1)
      const [asked] = await xRanges(page, id, backend) as [number, number][]
      const ex = zoomedAbout([2, 8], fx, Math.exp(0.1))
      expect(close(asked, ex)).toEqual([true, true])
      const [u] = await relayouts(page, id, backend) as Record<string, number>[]
      expect(Object.keys(u)).toEqual(['xaxis.range[0]', 'xaxis.range[1]'])
      const after = await settle(page, id, backend, 'zoomed', MIN_MS)
      expect([...close(after.state.x.range, ex), ...close(after.state.y.range, before.state.y.range)]).toEqual([true, true, true, true])
    })
  }
})

test.describe('box zoom', () => {
  for (const backend of ['plotly', 'svg'] as const) {
    test(`a box zooms both axes, a drag along x only x; a double-click autoranges (${backend})`, async ({ page }) => {
      const id = 'zoom'
      await open(page, id, backend)
      const before = await settle(page, id, backend, 'initial', MIN_MS)
      const box = await plotBox(page, id, backend)
      const f = await zoomDrag(page, box, [120, 60])
      await expect.poll(() => relayouts(page, id, backend).then(l => l.length)).toBe(1)
      const [xy] = await relayouts(page, id, backend) as Record<string, number>[]
      const [ex, ey] = [part(before.state.x.range, f.x), part(before.state.y.range, f.y)]
      expect(Object.keys(xy)).toEqual(['xaxis.range[0]', 'xaxis.range[1]', 'yaxis.range[0]', 'yaxis.range[1]'])
      expect([xy['xaxis.range[0]'], xy['xaxis.range[1]'], xy['yaxis.range[0]'], xy['yaxis.range[1]']].map((v, i) => v - [...ex, ...ey][i]).map(d => Math.abs(d) < 1e-6)).toEqual([true, true, true, true])
      const zoomed = await settle(page, id, backend, 'zoomed', MIN_MS)
      expect(zoomed.state.x.range.map((v, i) => Math.abs(v - ex[i]) < 1e-6)).toEqual([true, true])
      expect(zoomed.state.y.range.map((v, i) => Math.abs(v - ey[i]) < 1e-6)).toEqual([true, true])

      // mostly along x: x zooms again, y stays zoomed
      const fx = await zoomDrag(page, await plotBox(page, id, backend), [-90, 6])
      await expect.poll(() => relayouts(page, id, backend).then(l => l.length)).toBe(2)
      const x2 = (await relayouts(page, id, backend))[1] as Record<string, number>
      expect(Object.keys(x2)).toEqual(['xaxis.range[0]', 'xaxis.range[1]'])
      const ex2 = part(zoomed.state.x.range, fx.x)
      expect([x2['xaxis.range[0]'] - ex2[0], x2['xaxis.range[1]'] - ex2[1]].map(d => Math.abs(d) < 1e-6)).toEqual([true, true])
      const zoomedX = await settle(page, id, backend, 'zoomed x', MIN_MS)
      expect(zoomedX.state.y.range).toEqual(zoomed.state.y.range)

      const [cx, cy] = await plotCenter(page, id, backend)
      await page.mouse.dblclick(cx, cy)
      await expect.poll(() => relayouts(page, id, backend).then(l => l.length)).toBe(3)
      expect((await relayouts(page, id, backend))[2]).toEqual({ 'xaxis.autorange': true, 'yaxis.autorange': true })
      const reset = await settle(page, id, backend, 'reset', MIN_MS)
      expect([reset.state.x.range, reset.state.y.range]).toEqual([before.state.x.range, before.state.y.range])
    })

    test(`a drag under 8 px zooms nothing, and calls no \`onRelayout\` (${backend})`, async ({ page }) => {
      const id = 'zoom'
      await open(page, id, backend)
      const before = await settle(page, id, backend, 'initial', MIN_MS)
      await zoomDrag(page, await plotBox(page, id, backend), [5, 4])
      const after = await settle(page, id, backend, 'after', MIN_MS)
      expect(await relayouts(page, id, backend)).toEqual([])
      expect([after.state.x.range, after.state.y.range]).toEqual([before.state.x.range, before.state.y.range])
    })

    test(`on a date axis, the x range comes as date strings (${backend})`, async ({ page }) => {
      const id = 'zoom-date'
      await open(page, id, backend)
      const before = await settle(page, id, backend, 'initial', MIN_MS)
      const f = await zoomDrag(page, await plotBox(page, id, backend), [-140, -50])
      await expect.poll(() => relayouts(page, id, backend).then(l => l.length)).toBe(1)
      const [update] = await relayouts(page, id, backend) as Record<string, string | number>[]
      const [x0, x1] = [update['xaxis.range[0]'], update['xaxis.range[1]']] as string[]
      expect([x0, x1].map(v => DATE_STR.test(v))).toEqual([true, true])
      const ms = (v: string) => Date.parse(`${v.replace(' ', 'T')}Z`)
      const ex = part(before.state.x.range, f.x)
      expect([ms(x0) - ex[0], ms(x1) - ex[1]].map(d => Math.abs(d) < 1)).toEqual([true, true])
    })

    test(`\`yaxis\` and x fixed: a vertical drag zooms \`yaxis2\` only (${backend})`, async ({ page }) => {
      const id = 'zoom-y2'
      await open(page, id, backend)
      const before = await settle(page, id, backend, 'initial', MIN_MS)
      const f = await zoomDrag(page, await plotBox(page, id, backend), [3, 50])
      await expect.poll(() => relayouts(page, id, backend).then(l => l.length)).toBe(1)
      const [update] = await relayouts(page, id, backend) as Record<string, number>[]
      expect(Object.keys(update)).toEqual(['yaxis2.range[0]', 'yaxis2.range[1]'])
      const ey2 = part(before.state.y2!.range, f.y)
      expect([update['yaxis2.range[0]'] - ey2[0], update['yaxis2.range[1]'] - ey2[1]].map(d => Math.abs(d) < 1e-6)).toEqual([true, true])
      const after = await settle(page, id, backend, 'zoomed', MIN_MS)
      expect([after.state.x.range, after.state.y.range]).toEqual([before.state.x.range, before.state.y.range])
    })
  }
})

const xRanges = (page: Page, id: string, backend: Backend) =>
  page.evaluate(k => window.xRangeLogs[k] ?? [], `${id}:${backend}`)
/** `'Date <wall clock>'` (as `svg-interact.tsx` logs `Date`s) → wall-clock ms, as `InteractState` gives date ranges. */
const dateMs = (v: number | string) => {
  if (typeof v !== 'string' || !v.startsWith('Date ')) throw new Error(`not a logged Date: ${v}`)
  return Date.parse(`${v.slice(5).replace(' ', 'T')}Z`)
}

test.describe('a controlled x range (`xRange` / `onXRangeChange`)', () => {
  for (const backend of ['plotly', 'svg'] as const) {
    test(`a pan asks for its range, and the axis shows what the app passes back; a double-click asks for autorange (${backend})`, async ({ page }) => {
      const id = 'x-range'
      await open(page, id, backend)
      const before = await settle(page, id, backend, 'initial', MIN_MS)
      expect(before.state.x.range).toEqual([2, 8])
      const [w] = await plotSize(page, id, backend)
      await dragPlot(page, id, backend, [-100, 40])
      await expect.poll(() => xRanges(page, id, backend).then(l => l.length)).toBe(1)
      const [asked] = await xRanges(page, id, backend) as number[][]
      const [e0, e1] = panned([2, 8], 100, w, 1)
      expect([asked[0] - e0, asked[1] - e1].map(d => Math.abs(d) < 0.01)).toEqual([true, true])
      // `onRelayout` still gets plotly's update
      const [update] = await relayouts(page, id, backend) as Record<string, number>[]
      expect([update['xaxis.range[0]'], update['xaxis.range[1]']]).toEqual(asked)
      // the app snaps it to whole numbers
      const after = await settle(page, id, backend, 'panned', MIN_MS)
      expect(after.state.x.range).toEqual([Math.round(e0), Math.round(e1)])
      expect(after.state.x.range).not.toEqual([2, 8])

      const [x, y] = await plotCenter(page, id, backend)
      await page.mouse.dblclick(x, y)
      await expect.poll(() => xRanges(page, id, backend).then(l => l.length)).toBe(2)
      expect((await xRanges(page, id, backend))[1]).toBe(null)
      await expect.poll(() => relayouts(page, id, backend).then(l => l.length)).toBe(2)
      expect((await relayouts(page, id, backend))[1]).toEqual({ 'xaxis.autorange': true })
      const reset = await settle(page, id, backend, 'reset', MIN_MS)
      expect(reset.state.x.range).toEqual([1, 10])

      // autoranged already: plotly relayouts again, but x asks for nothing new
      await page.mouse.dblclick(x, y)
      await expect.poll(() => relayouts(page, id, backend).then(l => l.length)).toBe(3)
      expect((await relayouts(page, id, backend))[2]).toEqual({ 'xaxis.autorange': true })
      await settle(page, id, backend, 'reset again', MIN_MS)
      expect(await xRanges(page, id, backend)).toHaveLength(2)
    })

    test(`an app that keeps its range: after each pan, the axis goes back to it (${backend})`, async ({ page }) => {
      const id = 'x-range-kept'
      await open(page, id, backend)
      await settle(page, id, backend, 'initial', MIN_MS)
      const [w] = await plotSize(page, id, backend)
      const [e0, e1] = panned([2, 8], 100, w, 1)
      for (const n of [1, 2]) {
        await dragPlot(page, id, backend, [-100, 0])
        await expect.poll(() => xRanges(page, id, backend).then(l => l.length)).toBe(n)
        // each pan starts from [2, 8]
        const asked = (await xRanges(page, id, backend))[n - 1] as number[]
        expect([asked[0] - e0, asked[1] - e1].map(d => Math.abs(d) < 0.01)).toEqual([true, true])
        const after = await settle(page, id, backend, `panned ${n}`, MIN_MS)
        expect(after.state.x.range).toEqual([2, 8])
      }
    })

    test(`a double-click resets the other axes as plotly does, with x counted as moved (${backend})`, async ({ page }) => {
      const id = 'x-range-y'
      await open(page, id, backend)
      const before = await settle(page, id, backend, 'initial', MIN_MS)
      expect([before.state.x.range, before.state.y.range]).toEqual([[2, 8], [0, 20]])
      const [x, y] = await plotCenter(page, id, backend)
      await page.mouse.dblclick(x, y)
      await expect.poll(() => relayouts(page, id, backend).then(l => l.length)).toBe(1)
      expect((await relayouts(page, id, backend))[0]).toEqual({ 'xaxis.autorange': true, 'yaxis.range': [0, 20] })
      expect(await xRanges(page, id, backend)).toEqual([null])
      const reset = await settle(page, id, backend, 'reset', MIN_MS)
      expect([reset.state.x.range, reset.state.y.range]).toEqual([[1, 10], [0, 20]])
    })

    test(`with a home (the layout's \`xaxis.range\`), a double-click asks for it; at home, for autorange; then home again (${backend})`, async ({ page }) => {
      const id = 'x-range-home'
      await open(page, id, backend)
      const before = await settle(page, id, backend, 'initial', MIN_MS)
      const [x, y] = await plotCenter(page, id, backend)
      const steps = [before.state.x.range]
      for (const n of [1, 2, 3]) {
        await page.mouse.dblclick(x, y)
        await expect.poll(() => xRanges(page, id, backend).then(l => l.length)).toBe(n)
        steps.push((await settle(page, id, backend, `reset ${n}`, MIN_MS)).state.x.range)
      }
      expect([steps, await xRanges(page, id, backend), await relayouts(page, id, backend)]).toEqual([
        [[2, 8], [3, 7], [1, 10], [3, 7]],
        [[3, 7], null, [3, 7]],
        [{ 'xaxis.range': [3, 7] }, { 'xaxis.autorange': true }, { 'xaxis.range': [3, 7] }],
      ])
    })

    test(`the fade's range pins aren't a pan: hovering the legend asks for nothing (${backend})`, async ({ page }) => {
      const id = 'x-range-auto'
      await open(page, id, backend)
      const before = await settle(page, id, backend, 'initial', MIN_MS)
      const items = page.locator(`[data-plot="${id}"] ${itemSelector(backend)}`)
      await items.nth(1).hover({ force: true })
      const hovered = await settle(page, id, backend, 'hovered', MIN_MS)
      expect(hovered.state.traces.map(t => t.opacity < 1)).toEqual([true, false, true])
      await page.mouse.move(0, 0)
      const out = await settle(page, id, backend, 'out', OUT_MIN_MS)
      expect(await xRanges(page, id, backend)).toEqual([])
      expect([hovered.state.x.range, out.state.x.range]).toEqual([before.state.x.range, before.state.x.range])
    })

    test(`on a date axis, \`Date\`s in and out; a box zoom along x asks for its range (${backend})`, async ({ page }) => {
      const id = 'x-range-date'
      await open(page, id, backend)
      const before = await settle(page, id, backend, 'initial', MIN_MS)
      expect(before.state.x.range).toEqual([Date.UTC(2024, 0, 2), Date.UTC(2024, 0, 9)])
      const f = await zoomDrag(page, await plotBox(page, id, backend), [-140, 6])
      await expect.poll(() => xRanges(page, id, backend).then(l => l.length)).toBe(1)
      const [asked] = await xRanges(page, id, backend) as string[][]
      const ex = part(before.state.x.range, f.x)
      expect([dateMs(asked[0]) - ex[0], dateMs(asked[1]) - ex[1]].map(d => Math.abs(d) < 1)).toEqual([true, true])
      const [update] = await relayouts(page, id, backend) as Record<string, string>[]
      expect(Object.keys(update)).toEqual(['xaxis.range[0]', 'xaxis.range[1]'])
      expect([update['xaxis.range[0]'], update['xaxis.range[1]']].map(v => DATE_STR.test(v))).toEqual([true, true])
      const after = await settle(page, id, backend, 'zoomed', MIN_MS)
      expect([after.state.x.range[0] - dateMs(asked[0]), after.state.x.range[1] - dateMs(asked[1])].map(d => Math.abs(d) < 1)).toEqual([true, true])
    })
  }
})

test.describe('stacked panels (`yaxis2` without `overlaying`)', () => {
  for (const backend of ['plotly', 'svg'] as const) {
    test(`a box in a panel zooms x and that panel's y; a pan moves them by its height; a double-click resets them (${backend})`, async ({ page }) => {
      const id = 'zoom-stacked'
      await open(page, id, backend)
      const before = await settle(page, id, backend, 'initial', MIN_MS)
      // the band above (`y2`): x and `y2` zoom, `y` stays
      const band = await plotBox(page, id, backend, 'xy2')
      const f = await zoomDrag(page, band, [120, 30])
      await expect.poll(() => relayouts(page, id, backend).then(l => l.length)).toBe(1)
      const [update] = await relayouts(page, id, backend) as Record<string, number>[]
      expect(Object.keys(update)).toEqual(['xaxis.range[0]', 'xaxis.range[1]', 'yaxis2.range[0]', 'yaxis2.range[1]'])
      const [ex, ey2] = [part(before.state.x.range, f.x), part(before.state.y2!.range, f.y)]
      expect([update['xaxis.range[0]'] - ex[0], update['xaxis.range[1]'] - ex[1], update['yaxis2.range[0]'] - ey2[0], update['yaxis2.range[1]'] - ey2[1]].map(d => Math.abs(d) < 1e-6)).toEqual([true, true, true, true])
      const zoomed = await settle(page, id, backend, 'zoomed', MIN_MS)
      expect(zoomed.state.y.range).toEqual(before.state.y.range)

      // the main panel: a box along y only zooms `y`, by the main panel's height
      const main = await plotBox(page, id, backend, 'xy')
      const fy = await zoomDrag(page, main, [3, 40])
      await expect.poll(() => relayouts(page, id, backend).then(l => l.length)).toBe(2)
      const yOnly = (await relayouts(page, id, backend))[1] as Record<string, number>
      expect(Object.keys(yOnly)).toEqual(['yaxis.range[0]', 'yaxis.range[1]'])
      const ey = part(before.state.y.range, fy.y)
      expect([yOnly['yaxis.range[0]'] - ey[0], yOnly['yaxis.range[1]'] - ey[1]].map(d => Math.abs(d) < 1e-6)).toEqual([true, true])

      // double-click in the band: x and `y2` back (x was zoomed: plotly's 'reset+autosize' resets), `y` stays zoomed
      await page.mouse.dblclick(Math.round(band.x + band.width / 2), Math.round(band.y + band.height / 2))
      await expect.poll(() => relayouts(page, id, backend).then(l => l.length)).toBe(3)
      expect((await relayouts(page, id, backend))[2]).toEqual({ 'xaxis.autorange': true, 'yaxis2.autorange': true })
      const reset = await settle(page, id, backend, 'reset', MIN_MS)
      expect([reset.state.x.range, reset.state.y2!.range]).toEqual([before.state.x.range, before.state.y2!.range])
      expect(reset.state.y.range.map((v, i) => Math.abs(v - ey[i]) < 1e-6)).toEqual([true, true])
    })

    test(`a pan in the band moves x and \`y2\` by the band's size (${backend})`, async ({ page }) => {
      const id = 'pan-stacked'
      await open(page, id, backend)
      const before = await settle(page, id, backend, 'initial', MIN_MS)
      const band = await plotBox(page, id, backend, 'xy2')
      await zoomDrag(page, band, [80, 20])
      await expect.poll(() => relayouts(page, id, backend).then(l => l.length)).toBe(1)
      const [update] = await relayouts(page, id, backend) as Record<string, number>[]
      expect(Object.keys(update)).toEqual(['xaxis.range[0]', 'xaxis.range[1]', 'yaxis2.range[0]', 'yaxis2.range[1]'])
      const [ex, ey2] = [panned(before.state.x.range, 80, band.width, -1), panned(before.state.y2!.range, 20, band.height, 1)]
      expect([update['xaxis.range[0]'] - ex[0], update['xaxis.range[1]'] - ex[1], update['yaxis2.range[0]'] - ey2[0], update['yaxis2.range[1]'] - ey2[1]].map(d => Math.abs(d) < 1e-6)).toEqual([true, true, true, true])
      const after = await settle(page, id, backend, 'panned', MIN_MS)
      expect(after.state.y.range).toEqual(before.state.y.range)
    })
  }
})

test.describe('`scaleanchor`, and panels on `xaxis2`', () => {
  type Subplot = 'xy' | 'xy2' | 'x2y'
  type Gesture = { drag: [number, number], in: Subplot } | { dblclick: Subplot } | { wheel: number, in: Subplot }
  interface Ranges { x: [number, number], x2: [number, number] | null, y: [number, number], y2: [number, number] | null }
  /** A backend through `gestures` (a drag from a panel's center, a double-click or a wheel turn there), each calling
   *  `onRelayout` once: the updates, and the axes' ranges after each. */
  async function run(page: Page, id: string, backend: Backend, gestures: Gesture[]) {
    await open(page, id, backend)
    const ranges: Ranges[] = []
    for (const [i, g] of gestures.entries()) {
      const box = await plotBox(page, id, backend, 'dblclick' in g ? g.dblclick : g.in)
      const center = [Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2)] as const
      if ('drag' in g) await zoomDrag(page, box, g.drag)
      else if ('wheel' in g) {
        await page.mouse.move(center[0] + 7, center[1] - 5)
        await page.mouse.wheel(0, g.wheel)
      } else await page.mouse.dblclick(...center)
      await expect.poll(() => relayouts(page, id, backend).then(l => l.length), `${backend}: gesture ${i} calls \`onRelayout\``).toBe(i + 1)
      const { state } = await settle(page, id, backend, `gesture ${i}`, MIN_MS)
      ranges.push({ x: state.x.range, x2: state.x2?.range ?? null, y: state.y.range, y2: state.y2?.range ?? null })
    }
    return { updates: await relayouts(page, id, backend) as Record<string, number | boolean>[], ranges }
  }
  /** Where `ours` and `plotly` differ: numbers by more than 1e-6 of their size (the backends' float math runs in
   *  different orders), anything else at all (keys in any order). */
  function differences(ours: unknown, plotly: unknown, path = ''): { path: string, ours: unknown, plotly: unknown }[] {
    if (typeof ours === 'number' && typeof plotly === 'number') return Math.abs(ours - plotly) <= 1e-6 * Math.max(1, Math.abs(plotly)) ? [] : [{ path, ours, plotly }]
    if (ours && plotly && typeof ours === 'object' && typeof plotly === 'object') {
      const [o, p] = [ours as Record<string, unknown>, plotly as Record<string, unknown>]
      return [...new Set([...Object.keys(p), ...Object.keys(o)])].flatMap(k => differences(o[k], p[k], `${path}${Array.isArray(plotly) ? `[${k}]` : `.${k}`}`))
    }
    return ours === plotly ? [] : [{ path, ours, plotly }]
  }
  const CASES: { id: string, title: string, gestures: Gesture[] }[] = [
    {
      id: 'zoom-joint',
      title: 'a box in the main panel keeps its aspect; one in a marginal zooms the main panel\'s other axis about its center; a double-click resets them',
      gestures: [{ drag: [120, 40], in: 'xy' }, { drag: [60, 3], in: 'xy' }, { drag: [-80, 10], in: 'xy2' }, { drag: [15, -50], in: 'x2y' }, { dblclick: 'xy' }],
    },
    {
      id: 'zoom-joint',
      title: "the wheel zooms a panel's axes about the pointer, and those constrained to them about their centers",
      gestures: [{ wheel: -100, in: 'xy' }, { wheel: -100, in: 'xy2' }, { wheel: 100, in: 'x2y' }, { dblclick: 'xy' }],
    },
    { id: 'pan-joint', title: 'a pan in a panel moves its own axes', gestures: [{ drag: [80, -30], in: 'xy' }, { drag: [-20, 25], in: 'x2y' }, { drag: [30, 10], in: 'xy2' }, { dblclick: 'xy' }] },
    { id: 'zoom-linked', title: '`x2` zooms with `x` (and `x` with `x2`), about its center', gestures: [{ drag: [100, 40], in: 'xy' }, { drag: [-60, 20], in: 'x2y' }, { dblclick: 'xy' }] },
  ]
  for (const { id, title, gestures } of CASES) {
    test(`${title} (${id}): the backends agree`, async ({ page }) => {
      const plotly = await run(page, id, 'plotly', gestures)
      const svg = await run(page, id, 'svg', gestures)
      console.log(`${id}: ${JSON.stringify(plotly.updates)}`)
      expect(differences(svg, plotly)).toEqual([])
    })
  }
})

test.describe('`config.doubleClick`', () => {
  // `false` keeps the zoom, but plotly still relayouts, with nothing
  const RESET = { 'xaxis.range': [2, 8], 'yaxis.autorange': true }
  const AUTO = { 'xaxis.autorange': true, 'yaxis.autorange': true }
  const cases = [
    ['default', [RESET, AUTO]],
    ['reset', [RESET, RESET]],
    ['autosize', [AUTO, AUTO]],
    ['off', [{}, {}]],
  ] as const
  for (const backend of ['plotly', 'svg'] as const) {
    for (const [mode, updates] of cases) {
      test(`${mode}: after a zoom, then again (${backend})`, async ({ page }) => {
        const id = `dblclick-${mode}`
        await open(page, id, backend)
        const initial = await settle(page, id, backend, 'initial', MIN_MS)
        await zoomDrag(page, await plotBox(page, id, backend), [100, 50])
        await expect.poll(() => relayouts(page, id, backend).then(l => l.length)).toBe(1)
        const zoomed = await settle(page, id, backend, 'zoomed', MIN_MS)
        const ranges = [zoomed]
        for (let i = 0; i < 2; i++) {
          const [cx, cy] = await plotCenter(page, id, backend)
          await page.mouse.dblclick(cx, cy)
          await expect.poll(() => relayouts(page, id, backend).then(l => l.length)).toBe(2 + i)
          ranges.push(await settle(page, id, backend, `double-click ${i + 1}`, MIN_MS))
        }
        expect((await relayouts(page, id, backend)).slice(1)).toEqual(updates)
        const xy = (s: typeof initial) => [s.state.x.range, s.state.y.range]
        // `reset`: the layout's x range; `autosize`: the data's x (1 to 10, lines only). y autoranges in both (it
        // doesn't depend on x's range).
        const expected = (u: object) => u === RESET ? [[2, 8], initial.state.y.range] : u === AUTO ? [[1, 10], initial.state.y.range] : xy(zoomed)
        expect(xy(initial)[0]).toEqual([2, 8])
        expect(ranges.slice(1).map(xy)).toEqual(updates.map(expected))
      })
    }
  }
})

test.describe('touch', () => {
  test.use({ hasTouch: true })

  test('state machine (default-fade, svg)', async ({ page }) => {
    const svg = await run(page, 'default-fade', 'svg', TOUCH)
    expect(svg.map(s => [s.step, s.log.at(-1) ?? null, s.state.traces.map(t => t.opacity)])).toEqual([
      ['initial', null, [1, 1, 1]],
      ['tap A', 'A', [1, 0.3, 0.3]],
      ['touchDrag', 'A', [1, 0.3, 0.3]],
      ['touchTap', null, [1, 1, 1]],
      ['tap B', 'B', [0.3, 1, 0.3]],
      ['tap B', null, [1, 1, 1]],
      ['tap C', 'C', [0.3, 0.3, 1]],
      ['touchDrag', 'C', [0.3, 0.3, 1]],
      ['touchTap', null, [1, 1, 1]],
    ])
    expect(svg.at(-1)!.log).toEqual([null, 'A', null, 'B', null, 'C', null])
  })

  for (const fx of FIXTURES) {
    test(`interaction parity (touch): ${fx.id}`, async ({ page }) => {
      const plotly = await run(page, fx.id, 'plotly', TOUCH)
      const svg = await run(page, fx.id, 'svg', TOUCH)
      expectParity(plotly, svg, fx.id)
    })
  }
})

test.describe('`highlight` (a custom legend)', () => {
  /** Hover, pin, preview and unpin with the custom legend's buttons; each step's traces and axes. */
  async function runCustom(page: Page, id: string, backend: Backend): Promise<Snapshot[]> {
    await page.goto(`/svg-interact.html?fixture=${id}&backend=${backend}`)
    await page.locator(`[data-plot="${id}"] ${backend === 'plotly' ? '.nsewdrag' : '.pltly-plot-bg'}`).first().waitFor()
    const button = (name: string) => page.locator(`[data-legend-button="${name}"]`)
    const out = [await settle(page, id, backend, 'initial', MIN_MS)]
    const steps: [string, () => Promise<void>][] = [
      ['hover A', () => button('A').hover()],
      ['leave', () => page.mouse.move(0, 0)],
      ['click B', () => button('B').click()],
      ['hover A', () => button('A').hover()],
      ['leave', () => page.mouse.move(0, 0)],
      ['click B', () => button('B').click()],
      ['leave', () => page.mouse.move(0, 0)],
    ]
    for (const [step, act] of steps) {
      await act()
      out.push(await settle(page, id, backend, step, CLICK_MIN_MS))
    }
    return out
  }

  for (const id of ['custom-legend', 'custom-legend-axis']) {
    test(`interaction parity: ${id}`, async ({ page }) => {
      // (`log` is the plot's own legend's `onActiveTraceChange`, which `highlight` replaces: the plotly backend
      // still reports its initial `null`)
      const states = (ss: Snapshot[]) => ss.map(({ step, state }) => ({ step, log: [], state }))
      const plotly = await runCustom(page, id, 'plotly')
      const svg = await runCustom(page, id, 'svg')
      expectParity(states(plotly), states(svg), id)
    })
  }

  // parity alone would pass if both backends ignored `highlight`: pin what fades, on the SVG backend
  test('what fades (custom-legend, svg)', async ({ page }) => {
    const svg = await runCustom(page, 'custom-legend', 'svg')
    // each line's color, and faded (`fadeColor`)
    const [A, B, C] = ['rgb(31, 119, 180)', 'rgb(255, 127, 14)', 'rgb(44, 160, 44)']
    const [A_, B_, C_] = ['rgb(89, 134, 166)', 'rgb(166, 125, 89)', 'rgb(89, 166, 89)']
    const all = [[1, A], [1, B], [1, C]]
    expect(svg.map(s => [s.step, s.state.traces.map(t => [t.opacity, t.lineColor])])).toEqual([
      ['initial', all],
      ['hover A', [[1, A], [1, B_], [1, C_]]],
      ['leave', all],
      ['click B', [[1, A_], [1, B], [1, C_]]],
      // a hovered trace while another is pinned: its own color, at 0.7
      ['hover A', [[0.7, A], [1, B], [1, C_]]],
      ['leave', [[1, A_], [1, B], [1, C_]]],
      ['click B', all],
      ['leave', all],
    ])
  })
})

test("an unpinning click in the same task as the pointer's move onto its item: the item it left never turns active (SVG)", async ({ page }) => {
  // React renders a click (discrete) before an earlier mouseover's update (continuous) when it hasn't got to that yet,
  // as on a busy main thread: the click must hover its own item, or the unpin sees the item left behind (still hovered
  // for the mouseout debounce) as the active one, for a render
  const id = 'default-fade'
  await open(page, id, 'svg')
  const hit = (name: string) => `[data-plot="${id}"] .pltly-legend-item[data-name="${name}"] .pltly-legend-hit`
  await page.locator(hit('B')).click()
  await settle(page, id, 'svg', 'click B', CLICK_MIN_MS)
  await page.locator(hit('A')).hover()
  await settle(page, id, 'svg', 'hover A', MIN_MS)
  await page.evaluate(([a, b]) => {
    const [from, to] = [document.querySelector(a)!, document.querySelector(b)!]
    from.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: to }))
    to.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: from }))
    for (const type of ['mousedown', 'mouseup', 'click']) to.dispatchEvent(new MouseEvent(type, { bubbles: true }))
  }, [hit('A'), hit('B')] as const)
  const { log } = await settle(page, id, 'svg', 'click B', CLICK_MIN_MS)
  expect(log).toEqual([null, 'B', null])
})

test.describe('custom legend items (`legendItem`, SVG only)', () => {
  /** Hover, pin, preview and unpin through the legend's items; each step's snapshot, and each chip's `data-state`. */
  async function run(page: Page, id: string) {
    await page.goto(`/svg-interact.html?fixture=${id}&backend=svg`)
    await page.locator(`[data-plot="${id}"] .pltly-plot-bg`).first().waitFor()
    const item = (name: string) => page.locator(`[data-plot="${id}"] .pltly-legend-item[data-name="${name}"] .pltly-legend-hit`)
    const chips = () => page.locator(`[data-plot="${id}"] .pltly-legend-item`).evaluateAll(els =>
      els.map(el => [el.getAttribute('data-name'), el.querySelector('.chip')?.getAttribute('data-state') ?? null]))
    const out = [{ ...await settle(page, id, 'svg', 'initial', MIN_MS), chips: await chips() }]
    const steps: [string, () => Promise<void>][] = [
      ['hover A', () => item('A').hover()],
      ['leave', () => page.mouse.move(0, 0)],
      ['click B', () => item('B').click()],
      ['hover A', () => item('A').hover()],
      // (from A: the click moves onto B, and React renders the click before B's mouseover)
      ['click B', () => item('B').click()],
      ['leave', () => page.mouse.move(0, 0)],
    ]
    for (const [step, act] of steps) {
      await act()
      out.push({ ...await settle(page, id, 'svg', step, CLICK_MIN_MS), chips: await chips() })
    }
    return out
  }

  test("the plot fades as with plotly's items, and each chip is told its state", async ({ page }) => {
    const custom = await run(page, 'custom-legend-items')
    const plain = await run(page, 'default-fade')
    // the traces and `onActiveTraceChange`, as with the default items
    const plot = (ss: typeof custom) => ss.map(({ step, log, state }) => ({ step, log, traces: state.traces }))
    expect(plot(custom)).toEqual(plot(plain))
    expect(custom.map(s => [s.step, s.chips])).toEqual([
      ['initial', [['A', ''], ['B', ''], ['C', '']]],
      ['hover A', [['A', 'hovered active'], ['B', 'dimmed'], ['C', 'dimmed']]],
      ['leave', [['A', ''], ['B', ''], ['C', '']]],
      // (the pointer stays on B)
      ['click B', [['A', 'dimmed'], ['B', 'hovered pinned active'], ['C', 'dimmed']]],
      ['hover A', [['A', 'hovered dimmed'], ['B', 'pinned active'], ['C', 'dimmed']]],
      // unpinned: still hovered, but not active until the pointer leaves it (`useSoloTrace`)
      ['click B', [['A', ''], ['B', 'hovered'], ['C', '']]],
      ['leave', [['A', ''], ['B', ''], ['C', '']]],
    ])
  })
})
