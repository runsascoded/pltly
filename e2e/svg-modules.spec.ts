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

/** pltly's console notes (React's dev build logs its own): each one's text, and the plot whose element it logs after */
function consoleNotes(page: Page) {
  const notes: Promise<{ text: string, plot: string | null }>[] = []
  page.on('console', m => {
    if (m.type() !== 'info' || !m.text().startsWith('[pltly]')) return
    const [text, el] = m.args()
    notes.push(Promise.all([
      text.jsonValue() as Promise<string>,
      el ? el.evaluate(e => (e as Element).closest('[data-plot]')?.getAttribute('data-plot') ?? null) : null,
    ]).then(([text, plot]) => ({ text, plot })))
  })
  return { all: () => Promise.all(notes), clear: () => { notes.length = 0 } }
}

/** The note, naming a plot */
const dragNote = (which: string) => `[pltly] A plot (${which}) leaves \`dragmode\` unset (plotly's default, 'zoom') but ` +
  "has no `pan` module, so dragging over it does nothing. To zoom, pass `pan` from 'pltly/svg/modules' in `modules`; to " +
  "drop this note, set `dragmode: false`. (Development builds only, once per page.)"

test('a development build notes, once per page, a plot whose drag would zoom with `pan`, without it, naming it', async ({ page }) => {
  const notes = consoleNotes(page)
  const warnings: string[] = []
  page.on('console', m => { if (m.type() === 'warning') warnings.push(m.text()) })
  // (two such plots: the first, by its traces, and its element)
  await page.goto('/svg-interact.html?fixture=zoom,legend-shapes&backend=svg&modules=')
  for (const id of ['zoom', 'legend-shapes']) await page.locator(bg(id)).waitFor()
  expect(await notes.all()).toEqual([{ text: dragNote('traces A, B, C'), plot: 'zoom' }])
  // (an explicit `dragmode` fails instead; with `pan`, a drag zooms)
  for (const [id, modules] of [['pan-x', ''], ['zoom', 'pan']]) {
    notes.clear()
    await open(page, id, modules)
    expect([id, modules, await notes.all()]).toEqual([id, modules, []])
  }
  // (`strict: false`: an explicit `dragmode` is warned about, and the plot draws; no note besides)
  notes.clear()
  await page.goto('/svg-interact.html?fixture=pan-x&backend=svg&modules=&strict=0')
  await page.locator(bg('pan-x')).waitFor()
  expect({ notes: await notes.all(), warnings }).toEqual({ notes: [], warnings: ["pltly/svg: ignoring unsupported layout.dragmode (needs `pan` from 'pltly/svg/modules', in `modules`)"] })
})

test('the note waits for data (a loading state\'s empty plot is none of the app\'s charts), then names the plot by its title', async ({ page }) => {
  const notes = consoleNotes(page)
  await open(page, 'zoom-loading', '')
  await page.waitForTimeout(200)
  expect(await notes.all()).toEqual([])
  await page.locator('[data-plot="zoom-loading"]').locator('xpath=ancestor::*[contains(@class, "panel")]').locator('button.next').click()
  await expect.poll(() => notes.all()).toEqual([{ text: dragNote('"Loaded"'), plot: 'zoom-loading' }])
})
