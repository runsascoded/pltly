/**
 * A chart's pin stays through a click or tap on a control anywhere on the page (`keepsPin`): a button, a label, an ARIA
 * widget (`role="tab"`). A `[data-pltly-unpin]` region's controls unpin, as text beside them does; a control marked
 * `data-pltly-keep-pin` in such a region keeps it (the nearer attribute counts). The harness's `&controls` puts these
 * under each chart (`.page-controls`). Pins: a legend item's (either backend), a heatmap cell's, its picks, and on a
 * phone the hover dock's.
 */
import { test, expect, devices, type Page } from '@playwright/test'

const { defaultBrowserType: _, ...pixel7 } = devices['Pixel 7']
type Backend = 'plotly' | 'svg'

/** The controls, in the order they're clicked, and whether each keeps the pin */
const CONTROLS: [string, boolean][] = [
  ['.ctl-button', true],
  ['.ctl-label', true],
  ['.ctl-tab', true],
  ['.ctl-text', false],
  ['.ctl-unpin-keep', true],
  ['.ctl-unpin', false],
]

const rootOf = (id: string, backend: Backend = 'svg') => `[data-plot="${id}"][data-backend="${backend}"]`

async function open(page: Page, id: string, backend: Backend = 'svg') {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=${backend}&controls`)
  await page.locator(`${rootOf(id, backend)} ${backend === 'plotly' ? '.nsewdrag' : '.pltly-plot-bg'}`).first().waitFor()
}

/** A log's last entry, two frames on (a dismiss's render, and its effects, done) */
const last = (page: Page, log: 'interactLogs' | 'cellsLogs' | 'picksLogs', key: string) => page.evaluate(async ([log, key]) => {
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
  return (window[log as 'interactLogs'][key] ?? []).at(-1) ?? null
}, [log, key] as const)

/** Pin, then click (or tap) each control: whether the pin stayed, pinning again after one that unpinned */
async function run(page: Page, root: string, pin: () => Promise<void>, pinned: () => Promise<boolean>, tap = false): Promise<[string, boolean][]> {
  await pin()
  expect(await pinned()).toBe(true)
  const out: [string, boolean][] = []
  for (const [sel] of CONTROLS) {
    const control = page.locator(`.panel:has(${root}) ${sel}`)
    await (tap ? control.tap() : control.click())
    const kept = await pinned()
    out.push([sel, kept])
    if (!kept) await pin()
  }
  return out
}

test.describe('with a mouse', () => {
  for (const backend of ['svg', 'plotly'] as const) {
    test(`a pinned legend item (${backend})`, async ({ page }) => {
      const id = 'default-fade'
      const root = rootOf(id, backend)
      await open(page, id, backend)
      const item = backend === 'svg'
        ? page.locator(`${root} .pltly-legend-item[data-name="B"] .pltly-legend-hit`)
        : page.locator(`${root} .legend .traces`).filter({ hasText: 'B' })
      const pin = async () => {
        await item.click()
        // (plotly reports a legend click after its double-click delay)
        if (backend === 'plotly') await page.waitForTimeout(400)
      }
      const pinned = async () => await last(page, 'interactLogs', `${id}:${backend}`) === 'B'
      expect(await run(page, root, pin, pinned)).toEqual(CONTROLS)
    })
  }

  test("a heatmap's pinned cell", async ({ page }) => {
    const id = 'heatmap-cells'
    const root = rootOf(id)
    await open(page, id)
    const bg = (await page.locator(`${root} .pltly-plot-bg`).first().boundingBox())!
    const pin = () => page.mouse.click(bg.x + bg.width / 2, bg.y + bg.height / 2)
    const pinned = async () => (await last(page, 'cellsLogs', `${id}:svg`) as { pinned: string | null } | null)?.pinned != null
    expect(await run(page, root, pin, pinned)).toEqual(CONTROLS)
  })

  test("a heatmap's picks", async ({ page }) => {
    const id = 'heatmap-picks'
    const root = rootOf(id)
    await open(page, id)
    const heat = (await page.locator(`${root} .pltly-plot-bg[data-subplot="xy"]`).boundingBox())!
    // (2016's band of the y axis's labels)
    const pin = () => page.mouse.click(heat.x - 30, heat.y + heat.height - 1.5 * heat.height / 6)
    const pinned = async () => await last(page, 'picksLogs', `${id}:svg`) !== null
    expect(await run(page, root, pin, pinned)).toEqual(CONTROLS)
  })
})

test.describe('on a phone', () => {
  test.use(pixel7)

  test("the hover dock's pinned cell", async ({ page }) => {
    const id = 'heatmap-cells'
    const root = rootOf(id)
    await open(page, id)
    await page.locator(root).scrollIntoViewIfNeeded()
    const pin = async () => {
      const bg = (await page.locator(`${root} .pltly-plot-bg`).first().boundingBox())!
      await page.touchscreen.tap(bg.x + bg.width / 2, bg.y + bg.height / 2)
    }
    const pinned = async () => {
      const cells = await last(page, 'cellsLogs', `${id}:svg`) as { pinned: string | null } | null
      // (and the dock's ×: its readout pinned)
      return cells?.pinned != null && await page.locator(`.panel:has(${root}) .pltly-dock-unpin`).count() === 1
    }
    expect(await run(page, root, pin, pinned, true)).toEqual(CONTROLS)
  })
})
