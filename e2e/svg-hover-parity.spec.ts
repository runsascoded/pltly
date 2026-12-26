/**
 * Hover parity: the same pointer positions on `<Plot>` (plotly backend) and `<Plot backend="svg">`,
 * with the same props (`demo/src/hover-configs.ts`), must give equal structured results
 * (`demo/src/hover-compare.ts`) after every move:
 * - hovered points: `curveNumber`, `pointNumber`, `x`, `y`, `customdata`, as `onHover` reports them
 *   (plotly: `plotly_hover`, i.e. `gd._hoverdata`), exactly;
 * - label text: per-point labels (`text.nums` / `text.name` lines, anchor, font, color), the common
 *   axis label, and the unified box (title, rows in order, row symbols), exactly;
 * - label geometry: box outlines (path vertices, arrow tip included), text anchors, the name box,
 *   the unified box and rows, within `labelPxTol`;
 * - spikes: line endpoints / marker circles within `SPIKE_PX_TOL`; colors, widths, dashes exactly;
 * - the full `onHover` / `onUnhover` log at the end (a final move off the plot unhovers).
 *
 * Positions per fixture: a grid over the plot area (edges and corners included), 1px inside each
 * border, trace 0's first data points (plotly's own pixel positions) and the midpoints between them.
 * Each backend renders alone (`svg-hover.html?fixture=…&backend=…`); plotly throttles hover to
 * one per 50ms (`HOVERMINTIME`), so its moves are spaced `PLOTLY_HOVER_MS` apart.
 *
 * Tolerances (stated): `labelPxTol` = 1px for label geometry, whose widths come from text
 * measurement (canvas `measureText` vs plotly's `getBoundingClientRect`); `SPIKE_PX_TOL` = 0.5px.
 * On Linux, whose text measurements agree less closely (its deviations are mostly whole pixels, as if each run
 * of text rounded), 1.5px, and 2px for labels with superscripts (a second run per value).
 * The observed worst deviations are logged per fixture.
 *
 * Accepted divergences go in `EXPECTED_DIFFS_STOCK` (stock plotly 2.x only; the fork, 3.3.1, is the
 * reference), each asserted to still occur so a fix surfaces as a failure prompting removal.
 */
import { test, expect, type Page } from '@playwright/test'
import { HOVER_FIXTURES } from '../demo/src/hover-configs'
import type { HoverLogEntry, HoverSnapshot } from '../demo/src/svg-hover'

type Backend = 'plotly' | 'svg'
type Pos = [number, number]

const LINUX = process.platform === 'linux'
/** The `power-*` fixtures' hover values have superscripts (`×10<sup>p</sup>`). */
const labelPxTol = (id: string) => LINUX ? (id.startsWith('power-') ? 2 : 1.5) : 1
const SPIKE_PX_TOL = 0.5
const PLOTLY_HOVER_MS = 55

const GRID_X = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1]
const GRID_Y = [0, 0.5, 1]

interface Step { pos: Pos, snap: HoverSnapshot }
interface Run { steps: Step[], log: HoverLogEntry[] }

const plotSelector = (b: Backend) => b === 'plotly' ? '.nsewdrag' : '.pltly-plot-bg'

async function open(page: Page, id: string, backend: Backend) {
  await page.goto(`/svg-hover.html?fixture=${id}&backend=${backend}`)
  await page.locator(`[data-plot="${id}"] ${plotSelector(backend)}`).first().waitFor()
  await page.waitForFunction(() => !!window.plotlyVersion)
}

async function positions(page: Page, id: string): Promise<Pos[]> {
  const { points, plot, others } = await page.evaluate(id => window.hoverTargets(id), id)
  // the grid's edges stay 0.5px inside: exactly on the border, plotly's axis drag handles (drawn
  // over the plot area's edge when axes aren't `fixedrange`) take the pointer
  const inset = (v: number, len: number) => Math.min(Math.max(v, 0.5), len - 0.5)
  const area = ({ x, y, width: w, height: h }: { x: number, y: number, width: number, height: number }): Pos[] => [
    ...GRID_Y.flatMap(fy => GRID_X.map(fx => [x + inset(fx * w, w), y + inset(fy * h, h)] as Pos)),
    [x + 1, y + h / 2], [x + w - 1, y + h / 2], [x + w / 2, y + 1], [x + w / 2, y + h - 1],
  ]
  // and between stacked panels, where nothing hovers
  const gaps: Pos[] = others.map(o => [o.x + o.width / 2, o.y < 0 ? (o.y + o.height) / 2 : (plot.height + o.y) / 2])
  return [...area({ x: 0, y: 0, ...plot }), ...others.flatMap(area), ...gaps, ...points]
}

const frames = (page: Page) => page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))))

async function run(page: Page, id: string, backend: Backend, pos: Pos[]): Promise<Run> {
  await open(page, id, backend)
  const box = (await page.locator(`[data-plot="${id}"] ${plotSelector(backend)}`).first().boundingBox())!
  const steps: Step[] = []
  for (const p of pos) {
    if (backend === 'plotly') await page.waitForTimeout(PLOTLY_HOVER_MS)
    await page.mouse.move(box.x + p[0], box.y + p[1])
    if (backend === 'svg') await frames(page)
    steps.push({ pos: p, snap: await page.evaluate(([id, b]) => window.hoverSnapshot(id, b), [id, backend] as const) })
  }
  if (backend === 'plotly') await page.waitForTimeout(PLOTLY_HOVER_MS)
  await page.mouse.move(0, 0)
  if (backend === 'svg') await frames(page)
  const log = await page.evaluate(key => window.hoverLogs[key] ?? [], `${id}:${backend}`)
  return { steps, log }
}

interface Diff { path: string, ours: unknown, plotly: unknown }
interface Dev { label: number, spike: number }

/** Numbers compared exactly (everything else numeric is a pixel coordinate). */
const EXACT = /^points|\.(fontSize|strokeWidth|symbolOpacity|r)$|\.dash\[|^hover\.spikes\[\d+\]\.width$|\.line\.width$/

function diff(ours: unknown, plotly: unknown, path: string, out: Diff[], dev: Dev, labelTol: number): void {
  if (typeof ours === 'number' && typeof plotly === 'number') {
    if (EXACT.test(path)) {
      if (ours !== plotly) out.push({ path, ours, plotly })
      return
    }
    const d = Math.abs(ours - plotly)
    const spike = path.startsWith('hover.spikes')
    if (spike) dev.spike = Math.max(dev.spike, d)
    else dev.label = Math.max(dev.label, d)
    if (!(d <= (spike ? SPIKE_PX_TOL : labelTol))) out.push({ path, ours, plotly })
    return
  }
  if (Array.isArray(ours) && Array.isArray(plotly)) {
    if (ours.length !== plotly.length) {
      out.push({ path: `${path}.length`, ours: ours.length, plotly: plotly.length })
      return
    }
    ours.forEach((v, i) => diff(v, plotly[i], `${path}[${i}]`, out, dev, labelTol))
    return
  }
  if (ours && plotly && typeof ours === 'object' && typeof plotly === 'object') {
    for (const k of new Set([...Object.keys(ours), ...Object.keys(plotly)])) {
      diff((ours as Record<string, unknown>)[k], (plotly as Record<string, unknown>)[k], path ? `${path}.${k}` : k, out, dev, labelTol)
    }
    return
  }
  if (ours !== plotly) out.push({ path, ours, plotly })
}

/**
 * Stock plotly 2.35.3 only (fixture → diff paths that may differ, and why). The fork (3.3.1) is what
 * consumers run and what `pltly/svg` follows.
 */
const STOCK_UNIFIED_BG = "unified box background: with the legend hidden, stock 2.35.3 uses `paper_bgcolor` (transparent under pltly's theme); the fork always has a legend container and uses `combine(legend.bgcolor, paper_bgcolor)` (`fx/hoverlabel_defaults.ts`, `legend/defaults.ts#groupDefaults`), which `pltly/svg` follows"
const STOCK_UNIFIED_ORDER = "unified rows for stacked bars: stock 2.35.3 lists them in trace order; the fork applies the main legend's `traceorder` (`reversed` for stacks; `fx/hover.ts#createHoverText` forces it onto the mock legend), which `pltly/svg` follows"
const BG = /^hover\.unified\.bg\.fill$/
const BG_AND_ORDER = /^hover\.unified\.(bg\.fill|items\[\d+\]\.(bar\.(fill|pattern)|text\.lines\[\d+\]))$/
const EXPECTED_DIFFS_STOCK: Record<string, { paths: RegExp, reason: string }> = {
  ...Object.fromEntries([
    'x-unified-lines', 'x-unified-markers', 'x-unified-bars-group', 'y-unified-hbars', 'x-unified-relative-line', 'date-x-unified',
    'template-y-fmt', 'template-date', 'tickformat-pct', 'skip-shadows', 'legend-grouped', 'legend-fade', 'legend-hide', 'gaps',
    'category-hbars-y-unified', 'zorder-x-unified', 'y2-x-unified', 'marker-opacity-x-unified', 'fill-unified', 'text-unified', 'affix-x-unified',
    'stack-gaps-unified', 'x-unified-bubbles', 'stacked-x-unified-axis', 'stacked-x-unified', 'log-x-unified', 'power-x-unified',
    'scattergl-x-unified', 'subplots-grid-x-unified-axis',
  ].map(id => [id, { paths: BG, reason: STOCK_UNIFIED_BG }])),
  ...Object.fromEntries(['x-unified-bars-stack', 'y-unified-hbars-stack', 'date-monthly-bars', 'category-x-unified-stack', 'category-rotated-automargin', 'barnorm-x-unified', 'pattern-x-unified', 'pinned-x-unified', 'histogram-x-unified-stack']
    .map(id => [id, { paths: BG_AND_ORDER, reason: `${STOCK_UNIFIED_BG}; ${STOCK_UNIFIED_ORDER}` }])),
  // rows of different heights, so the order moves everything in them
  'bar-text-x-unified': { paths: /^hover\.unified\.(bg\.fill$|items\[)/, reason: `${STOCK_UNIFIED_BG}; ${STOCK_UNIFIED_ORDER}` },
}

let plotlyVersion: string
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  await open(page, HOVER_FIXTURES[0].id, 'plotly')
  plotlyVersion = await page.evaluate(() => window.plotlyVersion!)
  await page.close()
})

test('plotly build under test', async () => {
  console.log(`plotly under test: ${plotlyVersion}`)
  const expected = process.env.PLOTLY_EXPECT_VERSION
  if (expected) expect(plotlyVersion).toBe(expected)
  expect(plotlyVersion).toMatch(/^\d+\.\d+\.\d+/)
})

/** Fixtures past the default timeout: on 1e5 WebGL points, plotly's tree takes ~3s to hover each position at the plot
 *  area's left and right edges. */
const SLOW = new Set(['scattergl-tree-x'])

for (const fx of HOVER_FIXTURES) {
  test(`hover parity: ${fx.id}`, async ({ page }) => {
    if (SLOW.has(fx.id)) test.slow()
    await open(page, fx.id, 'plotly')
    const pos = await positions(page, fx.id)
    const plotly = await run(page, fx.id, 'plotly', pos)
    const svg = await run(page, fx.id, 'svg', pos)
    const dev: Dev = { label: 0, spike: 0 }
    const stepDiffs = plotly.steps.flatMap((p, k) => {
      const out: Diff[] = []
      diff(svg.steps[k].snap, p.snap, '', out, dev, labelPxTol(fx.id))
      return out.map(d => ({ at: p.pos.map(v => +v.toFixed(2)), ...d }))
    })
    const expected = plotlyVersion.startsWith('2.') ? EXPECTED_DIFFS_STOCK[fx.id] : undefined
    const accepted = expected ? stepDiffs.filter(d => expected.paths.test(d.path)) : []
    const unexpected = expected ? stepDiffs.filter(d => !expected.paths.test(d.path)) : stepDiffs
    const hovered = plotly.steps.filter(s => s.snap.points.length).length
    const spikeOnly = plotly.steps.filter(s => !s.snap.points.length && s.snap.hover.spikes.length).length
    console.log(`${fx.id}: ${pos.length} positions (${hovered} hovered${spikeOnly ? `, ${spikeOnly} spikes only` : ''}), max label deviation ${dev.label.toFixed(3)}px, spike ${dev.spike.toFixed(3)}px${accepted.length ? `, ${accepted.length} accepted diffs` : ''}`)
    expect(unexpected.slice(0, 20)).toEqual([])
    expect(svg.log).toEqual(plotly.log)
    if (expected) expect(accepted.length, `expected diff no longer occurs (${expected.reason}); remove it`).toBeGreaterThan(0)
  })
}

test('every EXPECTED_DIFFS_STOCK entry names a fixture', () => {
  const ids = new Set(HOVER_FIXTURES.map(f => f.id))
  expect(Object.keys(EXPECTED_DIFFS_STOCK).filter(n => !ids.has(n))).toEqual([])
})

test('svg: pointer moves mutate only the hover layer (the scene is not re-rendered)', async ({ page }) => {
  const id = 'x-unified-markers'
  await open(page, id, 'svg')
  await page.evaluate(id => {
    const svg = document.querySelector(`[data-plot="${id}"] svg.pltly-svg`)!
    const w = window as unknown as { outside: number }
    w.outside = 0
    new MutationObserver(records => {
      w.outside += records.filter(r => !(r.target as Element).closest?.('.pltly-hover') && !(r.target.parentElement?.closest('.pltly-hover'))).length
    }).observe(svg, { subtree: true, childList: true, attributes: true, characterData: true })
  }, id)
  const box = (await page.locator(`[data-plot="${id}"] .pltly-plot-bg`).boundingBox())!
  let drawn = 0
  for (let k = 0; k <= 20; k++) {
    await page.mouse.move(box.x + box.width * k / 20, box.y + box.height / 2)
    await frames(page)
    drawn += await page.evaluate(id => window.hoverParts(id, 'svg'), id)
  }
  expect(drawn).toBeGreaterThan(0)
  expect(await page.evaluate(() => (window as unknown as { outside: number }).outside)).toBe(0)
})

for (const backend of ['plotly', 'svg'] as const) {
  test(`\`unifiedHoverY\`: the box's top is there in every frame (${backend})`, async ({ page }) => {
    const tops = async (id: string) => {
      await open(page, id, backend)
      await page.evaluate(() => {
        const w = window as unknown as { tops: Set<number> }
        w.tops = new Set()
        const frame = () => {
          const g = document.querySelector<SVGGElement>('.hoverlayer g.legend, g.pltly-hover-unified')
          if (g) w.tops.add(Math.round(g.getCTM()!.f))
          requestAnimationFrame(frame)
        }
        frame()
      })
      const box = (await page.locator(`[data-plot="${id}"] ${plotSelector(backend)}`).first().boundingBox())!
      for (let k = 1; k < 20; k++) {
        await page.mouse.move(box.x + box.width * k / 20, box.y + box.height * (k % 2 ? 0.3 : 0.7))
        await page.waitForTimeout(40)
      }
      return page.evaluate(() => [...(window as unknown as { tops: Set<number> }).tops])
    }
    expect(await tops('pinned-x-unified')).toEqual([24])
    // the same bars without it
    expect((await tops('x-unified-bars-stack')).length).toBeGreaterThan(1)
  })
}
