import { test, expect, type Page, type Locator } from '@playwright/test'

const card = (page: Page, id: string): Locator => page.locator(`[data-plot="${id}"]`)
const legendItem = (root: Locator, name: string): Locator => root.locator('.legendtext', { hasText: new RegExp(`^${name}$`) })
const traceLine = (root: Locator, idx: number): Locator => root.locator('.scatterlayer .trace').nth(idx).locator('path.js-line')
const barTrace = (root: Locator, idx: number): Locator => root.locator('.barlayer .trace.bars').nth(idx)

async function strokeWidth(loc: Locator): Promise<number> {
  const sw = await loc.evaluate(el => (el as SVGElement).style.strokeWidth || el.getAttribute('stroke-width') || '')
  return parseFloat(sw)
}

async function opacity(loc: Locator): Promise<number> {
  const op = await loc.evaluate(el => (el as SVGElement).style.opacity || el.getAttribute('opacity') || '1')
  return parseFloat(op)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.waitForSelector('[data-plot="line-emphasis"] .scatterlayer .trace')
})

test('line emphasis: hovering legend bumps active stroke-width and greys others', async ({ page }) => {
  const root = card(page, 'line-emphasis')

  // Baseline: all three lines at width 2 (from data).
  for (const idx of [0, 1, 2]) {
    expect(await strokeWidth(traceLine(root, idx))).toBeCloseTo(2, 0)
  }

  // Hover trace B's legend item → B (idx 1) goes to width 5; A and C drop to width 1.
  await legendItem(root, 'B').hover({ force: true })
  await expect.poll(() => strokeWidth(traceLine(root, 1))).toBeCloseTo(5, 0)
  expect(await strokeWidth(traceLine(root, 0))).toBeCloseTo(1, 0)
  expect(await strokeWidth(traceLine(root, 2))).toBeCloseTo(1, 0)
})

test('line emphasis: mouse-out restores all stroke widths to base', async ({ page }) => {
  const root = card(page, 'line-emphasis')
  await legendItem(root, 'B').hover({ force: true })
  await expect.poll(() => strokeWidth(traceLine(root, 1))).toBeCloseTo(5, 0)

  // Move pointer somewhere neutral that won't trigger another trace's hover.
  await page.mouse.move(0, 0)
  await expect.poll(() => strokeWidth(traceLine(root, 1))).toBeCloseTo(2, 0)
  expect(await strokeWidth(traceLine(root, 0))).toBeCloseTo(2, 0)
  expect(await strokeWidth(traceLine(root, 2))).toBeCloseTo(2, 0)
})

test('bar fade: hovering legend repaints inactive bar trace SVG opacity (regression)', async ({ page }) => {
  const root = card(page, 'bar-fade')

  // Baseline: trace-level opacity is 1 (default) on all bar groups.
  for (const idx of [0, 1, 2]) {
    expect(await opacity(barTrace(root, idx))).toBeCloseTo(1, 1)
  }

  // Hover B → A (idx 0) and C (idx 2) get opacity 0.3 painted onto the
  // <g class="trace bars"> element. Active B stays at 1.
  await legendItem(root, 'B').hover({ force: true })
  await expect.poll(() => opacity(barTrace(root, 0))).toBeCloseTo(0.3, 1)
  expect(await opacity(barTrace(root, 2))).toBeCloseTo(0.3, 1)
  expect(await opacity(barTrace(root, 1))).toBeCloseTo(1, 1)
})

test('default fade still works (no styles)', async ({ page }) => {
  const root = card(page, 'default-fade')
  for (const idx of [0, 1, 2]) {
    expect(await strokeWidth(traceLine(root, idx))).toBeCloseTo(2, 0)
  }
  await legendItem(root, 'A').hover({ force: true })
  // Default inactive synthesizes opacity 0.3. Trace-level opacity sits on
  // the <g class="trace scatter"> wrapping each line.
  const inactiveTrace = root.locator('.scatterlayer .trace').nth(1)
  await expect.poll(() => opacity(inactiveTrace)).toBeCloseTo(0.3, 1)
})

// Regression: pre-fix, `applyFadeSolo` skipped every `showlegend:false`
// trace, so multi-segment lines (each restart spawning a new `showlegend:false`
// segment sharing the latest's `legendgroup`) stayed at opacity 1 when an
// unrelated visible trace was hovered. Repro from tomat's WallclockPlot on a
// 72-restart run: hovering MV·K=1 left the entire `TL (train/loss) #k/N` shadow
// stack solid red. Fix: shadows follow the fade state of their `legendgroup`
// sibling. Here group 'B' has a single visible member, so color is irrelevant.
test('shadow trace: showlegend:false segments fade with their visible sibling', async ({ page }) => {
  const root = card(page, 'shadow-fade')
  // 4 traces, order: B-old1, B-old2, B, C
  const bShadow1 = root.locator('.scatterlayer .trace').nth(0)
  const bShadow2 = root.locator('.scatterlayer .trace').nth(1)
  const bVisible = root.locator('.scatterlayer .trace').nth(2)
  const cVisible = root.locator('.scatterlayer .trace').nth(3)

  // Baseline: all four at opacity 1.
  for (const loc of [bShadow1, bShadow2, bVisible, cVisible]) {
    expect(await opacity(loc)).toBeCloseTo(1, 1)
  }

  // Hover C → B-visible AND both B-shadows fade together to 0.3; C stays at 1.
  await legendItem(root, 'C').hover({ force: true })
  await expect.poll(() => opacity(bVisible)).toBeCloseTo(0.3, 1)
  expect(await opacity(bShadow1)).toBeCloseTo(0.3, 1)
  expect(await opacity(bShadow2)).toBeCloseTo(0.3, 1)
  expect(await opacity(cVisible)).toBeCloseTo(1, 1)

  // Move pointer away → everything resets to 1, including the shadows
  // (their `_pltlyOrigs` restore path must apply too).
  await page.mouse.move(0, 0)
  await expect.poll(() => opacity(bVisible)).toBeCloseTo(1, 1)
  expect(await opacity(bShadow1)).toBeCloseTo(1, 1)
  expect(await opacity(bShadow2)).toBeCloseTo(1, 1)

  // Hover B → C fades; the B-stack (visible + shadows) stays at 1.
  await legendItem(root, 'B').hover({ force: true })
  await expect.poll(() => opacity(cVisible)).toBeCloseTo(0.3, 1)
  expect(await opacity(bVisible)).toBeCloseTo(1, 1)
  expect(await opacity(bShadow1)).toBeCloseTo(1, 1)
  expect(await opacity(bShadow2)).toBeCloseTo(1, 1)
})

// crashes case: a shadow whose `line.color` differs from its visible sibling's
// (the consumer tints overlays via `lightenColor`/`fadeColor`). The original
// `(legendgroup, line.color)` tuple key left these solid because the colors
// never matched. The refined "legendgroup-primary, color only disambiguates
// multi-visible groups" rule fades them: group 'P' has one visible member, so
// color is ignored. This is the regression guarding crashes' ability to drop
// its afterplot DOM-mirror hack.
test('shadow trace: different-color shadow still fades (single-visible-member group)', async ({ page }) => {
  const root = card(page, 'shadow-recolor')
  // 3 traces, order: P, P-future (shadow, lighter blue), Q
  const pVisible = root.locator('.scatterlayer .trace').nth(0)
  const pShadow = root.locator('.scatterlayer .trace').nth(1)
  const qVisible = root.locator('.scatterlayer .trace').nth(2)

  for (const loc of [pVisible, pShadow, qVisible]) {
    expect(await opacity(loc)).toBeCloseTo(1, 1)
  }

  // Hover Q → P AND its differently-colored shadow fade together; Q stays 1.
  await legendItem(root, 'Q').hover({ force: true })
  await expect.poll(() => opacity(pVisible)).toBeCloseTo(0.3, 1)
  expect(await opacity(pShadow)).toBeCloseTo(0.3, 1)
  expect(await opacity(qVisible)).toBeCloseTo(1, 1)

  // Hover P → Q fades; P + shadow stay solid.
  await page.mouse.move(0, 0)
  await expect.poll(() => opacity(pVisible)).toBeCloseTo(1, 1)
  await legendItem(root, 'P').hover({ force: true })
  await expect.poll(() => opacity(qVisible)).toBeCloseTo(0.3, 1)
  expect(await opacity(pVisible)).toBeCloseTo(1, 1)
  expect(await opacity(pShadow)).toBeCloseTo(1, 1)
})

// tomat case: one legendgroup with two visible members (TL red, VL orange),
// each with a same-color shadow. Color MUST disambiguate — hovering TL fades
// VL and the orange VL-old shadow while keeping TL and the red TL-old shadow
// solid. A legendgroup-only rule would fade both shadows or neither.
test('shadow trace: color disambiguates shadows in a multi-visible-member group', async ({ page }) => {
  const root = card(page, 'shadow-multi')
  // 4 traces, order: TL, VL, TL-old (shadow), VL-old (shadow)
  const tl = root.locator('.scatterlayer .trace').nth(0)
  const vl = root.locator('.scatterlayer .trace').nth(1)
  const tlOld = root.locator('.scatterlayer .trace').nth(2)
  const vlOld = root.locator('.scatterlayer .trace').nth(3)

  for (const loc of [tl, vl, tlOld, vlOld]) {
    expect(await opacity(loc)).toBeCloseTo(1, 1)
  }

  // Hover TL → VL + VL-old (orange) fade; TL + TL-old (red) stay solid.
  await legendItem(root, 'TL').hover({ force: true })
  await expect.poll(() => opacity(vl)).toBeCloseTo(0.3, 1)
  expect(await opacity(vlOld)).toBeCloseTo(0.3, 1)
  expect(await opacity(tl)).toBeCloseTo(1, 1)
  expect(await opacity(tlOld)).toBeCloseTo(1, 1)

  // Hover VL → the mirror image: TL + TL-old fade, VL + VL-old stay solid.
  await page.mouse.move(0, 0)
  await expect.poll(() => opacity(vl)).toBeCloseTo(1, 1)
  await legendItem(root, 'VL').hover({ force: true })
  await expect.poll(() => opacity(tl)).toBeCloseTo(0.3, 1)
  expect(await opacity(tlOld)).toBeCloseTo(0.3, 1)
  expect(await opacity(vl)).toBeCloseTo(1, 1)
  expect(await opacity(vlOld)).toBeCloseTo(1, 1)
})
