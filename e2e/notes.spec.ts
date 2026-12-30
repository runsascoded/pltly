import { test, expect, type Page } from '@playwright/test'

// Plot notes (demo/src/notes.tsx, `specs/plot-notes.md`), on both backends: hovering a note's marker, or a point it
// covers, opens its text below the plot (`useNotes`, `<PlotNotes>`); clicking the marker pins it; the summary line
// opens them all; a note's line in the unified hover box (`noteHoverTrace`).

const BACKENDS = ['plotly', 'svg'] as const
type Backend = (typeof BACKENDS)[number]

const SEL = {
  plotly: { marker: (i: number) => `.infolayer .annotation[data-index="${i}"] .annotation-text-g rect.bg`, bar: '.bars .point > path', band: '.layer-below .shapelayer path', unified: '.hoverlayer .legend' },
  svg: { marker: (i: number) => `.pltly-annotation[data-index="${i}"] rect`, bar: '.pltly-bars rect', band: '.pltly-shapes-below path', unified: '.pltly-hover-unified' },
}

const panel = (page: Page, id: string, backend: Backend) => page.locator(`.panel[data-case="${id}"][data-backend="${backend}"]`)

/** The open notes, and what `<PlotNotes>` shows: each panel's header, body, and whether it's pinned. */
async function shown(page: Page, id: string, backend: Backend) {
  const state = await page.evaluate(key => window.noteStates[key], `${id}:${backend}`)
  const notes = await panel(page, id, backend).locator('.pltly-note').evaluateAll(els => els.map(el => ({
    id: el.getAttribute('data-note'),
    header: (el.querySelector('.pltly-note-header') as HTMLElement).innerText.replace(/\s+/g, ' ').trim(),
    body: (el.querySelector('.pltly-note-body') as HTMLElement).innerText.split('\n').filter(Boolean),
    pinned: el.classList.contains('pltly-note-pinned'),
  })))
  return { previewed: [...state.previewed], pinned: [...state.pinned], notes }
}

async function center(page: Page, sel: string) {
  const box = (await page.locator(sel).boundingBox())!
  return [box.x + box.width / 2, box.y + box.height / 2] as const
}

const GAP = {
  id: 'gap',
  header: '⚠ NJDOT crashes under-reported (2013–2018)',
  body: ["The parkway's police stopped filing crash reports with NJDOT.", "NJSP's fatal-crash data isn't affected.", 'NJDOT crash data'],
}

for (const backend of BACKENDS) {
  test.describe(backend, () => {
    test('a marker: hover opens its note below the plot, click pins it', async ({ page }) => {
      await page.goto(`/notes.html?case=years&backend=${backend}`)
      const root = `.panel[data-case="years"][data-backend="${backend}"]`
      await page.locator(`${root} ${SEL[backend].marker(0)}`).waitFor()
      await page.waitForTimeout(300)
      await expect.poll(() => shown(page, 'years', backend)).toEqual({ previewed: [], pinned: [], notes: [] })
      const [x, y] = await center(page, `${root} ${SEL[backend].marker(0)}`)
      await page.mouse.move(x, y)
      await expect.poll(() => shown(page, 'years', backend)).toEqual({ previewed: ['gap'], pinned: [], notes: [{ ...GAP, pinned: false }] })
      await page.mouse.move(x, y - 80)
      await expect.poll(() => shown(page, 'years', backend)).toEqual({ previewed: [], pinned: [], notes: [] })
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.up()
      await page.mouse.move(x, y - 80)
      await expect.poll(() => shown(page, 'years', backend)).toEqual({ previewed: [], pinned: ['gap'], notes: [{ ...GAP, header: `${GAP.header} ✕`, pinned: true }] })
      // its header unpins it; it stays open while hovered
      await page.locator(`${root} .pltly-note-header`).click()
      await expect.poll(() => shown(page, 'years', backend)).toEqual({ previewed: ['gap'], pinned: [], notes: [{ ...GAP, pinned: false }] })
      await page.mouse.move(x, y - 80)
      await expect.poll(() => shown(page, 'years', backend)).toEqual({ previewed: [], pinned: [], notes: [] })
    })

    test('a point a note covers opens it', async ({ page }) => {
      await page.goto(`/notes.html?case=years&backend=${backend}`)
      const bars = page.locator(`.panel[data-case="years"][data-backend="${backend}"] ${SEL[backend].bar}`)
      await expect(bars).toHaveCount(20)
      await page.waitForTimeout(300)
      // 2015, then 2010
      const at = async (i: number) => { const b = (await bars.nth(i).boundingBox())!; return [b.x + b.width / 2, b.y + b.height - 5] as const }
      await page.mouse.move(...await at(10))
      await expect.poll(() => shown(page, 'years', backend)).toEqual({ previewed: ['gap'], pinned: [], notes: [{ ...GAP, pinned: false }] })
      await page.mouse.move(...await at(5))
      await expect.poll(() => shown(page, 'years', backend)).toEqual({ previewed: [], pinned: [], notes: [] })
    })

    test('numbered markers and rows; the summary line opens them all', async ({ page }) => {
      await page.goto(`/notes.html?case=months&backend=${backend}`)
      const root = panel(page, 'months', backend)
      await root.locator('.pltly-notes-summary').waitFor()
      // (plotly draws its annotations after the plot, in a later frame)
      const markerTexts = root.locator(backend === 'plotly' ? '.infolayer .annotation-text' : '.pltly-annotation-text')
      await expect.poll(async () => (await markerTexts.allTextContents()).map(s => s.trim())).toEqual(['1', '2', '3'])
      expect(await root.locator('.pltly-notes-summary').innerText()).toBe('▸ Notes on service disruptions')
      await root.locator('.pltly-notes-summary').click()
      await expect.poll(async () => (await shown(page, 'months', backend)).notes.map(({ header, pinned }) => ({ header, pinned }))).toEqual([
        { header: "1 Hurricane Sandy (Nov '12 – Feb '13) ✕", pinned: true },
        { header: "2 WTC, Exchange Place closed most weekends (Feb '14 – Dec '14) ✕", pinned: true },
        { header: "3 WTC closed most weekends (Jan '19 – Dec '20) ✕", pinned: true },
      ])
      expect(await root.locator('.pltly-notes-summary').innerText()).toBe('▾ Notes on service disruptions')
      await root.locator('.pltly-notes-summary').click()
      await expect.poll(async () => (await shown(page, 'months', backend)).notes).toEqual([])
    })

    test('the unified hover box says why a month has no bar', async ({ page }) => {
      await page.goto(`/notes.html?case=days&backend=${backend}`)
      const root = `.panel[data-case="days"][data-backend="${backend}"]`
      const band = page.locator(`${root} ${SEL[backend].band}`)
      await band.waitFor()
      await page.waitForTimeout(300)
      // Oct 1, 2023: 30.25 of the band's 45.75 days (Aug 31 18:00 – Oct 16 12:00)
      const b = (await band.boundingBox())!
      await page.mouse.move(b.x + b.width * 30.25 / 45.75, b.y + b.height / 2)
      const unified = page.locator(`${root} ${SEL[backend].unified}`)
      await expect(unified).toHaveCount(1)
      expect((await unified.locator('text').allTextContents()).map(s => s.trim()).filter(Boolean)).toEqual(['Oct 2023', 'ⓘ Station inactive (Sep 16 – Oct 31, 2023)'])
    })
  })
}
