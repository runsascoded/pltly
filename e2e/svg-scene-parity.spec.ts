/**
 * Scene parity: `pltly/svg`'s `layoutScene` (what `<SvgPlot>` renders) vs plotly's rendered output,
 * for every figure in `demo/src/svg-configs.ts`.
 *
 * Both sides are reduced to the same `Comparable` structure (`demo/src/svg-compare.ts`):
 * - plot area: plotly `_fullLayout._size`
 * - axes: range (`ax._rl`), tick values + labels (`ax._vals`), tick pixel positions
 *   (`ax._offset + ax.l2p`), drawn label anchors/lines (`g.<ax>tick text` transform + x/y + tspans),
 *   tick marks / gridlines / zeroline (painted `path` `d` + transform), axis line (`path.<ax>lines-above`),
 *   title position, colors + widths from computed styles
 * - bars: rects parsed from painted `g.point > path` `d`s (blank `M0,0Z` bars skipped), fill, outline
 * - scatter lines: every valid point from plotly's calcdata + `c2p` (the painted `path.js-line` is
 *   *simplified* by plotly — near-collinear points within ~0.75px are dropped — so it can't give the
 *   full point list), plus per-segment first/last points parsed from the painted `path.js-line` `d`s
 *   (these survive simplification, and pin down gap splitting / `connectgaps`)
 * - markers: centers from painted `path.point` transforms, radius from their `d`, fill
 *
 * Tolerances (stated, not fuzzy):
 * - EXACT: ranges, tick values, tick label text, label lines, text-anchor, colors (normalized to
 *   computed `rgb()`), stroke widths, dash arrays, marker radius, font sizes, counts/structure.
 * - PX_TOL = 0.5px: every pixel coordinate (plot area, tick/label/grid/line/title positions, bar
 *   rects, line points, markers). The observed max deviation is reported per case.
 *
 * Accepted divergences go in `EXPECTED_DIFFS` (per case, a path pattern + reason); each is asserted
 * to still occur, so a fix surfaces as a failure prompting removal.
 */
import { test, expect, type Page } from '@playwright/test'
import { CONFIGS } from '../demo/src/svg-configs'
import type { Comparable } from '../demo/src/svg-compare'

const PX_TOL = 0.5

/** Paths whose numbers must match exactly (everything else numeric is a pixel coordinate). */
const EXACT_PATH = /(^|\.)(range|tickValues|size|lineWidth|markerR|dash|fontSize)(\[|\.|$)|\.(tickMarks|grid|zeroline|line)\.width$|\.font\.size$/

interface Diff { path: string, ours: unknown, plotly: unknown }

function diffStructures(ours: unknown, plotly: unknown, path: string, out: Diff[], dev: { max: number }): void {
  if (typeof ours === 'number' && typeof plotly === 'number') {
    if (EXACT_PATH.test(path)) {
      if (ours !== plotly) out.push({ path, ours, plotly })
    } else {
      const d = Math.abs(ours - plotly)
      dev.max = Math.max(dev.max, d)
      if (!(d <= PX_TOL)) out.push({ path, ours, plotly })
    }
    return
  }
  if (Array.isArray(ours) && Array.isArray(plotly)) {
    if (ours.length !== plotly.length) {
      out.push({ path: `${path}.length`, ours: ours.length, plotly: plotly.length })
      return
    }
    ours.forEach((v, i) => diffStructures(v, plotly[i], `${path}[${i}]`, out, dev))
    return
  }
  if (ours && plotly && typeof ours === 'object' && typeof plotly === 'object') {
    const keys = new Set([...Object.keys(ours), ...Object.keys(plotly)])
    for (const k of keys) {
      diffStructures((ours as Record<string, unknown>)[k], (plotly as Record<string, unknown>)[k], path ? `${path}.${k}` : k, out, dev)
    }
    return
  }
  if (ours !== plotly) out.push({ path, ours, plotly })
}

/** Accepted divergences, all plotly builds: case name → diff paths that may differ, and why. */
const EXPECTED_DIFFS: Record<string, { paths: RegExp, reason: string }> = {
}

/**
 * Accepted divergences for stock plotly 2.x only (the fork, 3.3.1, is what consumers run and what
 * `pltly/svg` follows).
 */
const STOCK_MIN_DTICK = 'stock 2.35.3 only forces a min dtick for bars in group mode; the fork (3.3.1) also does in stack/relative mode (`cross_trace_calc.ts#setOffsetAndWidth`), which `pltly/svg` follows'
const EXPECTED_DIFFS_STOCK: Record<string, { paths: RegExp, reason: string }> = {
  'bar horizontal stacked': { paths: /^y\.(tickValues|tickLabels|tickPos|labels|grid)\b/, reason: STOCK_MIN_DTICK },
  'bar stacked weekly date (min-dtick)': { paths: /^x\.(tickValues|tickLabels|tickPos|labels|grid|tickMarks)\b/, reason: STOCK_MIN_DTICK },
}

let page: Page
let plotlyVersion: string

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage()
  await page.goto('/svg.html')
  await page.evaluate(() => window.svgReady)
  plotlyVersion = await page.evaluate(() => window.plotlyVersion!)
})

test.afterAll(async () => {
  await page.close()
})

test('plotly build under test', async () => {
  // Record which build loaded (default: stock 2.35.3; `PLOTLY_UNDER_TEST` → e.g. the fork's 3.3.1),
  // and fail if it isn't the one the caller asked for, so a silent fallback can't fake a pass.
  console.log(`plotly under test: ${plotlyVersion}`)
  const expected = process.env.PLOTLY_EXPECT_VERSION
  if (expected) expect(plotlyVersion).toBe(expected)
  expect(plotlyVersion).toMatch(/^\d+\.\d+\.\d+/)
})

for (const cfg of CONFIGS) {
  test(`scene parity: ${cfg.name}`, async () => {
    const { ours, plotly } = await page.evaluate(name => window.svgCompare(name), cfg.name) as { ours: Comparable, plotly: Comparable }
    const diffs: Diff[] = []
    const dev = { max: 0 }
    diffStructures(ours, plotly, '', diffs, dev)
    const isStock = plotlyVersion.startsWith('2.')
    const expectedDiff = EXPECTED_DIFFS[cfg.name] ?? (isStock ? EXPECTED_DIFFS_STOCK[cfg.name] : undefined)
    const accepted = expectedDiff ? diffs.filter(d => expectedDiff.paths.test(d.path)) : []
    const unexpected = expectedDiff ? diffs.filter(d => !expectedDiff.paths.test(d.path)) : diffs
    console.log(`${cfg.name}: max px deviation ${dev.max.toFixed(3)}${accepted.length ? `, ${accepted.length} accepted diffs` : ''}`)
    expect(unexpected).toEqual([])
    if (expectedDiff) {
      expect(accepted.length, `expected diff no longer occurs (${expectedDiff.reason}); remove it`).toBeGreaterThan(0)
    }
  })
}

for (const cfg of CONFIGS) {
  test(`renderer draws the scene: ${cfg.name}`, async () => {
    const { ours, scene } = await page.evaluate(name => window.svgDomCounts(name), cfg.name)
    expect(ours).toEqual(scene)
  })
}

test('every EXPECTED_DIFFS entry names a case', () => {
  const names = new Set(CONFIGS.map(c => c.name))
  expect([...Object.keys(EXPECTED_DIFFS), ...Object.keys(EXPECTED_DIFFS_STOCK)].filter(n => !names.has(n))).toEqual([])
})
