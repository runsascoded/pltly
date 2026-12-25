// Tick-parity harness page (`e2e/svg-tick-parity.spec.ts`): renders one plotly chart per call and
// reads back plotly's computed ticks, alongside `pltly/svg`'s `computeTicks` for the same axis.
import { computeTicks, type TickAxisConfig, type Ticks } from 'pltly/svg'

export interface PlotlyTicks {
  values: number[]
  labels: string[]
  range: [number, number]
  length: number
  /** Each label's font size and shift (plotly `tickText`'s `fontSize`, `dx`, `dy`). */
  styles: { size: number, dx: number, dy: number }[]
  /** With a `minor`: its ticks' values. */
  minor?: number[]
}

declare global {
  interface Window {
    computeTicks: (cfg: TickAxisConfig) => Ticks
    plotlyTicks: (data: unknown[], layout: Record<string, unknown>, axis: 'xaxis' | 'yaxis') => Promise<PlotlyTicks>
    ready: Promise<void>
  }
}

window.computeTicks = computeTicks

let Plotly: any
window.ready = import('plotly-under-test' as string).then(m => { Plotly = m.default ?? m; (window as any).plotlyVersion = Plotly.version })

window.plotlyTicks = async (data, layout, axis) => {
  const gd = document.getElementById('plot') as any
  await Plotly.newPlot(gd, data, layout, { displayModeBar: false })
  const ax = gd._fullLayout[axis]
  type Val = { x: number, text: string | number, fontSize: number, dx: number, dy: number, minor?: boolean }
  const major: Val[] = ax._vals.filter((t: Val) => !t.minor)
  const out: PlotlyTicks = {
    values: major.map(t => t.x),
    // (as drawn: stock 2.x's `'power'` label for 10⁰ is the number 1)
    labels: major.map(t => String(t.text)),
    styles: major.map(t => ({ size: t.fontSize, dx: t.dx, dy: t.dy })),
    range: [ax._rl[0], ax._rl[1]],
    length: ax._length,
    ...ax.minor && { minor: ax._vals.filter((t: Val) => t.minor).map((t: Val) => t.x) },
  }
  Plotly.purge(gd)
  return out
}
