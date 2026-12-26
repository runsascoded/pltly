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
 * - paint order: trace indices over plotly's `g.mlayer`s (one per `zorder` and trace type)
 * - bars: rects parsed from painted `g.point > path` `d`s (blank `M0,0Z` bars skipped), fill, outline
 * - bar labels: lines (bold runs marked), painted box (untransformed `getBBox` through the element's
 *   matrix), angle,
 *   font size, color
 * - scatter lines: every valid point from plotly's calcdata + `c2p` (the painted `path.js-line` is
 *   *simplified* by plotly — near-collinear points within ~0.75px are dropped — so it can't give the
 *   full point list), plus per-segment first/last points parsed from the painted `path.js-line` `d`s
 *   (these survive simplification, and pin down gap splitting / `connectgaps`)
 * - markers: centers from painted `path.point` transforms, radius from their `d`, fill
 * - trace opacity: the `g.trace` style
 * - shapes: painted `path` `d`, clip rect, styles, and layer
 * - heatmaps: the `<image>`'s box and opacity, and its pixels: plotly's PNG decoded, ours painted from the scene's
 *   cells; compared exactly, as runs along each row (but see TEXT_SLOP)
 * - colorbars: `rect.cbbg` / `cbfill` / `cboutline` boxes (through their groups' translates) and styles, the fill's
 *   gradient stops, tick paths, label anchors and lines, the title
 * - annotations: text box, text x/y + lines, styles, and the visible part of the line to the point
 * - legend: `g.legend` / `g.groups` / `g.traces` translates, `text.legendtext` x/y + lines, symbol
 *   paths (`g.legendlines path` `d` + stroke, `path.scatterpts` translate + radius, the bar square),
 *   `rect.legendtoggle`, `rect.bg`, and `_fullLayout.legend._width` / `_effHeight`
 *
 * Tolerances (stated, not fuzzy):
 * - EXACT: ranges, tick values, tick label text, label lines, text-anchor, colors (normalized to
 *   computed `rgb()`), stroke widths, dash arrays, marker radius, font sizes, counts/structure.
 * - PX_TOL = 0.5px: every pixel coordinate (plot area, tick/label/grid/line/title positions, bar
 *   rects, line points, markers). The observed max deviation is reported per case.
 * - LEGEND_PX_TOL = 1px: legend geometry (box, items, text, symbols, hit rects). Item widths come
 *   from text measurement: plotly's `Drawing.bBox` (SVG `getBoundingClientRect`) vs our canvas
 *   `measureText`, which can differ sub-pixel and then propagate through the legend's `ceil`ed
 *   width. The observed max legend deviation is reported separately. Legend entry order, names,
 *   symbol kinds, colors, stroke widths, radii, opacities and font sizes are exact.
 * - TEXT_SLOP = 1px, on Linux only: added to the above for coordinates that follow from text
 *   measurement (label boxes, bar labels, axis titles, and everything where text sets a margin, by
 *   `automargin` or a legend beside the plot: rounded margins move the plot area). In CI's Playwright
 *   image these come out up to 1.02px apart. In a horizontal legend, positions along a row (and the
 *   row's width) get three times that: each item's ⅓px adds to those before it (3px after seven). A
 *   legend anchored at its center or right moves by half or all of its width's, and its items with it. A heatmap's
 *   image is then up to as many px bigger or smaller, so its pixels can't line up: its size is compared within the
 *   slop, and its pixels by what they show (`heatmapContent`). On macOS the tolerances above suffice.
 *
 * Accepted divergences go in `EXPECTED_DIFFS` (per case, a path pattern + reason); each is asserted
 * to still occur, so a fix surfaces as a failure prompting removal.
 */
import { test, expect, type Page } from '@playwright/test'
import { CONFIGS, type SvgConfig } from '../demo/src/svg-configs'
import type { Comparable } from '../demo/src/svg-compare'

const PX_TOL = 0.5
const LEGEND_PX_TOL = 1
const TEXT_PX_TOL = 1
const TEXT_SLOP = process.platform === 'linux' ? 1 : 0

/** Paths whose numbers must match exactly (everything else numeric is a pixel coordinate). */
const EXACT_PATH = /(^|\.)(range|tickValues|size|lineWidth|markerR|dash|fontSize|opacity|symbolOpacity|strokeWidth|angle|order|pxSize|offset)(\[|\.|$)|\.(tickMarks|grid|zeroline|line)\.width$|\.font\.size$|\.marker\.r$/
const isLegend = (path: string) => path.startsWith('legend.')
/** Legend coordinates that add up the widths of a row's items; a single item's width (`hit.width`) isn't one. */
const isLegendRowX = (path: string) => /^legend\.((box|bg|scroll\.clip)\.width|scroll\.bar\.x|items\[\d+\]\.(.+\.)?x[12]?)$/.test(path)
/** Tick label bounding boxes and annotations: boxes from text measurement (canvas `measureText` vs
 *  plotly's `getBoundingClientRect`); plotly rounds an annotation's to whole pixels. */
const isTextBox = (path: string) => /\.labels\[\d+\]\.box\.|^annotations\[/.test(path)
const isTitle = (path: string) => /^(x|y|y2)\.title\./.test(path)
const isBarText = (path: string) => /^bars\[\d+\]\.texts\[/.test(path)

/** A legend's left edge: a horizontal one's `x`, with plotly's `'auto'` anchor. */
const isLegendX = (path: string) => /^legend\.(box|bg|scroll\.clip)\.x$/.test(path)

/** Px added to the tolerances, for text measured differently: everywhere, along a legend's rows, and where the
 *  legend sits when anchored on its width. */
interface Slop { all: number, legendRow: number, legendShift: number }

function slopOf({ data, layout }: SvgConfig, hasLegend: boolean): Slop {
  const horizontal = hasLegend && layout.legend?.orientation === 'h'
  // (a colorbar's width, labels and title included, pushes the margin)
  const hasColorbar = data.some(t => t.type === 'heatmap' && t.showscale !== false && t.visible !== false)
  const textSetsMargin = layout.xaxis?.automargin || layout.yaxis?.automargin || layout.yaxis2?.automargin || (hasLegend && !horizontal) || hasColorbar
  const all = textSetsMargin ? TEXT_SLOP : 0
  // plotly `getXanchor`: `'auto'` is left of a third, right past two thirds, else center
  const x = layout.legend?.x ?? (horizontal ? 0 : 1.02)
  const xanchor = layout.legend?.xanchor ?? 'auto'
  const shift = xanchor === 'right' || (xanchor === 'auto' && x >= 2 / 3) ? 1 : xanchor === 'center' || (xanchor === 'auto' && x > 1 / 3) ? 0.5 : 0
  const legendRow = horizontal ? 3 * TEXT_SLOP : all
  return { all, legendRow, legendShift: horizontal ? legendRow * shift : 0 }
}

interface Diff { path: string, ours: unknown, plotly: unknown }

type HeatmapC = Comparable['heatmaps'][number]

/** What a heatmap's pixels show, wherever they fall: each row's colors in order (runs without their lengths), and
 *  the distinct rows top to bottom (repeats dropped). */
function heatmapContent(rows: readonly string[]): string[] {
  const colors = rows.map(row => row.split(' ').map(run => run.split('*')[0]).join(' '))
  return colors.filter((row, i) => row !== colors[i - 1])
}

/** With `slop` (text moved the plot area), a heatmap whose image is up to `slop` px bigger or smaller than plotly's
 *  is compared by `heatmapContent` (its size then counts as plotly's); further off, as is. */
function heatmapsWithinSlop(ours: HeatmapC[], plotly: HeatmapC[], slop: number): [HeatmapC[], HeatmapC[]] {
  if (!slop || ours.length !== plotly.length) return [ours, plotly]
  const pairs = ours.map((o, i) => {
    const p = plotly[i]
    const near = o.pxSize.every((n, k) => Math.abs(n - p.pxSize[k]) <= slop)
    const differs = o.pxSize.some((n, k) => n !== p.pxSize[k])
    return near && differs
      ? [{ ...o, pxSize: p.pxSize, rows: heatmapContent(o.rows) }, { ...p, rows: heatmapContent(p.rows) }]
      : [o, p]
  })
  return [pairs.map(([o]) => o), pairs.map(([, p]) => p)]
}

interface Dev { max: number, legend: number, text: number }

function diffStructures(ours: unknown, plotly: unknown, path: string, out: Diff[], dev: Dev, slops: Slop): void {
  if (typeof ours === 'number' && typeof plotly === 'number') {
    if (EXACT_PATH.test(path)) {
      if (ours !== plotly) out.push({ path, ours, plotly })
    } else {
      const d = Math.abs(ours - plotly)
      const legend = isLegend(path)
      const text = isTextBox(path)
      if (legend) dev.legend = Math.max(dev.legend, d)
      else if (text) dev.text = Math.max(dev.text, d)
      else dev.max = Math.max(dev.max, d)
      const slop = isLegendRowX(path) ? slops.legendRow + slops.legendShift
        : isLegendX(path) ? slops.all + slops.legendShift
          : text || isTitle(path) || isBarText(path) ? TEXT_SLOP : slops.all
      if (!(d <= (legend ? LEGEND_PX_TOL : text ? TEXT_PX_TOL : PX_TOL) + slop)) out.push({ path, ours, plotly })
    }
    return
  }
  if (Array.isArray(ours) && Array.isArray(plotly)) {
    if (ours.length !== plotly.length) {
      out.push({ path: `${path}.length`, ours: ours.length, plotly: plotly.length })
      return
    }
    ours.forEach((v, i) => diffStructures(v, plotly[i], `${path}[${i}]`, out, dev, slops))
    return
  }
  if (ours && plotly && typeof ours === 'object' && typeof plotly === 'object') {
    const keys = new Set([...Object.keys(ours), ...Object.keys(plotly)])
    for (const k of keys) {
      diffStructures((ours as Record<string, unknown>)[k], (plotly as Record<string, unknown>)[k], path ? `${path}.${k}` : k, out, dev, slops)
    }
    return
  }
  if (ours !== plotly) out.push({ path, ours, plotly })
}

/** Accepted divergences, all plotly builds: case name → diff paths that may differ, and why. */
const EXPECTED_DIFFS: Record<string, { paths: RegExp, reason: string }> = {
  'log y: data at zero or below': {
    paths: /^scatters\[0\]\.(linePoints|segmentEnds)\b/,
    reason: "a log axis's points at or below zero are gaps here; plotly runs its line far off the plot to them (`line_points`' `LOG_CLIP`)",
  },
}

/**
 * Accepted divergences for stock plotly 2.x only (the fork, 3.3.1, is what consumers run and what
 * `pltly/svg` follows).
 */
const STOCK_MIN_DTICK = 'stock 2.35.3 only forces a min dtick for bars in group mode; the fork (3.3.1) also does in stack/relative mode (`cross_trace_calc.ts#setOffsetAndWidth`), which `pltly/svg` follows'
const STOCK_TOGGLE = 'stock 2.35.3 pads horizontal legend toggle (hit) rects by `itemGap / 2`; the fork (3.3.1) by `itemGap` (`legend/draw.ts#computeLegendDimensions`), which `pltly/svg` follows'
const STOCK_MINUS = 'stock 2.35.3 formats template numbers with d3-format 1.4 (hyphen minus); the fork (3.3.1) with d3-format 3 (U+2212, wider, so labels can also turn or move), which `pltly/svg` follows'
const STOCK_MISSING_TEXT = "stock 2.35.3 has no `texttemplatefallback`: past the end of a `text` array, `%{text}` is drawn as is; the fork (3.3.1) draws `-`, which `pltly/svg` follows"
const STOCK_HIDDEN_LABELS = "stock 2.35.3 hides tick labels past the figure's edge with `opacity: 0` and still makes (auto)margin for them; the fork (3.3.1) uses `display: none` (`axes.ts#drawLabels`), which `pltly/svg` follows"
const STOCK_HIT_WIDTH = /^legend\.items\[\d+\]\.hit\.width$/
const STOCK_MAXHEIGHT = 'stock 2.35.3 has no `legend.maxheight`: the legend scrolls at the plot\'s height'
const STOCK_OFFSETGROUP = "stock 2.35.3 reads `offsetgroup` in group mode only; the fork (3.3.1) also stacks offset groups apart (`scatter/grouping_defaults.ts`), which `pltly/svg` follows"

const EXPECTED_DIFFS_STOCK: Record<string, { paths: RegExp, reason: string }> = {
  'bar text relative, negatives outside': { paths: /^bars\[\d+\]\.texts\[/, reason: STOCK_MINUS },
  'bar text from a template, empty texts': { paths: /^bars\[0\]\.texts\[5\]\./, reason: STOCK_MISSING_TEXT },
  'bar horizontal stacked': { paths: /^y\.(tickValues|tickLabels|tickPos|labels|grid)\b/, reason: STOCK_MIN_DTICK },
  'bar stacked weekly date (min-dtick)': { paths: /^x\.(tickValues|tickLabels|tickPos|labels|grid|tickMarks)\b/, reason: STOCK_MIN_DTICK },
  'legend stacked bars (default reversed)': { paths: /^x\.(tickValues|tickLabels|tickPos|labels|grid|tickMarks)\b/, reason: STOCK_MIN_DTICK },
  'histograms stacked, sharing bins; `nbinsx`': { paths: /^x\.(tickValues|tickLabels|tickPos|labels|grid|tickMarks)\b/, reason: STOCK_MIN_DTICK },
  'legend horizontal below (pltly demo)': { paths: STOCK_HIT_WIDTH, reason: STOCK_TOGGLE },
  'legend horizontal wrapping': { paths: STOCK_HIT_WIDTH, reason: STOCK_TOGGLE },
  'legend itemwidth, horizontal': { paths: STOCK_HIT_WIDTH, reason: STOCK_TOGGLE },
  'legend container-referenced, at the bottom': { paths: STOCK_HIT_WIDTH, reason: STOCK_TOGGLE },
  'legend paper x, container y': { paths: STOCK_HIT_WIDTH, reason: STOCK_TOGGLE },
  'legend horizontal scrolls': { paths: STOCK_HIT_WIDTH, reason: STOCK_TOGGLE },
  'stacked areas (hbt HistoryChart)': { paths: STOCK_HIT_WIDTH, reason: STOCK_TOGGLE },
  'stacked areas, `groupnorm: percent` (hbt)': { paths: STOCK_HIT_WIDTH, reason: STOCK_TOGGLE },
  'legend maxheight, past the bottom (crashes YTD)': { paths: /^legend\.(box\.height|bg\.|scroll)/, reason: STOCK_MAXHEIGHT },
  'legend maxheight 0.4, from the bottom': { paths: /^legend\./, reason: STOCK_MAXHEIGHT },
  'legend grouped horizontal (shadow-multi)': { paths: STOCK_HIT_WIDTH, reason: STOCK_TOGGLE },
  'legend horizontal top centered': { paths: STOCK_HIT_WIDTH, reason: STOCK_TOGGLE },
  'shapes: 100% line (path Rides, hbt Jobs)': { paths: STOCK_HIT_WIDTH, reason: STOCK_TOGGLE },
  'legend entrywidth': { paths: STOCK_HIT_WIDTH, reason: STOCK_TOGGLE },
  'automargin + legend below (hhvs shape)': { paths: STOCK_HIT_WIDTH, reason: STOCK_TOGGLE },
  'offset groups, stacked; base out of the stack': { paths: /^(bars\[|x\.)/, reason: STOCK_OFFSETGROUP },
  'yaxis2: ratio (crashes Homicides)': { paths: /^(plot\.|subplots\[|x\.|y\.|y2\.|bars\[|scatters\[)/, reason: STOCK_HIDDEN_LABELS },
  'yaxis2 hidden (crashes Homicides, no ratios)': { paths: /^(plot\.|subplots\[|x\.|y\.|y2\.|bars\[|scatters\[)/, reason: STOCK_HIDDEN_LABELS },
  'yaxis2: slanted right labels': { paths: /^(plot\.|subplots\[|x\.|y\.|y2\.|bars\[|scatters\[)/, reason: STOCK_HIDDEN_LABELS },
  ...Object.fromEntries([
    'stacked, labels inside', 'stacked, labels inside, narrow', 'stacked %, narrow',
    'stacked, totals above', 'stacked, totals above, narrow', 'stacked, totals above, very narrow',
    'grouped, labels above, narrow', 'grouped, labels above, rotated', 'lines',
  ].map(name => [`seriesTraces: ${name}`, { paths: STOCK_HIT_WIDTH, reason: STOCK_TOGGLE }])),
  'hhvs pct': { paths: STOCK_HIT_WIDTH, reason: STOCK_TOGGLE },
  'hhvs count': { paths: STOCK_HIT_WIDTH, reason: STOCK_TOGGLE },
  'scatter labels: legend samples, outlines, dates': { paths: STOCK_HIT_WIDTH, reason: STOCK_TOGGLE },
  'text shadows on labels and the legend sample': { paths: STOCK_HIT_WIDTH, reason: STOCK_TOGGLE },
  'bubbles: per-point `marker.size` (hbt)': { paths: STOCK_HIT_WIDTH, reason: STOCK_TOGGLE },
  "bubbles: `sizemode: 'area'`, `sizeref`, `sizemin`": { paths: STOCK_HIT_WIDTH, reason: STOCK_TOGGLE },
}

/** Cases stock plotly 2.x can't be compared on at all, and why. */
const SKIP_STOCK: Record<string, string> = {
  'fill tonexty in its own zorder layer': "stock 2.35.3 draws the trace before a `tonexty` trace in another `zorder` layer twice (once more in that layer, with its own fill), so its traces can't be matched up; the fork (3.3.1) links within a layer, as `pltly/svg` does",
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
    test.skip(plotlyVersion.startsWith('2.') && cfg.name in SKIP_STOCK, SKIP_STOCK[cfg.name])
    const { ours, plotly } = await page.evaluate(name => window.svgCompare(name), cfg.name) as { ours: Comparable, plotly: Comparable }
    const diffs: Diff[] = []
    const dev: Dev = { max: 0, legend: 0, text: 0 }
    const slops = slopOf(cfg, !!ours.legend)
    const [ourHeatmaps, plotlyHeatmaps] = heatmapsWithinSlop(ours.heatmaps, plotly.heatmaps, slops.all)
    diffStructures({ ...ours, heatmaps: ourHeatmaps }, { ...plotly, heatmaps: plotlyHeatmaps }, '', diffs, dev, slops)
    const isStock = plotlyVersion.startsWith('2.')
    const expectedDiff = EXPECTED_DIFFS[cfg.name] ?? (isStock ? EXPECTED_DIFFS_STOCK[cfg.name] : undefined)
    const accepted = expectedDiff ? diffs.filter(d => expectedDiff.paths.test(d.path)) : []
    const unexpected = expectedDiff ? diffs.filter(d => !expectedDiff.paths.test(d.path)) : diffs
    console.log(`${cfg.name}: max px deviation ${dev.max.toFixed(3)}${ours.legend ? `, legend ${dev.legend.toFixed(3)}` : ''}, label boxes ${dev.text.toFixed(3)}${accepted.length ? `, ${accepted.length} accepted diffs` : ''}`)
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
  expect([...Object.keys(EXPECTED_DIFFS), ...Object.keys(EXPECTED_DIFFS_STOCK), ...Object.keys(SKIP_STOCK)].filter(n => !names.has(n))).toEqual([])
})
