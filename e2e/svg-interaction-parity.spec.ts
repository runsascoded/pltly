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
import { FIXTURES } from '../demo/src/interact-fixtures'
import type { InteractState } from '../demo/src/svg-interact'

type Backend = 'plotly' | 'svg'
type Step =
  | { kind: 'hover' | 'click' | 'tap', item: number }
  /** Leave the hovered item and enter `item` 5ms later, as when the pointer crosses a gap
   *  between items (shorter than the 16ms mouseout debounce: no intermediate "no hover"). */
  | { kind: 'glide', from: number, item: number }
  | { kind: 'out' | 'plotClick' | 'pageClick' | 'touchDrag' | 'touchTap' }
interface Snapshot { step: string, log: (string | null)[], state: InteractState }

/** Settle times: past the 16ms mouseout debounce + a render; clicks also past plotly's 300ms
 *  `doubleClickDelay` so consecutive clicks on different items aren't a double-click. */
const SETTLE_MS = 150
const CLICK_SETTLE_MS = 450

const itemSelector = (b: Backend) => b === 'plotly' ? '.legend .traces' : '.pltly-legend-item'

async function open(page: Page, id: string, backend: Backend) {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=${backend}`)
  await page.locator(`[data-plot="${id}"] ${itemSelector(backend)}`).first().waitFor()
  await page.waitForTimeout(SETTLE_MS)
}

async function snapshot(page: Page, id: string, backend: Backend, step: string): Promise<Snapshot> {
  return page.evaluate(({ id, backend, step }) => ({
    step,
    log: window.interactLogs[`${id}:${backend}`] ?? [],
    state: window.interactState(id, backend),
  }), { id, backend, step })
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
  const out = [await snapshot(page, id, backend, 'initial')]
  const names = out[0].state.legend.map(l => l.name)
  const items = page.locator(`[data-plot="${id}"] ${itemSelector(backend)}`)
  for (const s of steps) {
    let label: string = s.kind
    if ('item' in s) {
      const k = s.item % names.length
      label = `${s.kind} ${names[k]}`
      if (s.kind === 'hover') await items.nth(k).hover({ force: true })
      else if (s.kind === 'click') await items.nth(k).click({ force: true })
      else if (s.kind === 'tap') await items.nth(k).tap({ force: true })
      else {
        const from = await items.nth(s.from % names.length).elementHandle()
        const to = await items.nth(k).elementHandle()
        await page.evaluate(async ([a, b]) => {
          const ev = (type: string) => new MouseEvent(type, { bubbles: true, cancelable: true, view: window })
          a!.dispatchEvent(ev('mouseout'))
          await new Promise(r => setTimeout(r, 5))
          b!.dispatchEvent(ev('mouseover'))
        }, [from, to] as const)
      }
    } else if (s.kind === 'out') {
      await page.mouse.move(0, 0)
    } else if (s.kind === 'plotClick') {
      const [x, y] = await plotCenter(page, id, backend)
      await page.mouse.click(x, y)
    } else if (s.kind === 'pageClick') {
      await page.mouse.click(5, 5)
    } else if (s.kind === 'touchDrag') {
      await touchGesture(page, [100, 100], [100, 130])
    } else {
      await touchGesture(page, [100, 100], [102, 101])
    }
    await page.waitForTimeout(s.kind === 'hover' || s.kind === 'out' || s.kind === 'touchDrag' ? SETTLE_MS : CLICK_SETTLE_MS)
    out.push(await snapshot(page, id, backend, label))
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
 * Expected to differ (improve): the plotly backend's pinned-legend **bold** is lost whenever the
 * pin changes the active trace. `applyLegendBold` sets an inline `font-weight`, the fade's
 * `Plotly.restyle` then runs `doTraceStyle`, which ends in `legend.draw(gd)` → `drawTexts` →
 * `Drawing.font`, resetting the text style; bold is only re-applied on `plotly_afterplot`, which a
 * restyle doesn't emit. The SVG backend renders bold declaratively from the pin. So bold is
 * compared as "plotly ⊆ svg" (plotly never bolds an entry the SVG backend doesn't); the SVG
 * backend's bold is pinned exactly by the state-machine test, and the plotly loss by
 * `plotly backend drops the pin bold after a restyle`.
 */
const withoutBold = (s: Snapshot) => ({ ...s, state: { ...s.state, legend: s.state.legend.map(({ bold: _, ...l }) => l) } })
const boldNames = (s: Snapshot) => s.state.legend.filter(l => l.bold).map(l => l.name)

/**
 * Expected to differ (improve), per fixture: fields stripped before comparing, and asserted to
 * still differ somewhere (so a fix surfaces as a failure prompting removal).
 */
const EXPECTED_DIFFS: Record<string, { strip: (s: Snapshot) => Snapshot, differs: (p: Snapshot, s: Snapshot) => boolean, reason: string }> = {
  'bar-active-wide': {
    reason: 'plotly re-autoranges x for the active `width` restyle (a calc edit) BEFORE `applyFadeSolo` pins "the current" ranges, so it pins the widened range, which then sticks after un-hover until the next `Plotly.react`; the SVG backend pins the pre-style range, which is what the pin is for ("so a concurrent restyle can\'t trigger autorange and shift the plot area")',
    strip: s => ({ ...s, state: { ...s.state, traces: s.state.traces.map(t => ({ ...t, barWidth: null })) } }),
    differs: (p, s) => p.state.traces.some((t, i) => t.barWidth !== s.state.traces[i].barWidth),
  },
}

function expectParity(plotly: Snapshot[], svg: Snapshot[], id: string) {
  expect(svg.map(s => s.step)).toEqual(plotly.map(s => s.step))
  const expected = EXPECTED_DIFFS[id]
  if (expected) {
    expect(plotly.some((p, k) => expected.differs(p, svg[k])), `expected diff no longer occurs (${expected.reason}); remove it`).toBe(true)
    plotly = plotly.map(expected.strip)
    svg = svg.map(expected.strip)
  }
  plotly.forEach((p, k) => {
    expect(withoutBold(svg[k]), `after "${p.step}"`).toEqual(withoutBold(p))
    const svgBold = boldNames(svg[k])
    expect(boldNames(p).filter(n => !svgBold.includes(n)), `bold after "${p.step}"`).toEqual([])
  })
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
    ])
    // Every call, in order: gliding between items (`glide A`) never reports an intermediate
    // `null` (the 16ms mouseout debounce).
    expect(svg.at(-1)!.log).toEqual([null, 'A', null, 'B', 'A', 'B', null, 'C', null, 'A', null])
  })
})

test('plotly backend drops the pin bold after a restyle (expected to improve)', async ({ page }) => {
  // `click B` while A is pinned: active A → B restyles the fade, wiping B's bold on plotly only.
  const plotly = await run(page, 'default-fade', 'plotly', MOUSE.slice(0, 8))
  const svg = await run(page, 'default-fade', 'svg', MOUSE.slice(0, 8))
  expect([plotly, svg].map(r => r.map(s => [s.step, boldNames(s)]).slice(5))).toEqual([
    [['click A', ['A']], ['hover B', ['A']], ['out', ['A']], ['click B', []]],
    [['click A', ['A']], ['hover B', ['A']], ['out', ['A']], ['click B', ['B']]],
  ])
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
