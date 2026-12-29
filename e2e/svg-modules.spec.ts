/**
 * `pltly/svg/modules`' `pan`: without it, a drag, wheel or pinch doesn't move the plot (and plotly's default `'zoom'`
 * asks for nothing); a plot that asks for gestures (`dragmode: 'pan'`, `scrollZoom`) says it needs it. The demo's
 * `?modules=` names the modules `<Plot backend={SvgBackend}>` gets (empty: none; unset: all).
 */
import { test, expect, type Page } from '@playwright/test'

const bg = (id: string) => `[data-plot="${id}"][data-backend="svg"] .pltly-plot-bg`

async function open(page: Page, id: string, modules: string | null, theme = '') {
  await page.goto(`/svg-interact.html?fixture=${id}&backend=svg${modules === null ? '' : `&modules=${modules}`}${theme && `&theme=${theme}`}`)
  await page.locator(`[data-plot="${id}"][data-backend="svg"] [data-pltly-error], ${bg(id)}`).first().waitFor()
}

/** A mouse drag over the plot area, from its center by `[dx, dy]`: the zoom box's shade midway (null: none showed). */
async function drag(page: Page, id: string, [dx, dy]: [number, number]): Promise<string | null> {
  const box = (await page.locator(bg(id)).first().boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 10 })
  const shade = page.locator(`[data-plot="${id}"] .pltly-zoombox`)
  const zoombox = await shade.count() ? await shade.getAttribute('fill') : null
  await page.mouse.up()
  await page.waitForTimeout(200)
  return zoombox
}

/** The x and y axes' ranges (null: not drawn), each `onRelayout` update's keys, and `onError`'s calls. */
const state = (page: Page, id: string) => page.evaluate(([id]) => ({
  ranges: ['x', 'y'].map(a => document.querySelector(`[data-plot="${id}"][data-backend="svg"] .pltly-${a}axis`)?.getAttribute('data-range') ?? null),
  relayouts: (window.relayoutLogs[`${id}:svg`] ?? []).map(u => Object.keys(u)),
  errors: window.errorLogs[`${id}:svg`] ?? [],
}), [id] as const)

test('without `pan`, a drag on a plot with plotly\'s default `dragmode` does nothing; with it, it box-zooms', async ({ page }) => {
  await open(page, 'zoom', '')
  const before = await state(page, 'zoom')
  expect(before.ranges.map(r => r?.split(',').length)).toEqual([2, 2])
  expect(await drag(page, 'zoom', [120, 60])).toBe(null)
  expect(await state(page, 'zoom')).toEqual({ ranges: before.ranges, relayouts: [], errors: [] })

  await open(page, 'zoom', 'pan')
  expect(await state(page, 'zoom')).toEqual({ ranges: before.ranges, relayouts: [], errors: [] })
  // (dark over the light page the themed plot's transparent backgrounds show)
  expect(await drag(page, 'zoom', [120, 60])).toBe('rgba(0,0,0,0.4)')
  const after = await state(page, 'zoom')
  expect(after.relayouts).toEqual([['xaxis.range[0]', 'xaxis.range[1]', 'yaxis.range[0]', 'yaxis.range[1]']])
  // (the box's x and y, inside the old ranges)
  const inside = after.ranges.map((r, i) => { const [a, b] = r!.split(',').map(Number), [a0, b0] = before.ranges[i]!.split(',').map(Number); return a0 < a && b < b0 })
  expect(inside).toEqual([true, true])
})

test('`dragmode: \'pan\'` without `pan`: `onError` names the import, and the plot\'s box says it failed', async ({ page }) => {
  await open(page, 'pan-x', '')
  expect(await state(page, 'pan-x')).toEqual({
    ranges: [null, null],
    relayouts: [],
    errors: ["UnsupportedFeatureError: layout.dragmode (needs `pan` from 'pltly/svg/modules', in `modules`)"],
  })
  await expect(page.locator('[data-plot="pan-x"][data-backend="svg"] [data-pltly-error]')).toHaveCount(1)

  await open(page, 'pan-x', 'pan')
  const { relayouts, errors } = await state(page, 'pan-x')
  expect({ relayouts, errors }).toEqual({ relayouts: [], errors: [] })
  await expect(page.locator('[data-plot="pan-x"][data-backend="svg"] [data-pltly-error]')).toHaveCount(0)
})

test('the zoom box shades light over a dark page (`?theme=dark`: the page and its themed plot)', async ({ page }) => {
  await open(page, 'zoom', 'pan', 'dark')
  expect(await page.evaluate(() => [document.documentElement.dataset.theme, getComputedStyle(document.body).backgroundColor])).toEqual(['dark', 'rgb(23, 23, 26)'])
  expect(await drag(page, 'zoom', [120, 60])).toBe('rgba(255,255,255,0.3)')
})

test('a development build notes, once per page, a plot whose drag would zoom with `pan`, without it', async ({ page }) => {
  const infos: string[] = []
  const warnings: string[] = []
  // (pltly's; React's dev build logs its own)
  page.on('console', m => {
    if (m.type() === 'info' && m.text().startsWith('[pltly]')) infos.push(m.text())
    if (m.type() === 'warning') warnings.push(m.text())
  })
  const NOTE = "[pltly] A plot leaves `dragmode` unset (plotly's default, 'zoom') but has no `pan` module, so dragging over it " +
    "does nothing. To zoom, pass `pan` from 'pltly/svg/modules' in `modules`; to drop this note, set `dragmode: false`. " +
    '(Development builds only, once per page.)'
  // (two such plots)
  await page.goto('/svg-interact.html?fixture=zoom,legend-shapes&backend=svg&modules=')
  for (const id of ['zoom', 'legend-shapes']) await page.locator(bg(id)).waitFor()
  expect(infos).toEqual([NOTE])
  // (an explicit `dragmode` fails instead; with `pan`, a drag zooms)
  for (const [id, modules] of [['pan-x', ''], ['zoom', 'pan']]) {
    infos.length = 0
    await open(page, id, modules)
    expect([id, modules, infos]).toEqual([id, modules, []])
  }
  // (`strict: false`: an explicit `dragmode` is warned about, and the plot draws; no note besides)
  infos.length = 0
  await page.goto('/svg-interact.html?fixture=pan-x&backend=svg&modules=&strict=0')
  await page.locator(bg('pan-x')).waitFor()
  expect({ infos, warnings }).toEqual({ infos: [], warnings: ["pltly/svg: ignoring unsupported layout.dragmode (needs `pan` from 'pltly/svg/modules', in `modules`)"] })
})
