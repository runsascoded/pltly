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
