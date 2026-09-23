// "1 paint per logical action" for `soloMode: 'fade'` + `linkedTraces`
// (specs/done/react-driven-architecture.md, "`soloMode: 'fade'`").
//
// A legend hover must both fade the inactive traces AND move the linked
// trace (here: a dashed avg line) to the active trace's mean. The linked
// update requires a `Plotly.react`. If the fade is dispatched separately (the
// `activeTrace` effect's `Plotly.restyle`, which draws synchronously) while
// the react sometimes draws asynchronously, a frame paints with the fade
// applied but the avg line not yet moved (the "12mo avg line lags" flicker;
// ~1 in 3 runs before the fix). The fix folds the fade into the react's own
// trace objects (`applyFadeSolo(plotData)`, in-place mode). Timing-dependent:
// run with `--repeat-each=30` when touching this path.

import { test, expect, type Page } from '@playwright/test'

const FIXTURE = 'fade-linked'
const ROOT = `[data-plot="${FIXTURE}"]`

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { (window as any).__PLTLY_TEST__ = true })
  await page.goto('/')
  await page.waitForSelector(`${ROOT} .scatterlayer .trace`)
  await page.waitForTimeout(100)
})

type Recording = {
  /** Every `opacity` trace A's `<g>` held, reconstructed from MutationRecord
   *  `oldValue`s (so transient states within one task are included),
   *  consecutive duplicates collapsed. */
  mutated: number[]
  /** Painted states, sampled once per animation frame: `[opacity of A, avg-line path changed?]`,
   *  consecutive duplicates collapsed. Atomic = exactly [before, after]. */
  painted: [number, boolean][]
  reacts: number
  /** Final y-value of the linked avg line (trace index 3). */
  linkedY: number
}

/** Hover legend item `name`, recording trace A's opacity via a MutationObserver
 *  and a per-frame rAF sampler, until `settleMs` after the hover. */
async function hoverAndRecord(page: Page, name: string, settleMs = 400): Promise<Recording> {
  return page.evaluate(async ({ root, name, settleMs }) => {
    const opacityOf = (el: Element | undefined) => parseFloat((el as SVGElement | undefined)?.style.opacity || '1')
    const traceA = () => document.querySelectorAll(`${root} .scatterlayer .trace`)[0]
    const dedupe = (xs: number[]) => xs.filter((x, i) => i === 0 || x !== xs[i - 1])
    const styleOpacity = (style: string | null) => {
      const m = /opacity:\s*([\d.]+)/.exec(style ?? '')
      return m ? parseFloat(m[1]) : 1
    }
    const a0 = traceA()
    const mutated: number[] = []
    const observer = new MutationObserver(records => {
      for (const r of records) {
        if (r.target === a0 && r.attributeName === 'style') mutated.push(styleOpacity(r.oldValue))
      }
    })
    observer.observe(document.querySelector(`${root} .scatterlayer`)!, {
      subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: ['style', 'opacity'],
    })
    const avgPath = () => document.querySelectorAll(`${root} .scatterlayer .trace`)[3]?.querySelector('path.js-line')?.getAttribute('d')
    const avg0 = avgPath()
    const painted: [number, boolean][] = []
    let sampling = true
    const sample = () => {
      if (!sampling) return
      painted.push([opacityOf(traceA()), avgPath() !== avg0])
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
    await new Promise(r => requestAnimationFrame(r))

    const w = window as any
    const reacts0 = w.__pltlyReacts ?? 0
    let item: Element | undefined
    document.querySelectorAll(`${root} .legendtext`).forEach(e => {
      if ((e.textContent || '').trim() === name) item = e
    })
    if (!item) throw new Error(`legend item ${name} not found`)
    item.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, cancelable: true, view: window }))

    await new Promise(r => setTimeout(r, settleMs))
    sampling = false
    observer.takeRecords().forEach(r => { if (r.target === a0 && r.attributeName === 'style') mutated.push(styleOpacity(r.oldValue)) })
    observer.disconnect()
    if (traceA() !== a0) throw new Error('trace A <g> was replaced; observer target is stale')
    mutated.push(opacityOf(a0))
    const gd = document.querySelector(`${root} .js-plotly-plot`) as any
    return {
      mutated: dedupe(mutated),
      painted: painted.filter((p, i) => i === 0 || p[0] !== painted[i - 1][0] || p[1] !== painted[i - 1][1]),
      reacts: (w.__pltlyReacts ?? 0) - reacts0,
      linkedY: gd.data[3].y[0],
    }
  }, { root: ROOT, name, settleMs })
}

// Means of the `lineData` fixture traces over x = 1..10.
const MEAN_B = 8.25

test('fade + linkedTraces: hover fades in one step, never un-fades mid-update', async ({ page }) => {
  const rec = await hoverAndRecord(page, 'B')
  expect(rec).toEqual({
    mutated: [1, 0.3],
    painted: [[1, false], [0.3, true]],
    reacts: 1,
    linkedY: MEAN_B,
  })
})
