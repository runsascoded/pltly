// Fixtures for the `useCustomHover` page (`custom-hover.tsx`) and spec (`e2e/custom-hover.spec.ts`).
import type { Data, Layout } from 'plotly.js'
import { lineData, barData } from './fixtures'

export interface CustomHoverFixture {
  id: string
  title: string
  data: Data[]
  layout: Partial<Layout>
}

const layout = (extra: Partial<Layout> = {}): Partial<Layout> => ({
  height: 300,
  margin: { l: 50, r: 20, t: 20, b: 40 },
  showlegend: false,
  ...extra,
})
const days = Array.from({ length: 10 }, (_, i) => `2024-03-${String(i + 1).padStart(2, '0')}`)
const towns = ['Ames', 'Bath', 'Cary', 'Dover', 'Erie', 'Flint', 'Gary', 'Hilo', 'Irvine', 'Joliet']
const withX = (data: object[], x: string[]) => data.map(t => ({ ...t, x })) as Data[]

export const CUSTOM_HOVER_FIXTURES: CustomHoverFixture[] = [
  { id: 'lines', title: 'Lines, numeric x', data: lineData as Data[], layout: layout() },
  { id: 'dates', title: 'Lines, date x (YtdDeathsPlot shape)', data: withX(lineData, days), layout: layout({ xaxis: { type: 'date' } }) },
  { id: 'bars-group', title: 'Grouped bars, category x', data: withX(barData, towns), layout: layout() },
  { id: 'bars-stack', title: 'Stacked bars', data: barData as Data[], layout: layout({ barmode: 'stack' }) },
]
