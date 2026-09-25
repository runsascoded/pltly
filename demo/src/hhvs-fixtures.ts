// household-vehicles' chart (`~/c/hccs/household-vehicles/www/src/components/Explorer.tsx`), the
// first real consumer to migrate to `<Plot backend="svg">`: the traces and layout it builds for each
// of its three views, over realistic data (the top 30 NJ municipalities by car-free share / per-capita
// vehicles, with long and short names). Used by the scene, hover and interaction parity harnesses.
import type { PlotProps } from 'pltly/react'
import { LIGHT_THEME, themedLayout } from '../../src/plotly/theme'
import { mergePlotLayouts } from '../../src/react/mergePlotLayouts'
import type { Layout, Trace } from '../../src/svg/schema'

export type HhvsView = 'pct' | 'count' | 'pcap'
export const HHVS_VIEWS: HhvsView[] = ['pct', 'count', 'pcap']

// Explorer.tsx's `lib/types.ts` constants
const VEHICLE_BUCKETS = [0, 1, 2, 3, 4] as const
const VEHICLE_LABELS: Record<number, string> = { 0: 'No vehicle', 1: '1 vehicle', 2: '2 vehicles', 3: '3 vehicles', 4: '4+ vehicles' }
const VEHICLE_COLORS: Record<number, string> = { 0: '#6ec0ff', 1: '#7fcf80', 2: '#f2c14e', 3: '#f28d4e', 4: '#d96a6a' }

/** 30 names as Explorer's `prettifyName` leaves them (some keep their suffix word: places, CDPs). */
const MUNIS = [
  'Union City', 'West New York', 'Hoboken', 'Newark', 'Guttenberg', 'Camden', 'East Orange',
  'Weehawken', 'Irvington', 'Jersey City', 'Passaic', 'Paterson', 'Elizabeth', 'Trenton',
  'Atlantic City', 'North Bergen', 'Orange', 'Perth Amboy', 'New Brunswick', 'Asbury Park',
  'Plainfield', 'Harrison', 'Mountain Lakes', 'West Windsor Township', 'Princeton',
  'South Orange Village', 'Upper Saddle River', 'Lower Alloways Creek Township', 'Englewood Cliffs', 'Montclair',
]

/** Deterministic pseudo-random in [0, 1) (Park–Miller), so fixtures are identical across runs. */
function rng(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

interface Muni { name: string, total: number, byVehicleCount: number[], pop: number }

const MUNI_DATA: Muni[] = (() => {
  const r = rng(20260925)
  return MUNIS.map((name, i) => {
    const total = Math.round(2500 + r() * 95000)
    // car-free share falls off down the list (Explorer sorts by it)
    const carFree = 0.45 - i * 0.012 + r() * 0.04
    const one = 0.3 + r() * 0.12
    const two = 0.16 + r() * 0.1
    const three = 0.04 + r() * 0.05
    const shares = [carFree, one, two, three]
    const four = Math.max(0.01, 1 - shares.reduce((a, b) => a + b, 0))
    const counts = [...shares, four].map(s => Math.round(s * total))
    const hh = counts.reduce((a, b) => a + b, 0)
    return { name, total: hh, byVehicleCount: counts, pop: Math.round(hh * (2.1 + r() * 0.9)) }
  })
})()

const vehicles = (m: Muni) => m.byVehicleCount.reduce((acc, c, n) => acc + c * n, 0)

/** Explorer's `traces` for a view (sort 'cf' for the stacked views). */
export function hhvsData(view: HhvsView): Trace[] {
  if (view === 'pcap') {
    const ranked = MUNI_DATA
      .map(m => ({ ...m, perCapita: vehicles(m) / m.pop }))
      .sort((a, b) => b.perCapita - a.perCapita)
    return [{
      type: 'bar',
      name: 'Vehicles per capita',
      x: ranked.map(m => m.name),
      y: ranked.map(m => m.perCapita),
      marker: { color: VEHICLE_COLORS[2] },
      hovertemplate: '%{y:.2f} vehicles/person<extra>%{x}</extra>',
    }]
  }
  const key = (m: Muni) => (m.byVehicleCount[0] ?? 0) / (view === 'count' ? 1 : m.total)
  const sorted = [...MUNI_DATA].sort((a, b) => key(b) - key(a))
  const munis = sorted.map(m => m.name)
  return VEHICLE_BUCKETS.map(nVeh => ({
    type: 'bar',
    name: VEHICLE_LABELS[nVeh],
    x: munis,
    y: sorted.map(m => view === 'pct' ? m.byVehicleCount[nVeh] / m.total : m.byVehicleCount[nVeh]),
    marker: { color: VEHICLE_COLORS[nVeh] },
    hovertemplate: view === 'pct' ? '%{y:.1%}<extra>%{fullData.name}</extra>' : '%{y:,}<extra>%{fullData.name}</extra>',
  }))
}

const SUBSET = 'New Jersey municipalities'

/** Explorer's `layout` for a view (light theme). */
export function hhvsLayout(view: HhvsView): Layout {
  const theme = LIGHT_THEME
  const title = view === 'pcap'
    ? `${SUBSET} — vehicles per capita, ACS 5Y 2023`
    : `${SUBSET} — households by vehicle count, ACS 5Y 2023`
  return {
    title: { text: title, font: { size: 13 } },
    barmode: view === 'pcap' ? 'group' : 'stack',
    showlegend: view !== 'pcap',
    hovermode: view === 'pcap' ? 'closest' : 'x unified',
    hoverlabel: {
      bgcolor: theme.annBg,
      bordercolor: theme.grid,
      font: { color: theme.annFont, size: 12 },
    },
    margin: { t: 40, l: 60, r: 10, b: 110 },
    yaxis: {
      tickformat: view === 'pct' ? ',.0%' : view === 'pcap' ? '.2f' : ',d',
      range: view === 'pct' ? [0, 1] : undefined,
      title: view === 'pcap' ? { text: 'vehicles / person' } : undefined,
    },
    xaxis: { tickangle: -45, automargin: true },
    legend: {
      orientation: 'h',
      x: 0.5,
      xanchor: 'center',
      y: -0.25,
    },
  }
}

/** Width the harnesses render hhvs at (a desktop content column), and its `style` height. */
export const HHVS_WIDTH = 900
export const HHVS_HEIGHT = 540

/** `<Plot>` props exactly as Explorer passes them. */
export function hhvsProps(view: HhvsView): Omit<PlotProps, 'backend' | 'onHover' | 'onUnhover' | 'onActiveTraceChange'> {
  return {
    data: hhvsData(view) as PlotProps['data'],
    layout: hhvsLayout(view) as PlotProps['layout'],
    config: { displayModeBar: false, responsive: true },
    style: { width: '100%', height: HHVS_HEIGHT },
  }
}

/** The layout `<Plot>` hands plotly (desktop): `themedLayout(LIGHT_THEME)` under Explorer's, plus the
 *  fixed size the scene harness renders at. */
export function hhvsSceneLayout(view: HhvsView, width = HHVS_WIDTH): Layout {
  return { ...(mergePlotLayouts(themedLayout(LIGHT_THEME), hhvsLayout(view) as never) as Layout), width, height: HHVS_HEIGHT }
}
